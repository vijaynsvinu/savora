import {
  catalogueQuerySchema,
  copyComboBodySchema,
  MAX_IMPORT_FILE_BYTES,
  MAX_MENU_PHOTO_BYTES,
  menuExportQuerySchema,
  menuTemplateQuerySchema,
  menuItemListQuerySchema,
  reorderCategoriesBodySchema,
  sampleMenuBodySchema,
  saveAddonGroupBodySchema,
  saveCategoryBodySchema,
  saveComboBodySchema,
  saveItemPricingBodySchema,
  saveMenuItemBodySchema,
  setAvailabilityBodySchema,
} from '@savora/shared';
import express, { Router, type Response } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { AppError } from '../../lib/AppError';
import { XLSX_CONTENT_TYPE } from '../../lib/excel';
import { requirePermission } from '../../lib/permissions';
import {
  createAddonGroup,
  deleteAddonGroup,
  listAddonGroups,
  updateAddonGroup,
} from './addonGroups.service';
import {
  listAvailability,
  setAvailability,
  turnAllOn,
} from './availability.service';
import { getCatalogue } from './catalogue.service';
import {
  copyCombo,
  createCombo,
  deleteCombo,
  getCombo,
  listCombos,
  updateCombo,
} from './combos.service';
import {
  createCategory,
  deleteCategory,
  listCategories,
  reorderCategories,
  updateCategory,
} from './categories.service';
import { buildImportTemplate, exportMenu } from './menuExport.service';
import {
  applyImport,
  checkImport,
  type TImportStore,
} from './menuImport.service';
import { loadSampleMenu } from './menuSample.service';
import {
  createMenuItem,
  deleteMenuItem,
  getMenuItem,
  listMenuItems,
  updateMenuItem,
} from './menuItems.service';
import { removeMenuPhoto, saveMenuPhoto } from './menuPhotos.service';
import { saveItemPricing } from './menuPricing.service';

const idSchema = z.uuid();

function sendWorkbook(res: Response, fileName: string, file: Buffer): void {
  res
    .attachment(fileName)
    .type(XLSX_CONTENT_TYPE)
    .set('Cache-Control', 'no-store')
    .send(file);
}

export function createMenuRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
  mediaDir: string,
): Router {
  const router = Router();
  // Sheets that were checked and are waiting to be imported
  const imports: TImportStore = new Map();
  const canView = [requireStaff, requirePermission('menu.view')];
  const canManage = [requireStaff, requirePermission('menu.manage')];
  // The menu editor's own reads: every branch's prices and hidden lists, codes, translations and the
  // whole menu as a file. Billing, captains and the kitchen read the catalogue and availability on
  // menu.view instead (security review, 29 Dec 2026).
  const canEdit = canManage;

  router.get('/menu/catalogue', ...canView, async (req, res) => {
    const query = catalogueQuerySchema.parse(req.query);
    const staff = getSignedInStaff(req);

    res.json(
      await getCatalogue(db, staff.branchId, query.orderType, query.lang),
    );
  });

  router.get('/menu/export', ...canEdit, async (req, res) => {
    const query = menuExportQuerySchema.parse(req.query);
    const file = await exportMenu(db, getSignedInStaff(req), query);

    sendWorkbook(res, 'menu.xlsx', file);
  });

  router.get('/menu/import/template', ...canManage, async (req, res) => {
    const { part } = menuTemplateQuerySchema.parse(req.query);
    const { file, parts } = await buildImportTemplate(
      db,
      getSignedInStaff(req),
      part,
    );

    // A menu too long for one upload comes in parts
    res.setHeader('X-Template-Parts', String(parts));
    sendWorkbook(
      res,
      parts > 1
        ? `menu-template-${part}-of-${parts}.xlsx`
        : 'menu-template.xlsx',
      file,
    );
  });

  // The Excel file itself is the request body, as with a dish photo
  router.post(
    '/menu/import/check',
    ...canManage,
    express.raw({
      type: [XLSX_CONTENT_TYPE, 'application/octet-stream'],
      limit: MAX_IMPORT_FILE_BYTES,
    }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        throw new AppError(
          400,
          'import.not_excel',
          'Send an Excel file (.xlsx) as the body.',
        );
      }

      res.json(await checkImport(db, imports, getSignedInStaff(req), req.body));
    },
  );

  router.post(
    '/menu/import/:importId/apply',
    ...canManage,
    async (req, res) => {
      const id = idSchema.parse(req.params.importId);

      res.json(await applyImport(db, imports, getSignedInStaff(req), id));
    },
  );

  router.post('/menu/sample', ...canManage, async (req, res) => {
    sampleMenuBodySchema.parse(req.body);

    res.json(await loadSampleMenu(db, getSignedInStaff(req)));
  });

  router.get('/categories', ...canEdit, async (_req, res) => {
    res.json(await listCategories(db));
  });

  router.post('/categories', ...canManage, async (req, res) => {
    const body = saveCategoryBodySchema.parse(req.body);

    res.status(201).json(await createCategory(db, getSignedInStaff(req), body));
  });

  router.put('/category-order', ...canManage, async (req, res) => {
    const body = reorderCategoriesBodySchema.parse(req.body);

    res.json(await reorderCategories(db, getSignedInStaff(req), body));
  });

  router.put('/categories/:categoryId', ...canManage, async (req, res) => {
    const id = idSchema.parse(req.params.categoryId);
    const body = saveCategoryBodySchema.parse(req.body);

    // The id in the path is the one that counts
    res.json(await updateCategory(db, getSignedInStaff(req), { ...body, id }));
  });

  router.delete('/categories/:categoryId', ...canManage, async (req, res) => {
    const id = idSchema.parse(req.params.categoryId);

    await deleteCategory(db, getSignedInStaff(req), id);
    res.status(204).end();
  });

  router.get('/menu-items', ...canEdit, async (req, res) => {
    res.json(await listMenuItems(db, menuItemListQuerySchema.parse(req.query)));
  });

  router.get('/menu-items/:itemId', ...canEdit, async (req, res) => {
    res.json(await getMenuItem(db, idSchema.parse(req.params.itemId)));
  });

  router.post('/menu-items', ...canManage, async (req, res) => {
    const body = saveMenuItemBodySchema.parse(req.body);

    res.status(201).json(await createMenuItem(db, getSignedInStaff(req), body));
  });

  router.put('/menu-items/:itemId', ...canManage, async (req, res) => {
    const id = idSchema.parse(req.params.itemId);
    const body = saveMenuItemBodySchema.parse(req.body);

    res.json(await updateMenuItem(db, getSignedInStaff(req), { ...body, id }));
  });

  router.delete('/menu-items/:itemId', ...canManage, async (req, res) => {
    const id = idSchema.parse(req.params.itemId);

    await deleteMenuItem(db, getSignedInStaff(req), id);
    res.status(204).end();
  });

  router.get('/combos', ...canEdit, async (_req, res) => {
    res.json(await listCombos(db));
  });

  router.get('/combos/:comboId', ...canEdit, async (req, res) => {
    res.json(await getCombo(db, idSchema.parse(req.params.comboId)));
  });

  router.post('/combos', ...canManage, async (req, res) => {
    const body = saveComboBodySchema.parse(req.body);

    res.status(201).json(await createCombo(db, getSignedInStaff(req), body));
  });

  router.put('/combos/:comboId', ...canManage, async (req, res) => {
    const id = idSchema.parse(req.params.comboId);
    const body = saveComboBodySchema.parse(req.body);

    res.json(await updateCombo(db, getSignedInStaff(req), { ...body, id }));
  });

  router.post('/combos/:comboId/copy', ...canManage, async (req, res) => {
    const id = idSchema.parse(req.params.comboId);
    const { newId } = copyComboBodySchema.parse(req.body);

    res.status(201).json(await copyCombo(db, getSignedInStaff(req), id, newId));
  });

  router.delete('/combos/:comboId', ...canManage, async (req, res) => {
    const id = idSchema.parse(req.params.comboId);

    await deleteCombo(db, getSignedInStaff(req), id);
    res.status(204).end();
  });

  router.get('/addon-groups', ...canEdit, async (_req, res) => {
    res.json(await listAddonGroups(db));
  });

  router.post('/addon-groups', ...canManage, async (req, res) => {
    const body = saveAddonGroupBodySchema.parse(req.body);

    res
      .status(201)
      .json(await createAddonGroup(db, getSignedInStaff(req), body));
  });

  router.put('/addon-groups/:groupId', ...canManage, async (req, res) => {
    const id = idSchema.parse(req.params.groupId);
    const body = saveAddonGroupBodySchema.parse(req.body);

    res.json(
      await updateAddonGroup(db, getSignedInStaff(req), { ...body, id }),
    );
  });

  router.delete('/addon-groups/:groupId', ...canManage, async (req, res) => {
    const id = idSchema.parse(req.params.groupId);

    await deleteAddonGroup(db, getSignedInStaff(req), id);
    res.status(204).end();
  });

  router.put('/menu-items/:itemId/pricing', ...canManage, async (req, res) => {
    const id = idSchema.parse(req.params.itemId);
    const body = saveItemPricingBodySchema.parse(req.body);

    res.json(await saveItemPricing(db, getSignedInStaff(req), id, body));
  });

  const canSwitchDishes = [
    requireStaff,
    requirePermission('dish.availability'),
  ];

  router.get('/menu/availability', ...canView, async (req, res) => {
    res.json(await listAvailability(db, getSignedInStaff(req)));
  });

  router.put(
    '/menu-items/:itemId/availability',
    ...canSwitchDishes,
    async (req, res) => {
      const id = idSchema.parse(req.params.itemId);
      const body = setAvailabilityBodySchema.parse(req.body);

      res.json(await setAvailability(db, getSignedInStaff(req), id, body));
    },
  );

  router.post(
    '/menu/availability/turn-all-on',
    ...canSwitchDishes,
    async (req, res) => {
      res.json(await turnAllOn(db, getSignedInStaff(req)));
    },
  );

  // The picture itself is the request body (a JPEG, PNG or WebP)
  router.post(
    '/menu-items/:itemId/photo',
    ...canManage,
    express.raw({
      // Some phones send a photo as octet-stream; what it really is gets decided from its content
      type: ['image/*', 'application/octet-stream'],
      limit: MAX_MENU_PHOTO_BYTES,
    }),
    async (req, res) => {
      const id = idSchema.parse(req.params.itemId);

      // Another Content-Type leaves the body unread, so there is nothing here to use
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        throw new AppError(
          400,
          'menu.photo_invalid',
          'Send a JPEG, PNG or WebP photo as the body.',
        );
      }

      res.json(
        await saveMenuPhoto(db, getSignedInStaff(req), mediaDir, id, req.body),
      );
    },
  );

  router.delete('/menu-items/:itemId/photo', ...canManage, async (req, res) => {
    const id = idSchema.parse(req.params.itemId);

    await removeMenuPhoto(db, getSignedInStaff(req), mediaDir, id);
    res.status(204).end();
  });

  return router;
}

import {
  formatBillNumber,
  formatKotNumber,
  getBusinessDate,
  type TBillingRulesSetting,
  isSettingKey,
  LIMITED_SETTING_KEYS,
  numberingSettingSchema,
  SETTING_DEFINITIONS,
  SETTING_KEYS,
  type ISetting,
  type INumberingPreview,
  type ISettingChangedPayload,
  type ISettings,
  type IStaffContext,
  type TNumberingSetting,
  type TSaveSettingBody,
  type TDiscountLimit,
  type TServiceStyle,
  type TCustomerPointsSetting,
  type TTaxSetup,
  type TSettingKey,
} from '@savora/shared';
import type { z } from 'zod';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { saveAndEmitEvent } from '../../lib/events';
import { getPeriodKey, peekNextNumber } from '../../lib/numbering';
import { runInTransaction, type TTx } from '../../lib/transaction';
import { applyServiceStyleChange } from './serviceStyle';

interface ISettingRow {
  id: string;
  branchId: string | null;
  key: string;
  value: string;
  version: number;
}

interface IDefinition {
  schema: z.ZodType;
  defaultValue: unknown;
}

function getDefinition(key: TSettingKey): IDefinition {
  return SETTING_DEFINITIONS[key];
}

// A value that no longer fits its schema (a hand-edited database) falls back to the default
// instead of breaking every screen
function readValue(key: TSettingKey, row: ISettingRow): unknown {
  const definition = getDefinition(key);

  try {
    const parsed = definition.schema.safeParse(JSON.parse(row.value));

    return parsed.success ? parsed.data : definition.defaultValue;
  } catch {
    return definition.defaultValue;
  }
}

/** What a branch sees: its own row, else the business default, else the built-in default. */
function toSetting(
  key: TSettingKey,
  branchRow: ISettingRow | undefined,
  businessRow: ISettingRow | undefined,
): ISetting {
  if (branchRow) {
    return {
      key,
      value: readValue(key, branchRow),
      version: branchRow.version,
      scope: 'branch',
    };
  }

  // The version stays 0 until the branch saves its own row, so the first save sends 0
  if (businessRow) {
    return {
      key,
      value: readValue(key, businessRow),
      version: 0,
      scope: 'business',
    };
  }

  return {
    key,
    value: getDefinition(key).defaultValue,
    version: 0,
    scope: 'default',
  };
}

async function findRows(db: TDb | TTx, branchId: string, keys: TSettingKey[]) {
  return db.setting.findMany({
    where: {
      key: { in: keys },
      deletedAt: null,
      OR: [{ branchId }, { branchId: null }],
    },
    select: { id: true, branchId: true, key: true, value: true, version: true },
  });
}

function pickSetting(
  key: TSettingKey,
  branchId: string,
  rows: ISettingRow[],
): ISetting {
  const ofKey = rows.filter((row) => row.key === key);

  return toSetting(
    key,
    ofKey.find((row) => row.branchId === branchId),
    ofKey.find((row) => row.branchId === null),
  );
}

/** Every setting a screen needs, with its current version. A setting nobody saved shows its default. */
export async function listSettings(
  db: TDb,
  branchId: string,
): Promise<ISettings> {
  const rows = await findRows(db, branchId, SETTING_KEYS);

  return Object.fromEntries(
    SETTING_KEYS.map((key) => [key, pickSetting(key, branchId, rows)]),
  ) as ISettings;
}

const NETWORK_KEYS: readonly TSettingKey[] = [
  'network.localUrl',
  'network.tunnelUrl',
];

/**
 * The settings as one signed-in person may see them (security review, 29 Dec 2026):
 * - `discount.limits` in full only with `role.manage` (the owner); anyone else gets their own
 *   role's limit alone, which is all a bill screen needs.
 * - `network.*` only with `settings.manage` or `device.manage`; anyone else gets the default and
 *   `hidden: true`.
 */
export async function listSettingsFor(
  db: TDb,
  staff: IStaffContext,
): Promise<ISettings> {
  const settings = await listSettings(db, staff.branchId);
  const may = new Set(staff.permissions);

  if (!may.has('role.manage')) {
    const limits = settings['discount.limits'].value as Record<
      string,
      TDiscountLimit
    >;
    const own = limits[staff.roleId];

    settings['discount.limits'] = {
      ...settings['discount.limits'],
      value: own ? { [staff.roleId]: own } : {},
    };
  }

  if (!may.has('settings.manage') && !may.has('device.manage')) {
    for (const key of NETWORK_KEYS) {
      settings[key] = {
        ...settings[key],
        value: getDefinition(key).defaultValue,
        hidden: true,
      };
    }
  }

  return settings;
}

/** The tax settings that apply to this branch, for working out a bill's totals. */
export async function readTaxSetup(
  db: TDb | TTx,
  branchId: string,
): Promise<TTaxSetup> {
  const rows = await findRows(db, branchId, ['tax.setup']);

  // readValue has checked it against the schema, or given the default
  return pickSetting('tax.setup', branchId, rows).value as TTaxSetup;
}

export async function readNumbering(
  db: TDb | TTx,
  branchId: string,
): Promise<TNumberingSetting> {
  const rows = await findRows(db, branchId, ['numbering']);

  return pickSetting('numbering', branchId, rows).value as TNumberingSetting;
}

export async function readBillingRules(
  db: TDb | TTx,
  branchId: string,
): Promise<TBillingRulesSetting> {
  const rows = await findRows(db, branchId, ['billing.rules']);

  return pickSetting('billing.rules', branchId, rows)
    .value as TBillingRulesSetting;
}

export async function readDiscountLimits(
  db: TDb | TTx,
  branchId: string,
): Promise<Record<string, TDiscountLimit>> {
  const rows = await findRows(db, branchId, ['discount.limits']);

  return pickSetting('discount.limits', branchId, rows).value as Record<
    string,
    TDiscountLimit
  >;
}

export async function readCustomerPoints(
  db: TDb | TTx,
  branchId: string,
): Promise<TCustomerPointsSetting> {
  const rows = await findRows(db, branchId, ['customer.points']);

  return pickSetting('customer.points', branchId, rows)
    .value as TCustomerPointsSetting;
}

export async function readServiceStyle(
  db: TDb | TTx,
  branchId: string,
): Promise<TServiceStyle> {
  const rows = await findRows(db, branchId, ['service.style']);

  return pickSetting('service.style', branchId, rows).value as TServiceStyle;
}

/**
 * Saves one setting for the person's branch. The body carries the version the screen was showing;
 * if someone saved since, nothing is written and the answer is 409 with the current value.
 */
export async function saveSetting(
  db: TDb,
  actor: IStaffContext,
  key: string,
  body: TSaveSettingBody,
): Promise<ISetting> {
  if (!isSettingKey(key)) {
    throw new AppError(404, 'setting.unknown', 'We do not know that setting.');
  }

  assertMayChange(actor, key);

  const value = getDefinition(key).schema.parse(body.value);
  const json = JSON.stringify(value);

  return runInTransaction(db, async (tx) => {
    const rows = await findRows(tx, actor.branchId, [key]);
    const before = pickSetting(key, actor.branchId, rows);
    const ownRow = rows.find((row) => row.branchId === actor.branchId);

    if (body.version !== before.version) throw conflict(before);

    await assertNumberingNotRepeated(tx, actor, key, before.value, value);

    if (key === 'service.style') {
      await applyServiceStyleChange(
        tx,
        actor.branchId,
        before.value as TServiceStyle,
        value as TServiceStyle,
      );
    }

    let saved: { id: string; version: number };

    if (ownRow) {
      // Only if nobody changed the row since it was read just above
      const changed = await tx.setting.updateMany({
        where: { id: ownRow.id, version: ownRow.version },
        data: { value: json, version: { increment: 1 } },
      });

      if (changed.count === 0) throw conflict(before);

      saved = { id: ownRow.id, version: ownRow.version + 1 };
    } else {
      const created = await tx.setting.create({
        data: { branchId: actor.branchId, key, value: json },
        select: { id: true, version: true },
      });

      saved = created;
    }

    const after: ISetting = {
      key,
      value,
      version: saved.version,
      scope: 'branch',
    };
    // Every device of the branch hears this event, so a value not everyone may read stays out of it
    const payload: ISettingChangedPayload = LIMITED_SETTING_KEYS.includes(key)
      ? { key, version: saved.version }
      : { key, value, version: saved.version };

    await writeAuditLog(tx, {
      branchId: actor.branchId,
      entity: 'setting',
      entityId: saved.id,
      action: 'setting.save',
      userId: actor.staffId,
      before: { key, value: before.value, version: before.version },
      after: { key, value, version: saved.version },
    });
    await saveAndEmitEvent(tx, {
      branchId: actor.branchId,
      type: 'setting.changed',
      entity: 'setting',
      entityId: saved.id,
      payload,
      userId: actor.staffId,
    });

    return after;
  });
}

/**
 * Settings only the owner may change: what each role may give away, and what a point is worth,
 * since points are money off with no limit or PIN.
 */
const OWNER_ONLY_SETTINGS: readonly string[] = [
  'discount.limits',
  'customer.points',
];

/**
 * Discount limits are what each role may give away, so a manager (settings.manage) must not raise
 * their own: saving them needs role.manage, like changing a role does. Checked before anything is
 * read, so a person who may not save never sees the current value in a 409.
 */
function assertMayChange(actor: IStaffContext, key: string): void {
  if (
    OWNER_ONLY_SETTINGS.includes(key) &&
    !actor.permissions.includes('role.manage')
  ) {
    throw new AppError(
      403,
      'auth.forbidden',
      'You are not allowed to do this.',
    );
  }
}

/**
 * Once a bill has a number, the bill series cannot start from 1 again, or a new bill would get the
 * same number as an old one (a repeated GST invoice number).
 */
async function assertNumberingNotRepeated(
  tx: TTx,
  actor: IStaffContext,
  key: string,
  current: unknown,
  next: unknown,
): Promise<void> {
  if (key !== 'numbering') return;

  const was = numberingSettingSchema.safeParse(current);
  const now = numberingSettingSchema.safeParse(next);

  if (!was.success || !now.success) return;
  if (was.data.bill.restart === now.data.bill.restart) return;

  const used = await tx.numberSequence.findFirst({
    where: {
      branchId: actor.branchId,
      series: 'bill',
      lastNumber: { gt: 0 },
      deletedAt: null,
    },
    select: { id: true },
  });

  if (used) {
    throw new AppError(
      409,
      'setting.numbering_locked',
      'Bills already have numbers, so the yearly restart cannot change.',
    );
  }
}

function conflict(current: ISetting): AppError {
  return new AppError(
    409,
    'setting.changed_elsewhere',
    'Someone else saved this setting. Check their change and try again.',
    current,
  );
}

/**
 * The next bill and KOT numbers as the owner's numbering setting would write them, without using
 * them. For the numbering screen. A KOT series that restarts each shift shows 1, because the next
 * shift has not started.
 */
export async function getNumberingPreview(
  db: TDb,
  branchId: string,
  now: Date = new Date(),
): Promise<INumberingPreview> {
  const settings = await listSettings(db, branchId);
  // The value was checked against its schema when it was read
  const numbering = settings.numbering.value as TNumberingSetting;

  const billNumber = await peekNextNumber(db, {
    branchId,
    series: 'bill',
    periodKey: getPeriodKey(numbering.bill.restart, now),
  });
  const kotNumber =
    numbering.kot.restart === 'shift'
      ? 1
      : await peekNextNumber(db, {
          branchId,
          series: 'kot',
          periodKey: getPeriodKey(numbering.kot.restart, now),
        });

  return {
    nextBillNo: formatBillNumber(
      numbering.bill,
      getBusinessDate(now),
      billNumber,
    ),
    nextKotNo: formatKotNumber(numbering.kot.prefix, kotNumber),
  };
}

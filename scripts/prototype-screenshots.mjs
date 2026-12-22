// Takes a picture of every screen in the clickable prototype, so Claude Code
// (and anyone) can compare the real app with the approved design.
//
//   pnpm exec playwright install chromium   (once, about 150 MB)
//   pnpm screenshots                         (all screens)
//   pnpm screenshots f-bill f-pay            (only these screen ids)
//
// Pictures go to docs/screens/<screen id>.png and the list of screens to
// docs/screens/README.md. Desktop screens are taken at 1280 x 620 (the size
// every screen must fit, decisions.md rule 3) and a full-page copy; phone
// screens at 390 x 844.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const prototypeUrl = pathToFileURL(
  join(root, 'docs/prototype/restaurant-app-prototype.html'),
).href;
const outDir = join(root, 'docs/screens');
const only = new Set(process.argv.slice(2));

const DESKTOP = { width: 1280, height: 620 };
const PHONE = { width: 390, height: 844 };

mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: DESKTOP });

await page.goto(prototypeUrl);

// SCREENS is the prototype's own list (docs/prototype/source/core.js)
const screens = await page.evaluate(() =>
  // eslint-disable-next-line no-undef
  SCREENS.map((screen) => ({
    id: screen.id,
    name: screen.name ?? screen.title ?? screen.id,
    mod: screen.mod ?? '',
    kind: screen.kind ?? 'desk',
    hidden: Boolean(screen.hidden),
    full: Boolean(screen.full),
  })),
);

const wanted = screens.filter(
  (screen) => only.size === 0 || only.has(screen.id),
);
const rows = [];

const MODULES = {
  bill: 'Billing',
  kitchen: 'Kitchen',
  menu: 'Menu',
  inv: 'Inventory',
  staff: 'Staff',
  rep: 'Expenses and reports',
  set: 'Settings',
  common: 'Common screens',
};

for (const screen of wanted) {
  const isPhone = screen.kind === 'phone';

  await page.setViewportSize(isPhone ? PHONE : DESKTOP);
  await page.goto(`${prototypeUrl}#${screen.id}`);
  // Let the prototype draw, and stop its sample live changes moving things
  await page.waitForTimeout(400);

  const file = `${screen.id}.png`;

  await page.screenshot({ path: join(outDir, file) });

  if (!isPhone) {
    await page.screenshot({
      path: join(outDir, `${screen.id}.full.png`),
      fullPage: true,
    });
  }

  rows.push({ ...screen, file });
  console.info(`${screen.id}: ${screen.name}`);
}

await browser.close();

const kindText = (screen) =>
  [
    screen.kind === 'phone' ? 'phone' : 'desktop',
    screen.full ? 'full screen' : null,
    screen.hidden ? 'not in the menu' : null,
  ]
    .filter(Boolean)
    .join(', ');

if (only.size === 0) {
  const sections = Object.entries(MODULES).flatMap(([mod, label]) => {
    const inModule = rows.filter((row) => row.mod === mod);

    if (inModule.length === 0) return [];

    return [
      `## ${label}`,
      '',
      '| Screen id | Name | Kind | Picture |',
      '| --------- | ---- | ---- | ------- |',
      ...inModule.map(
        (row) =>
          `| \`${row.id}\` | ${row.name} | ${kindText(row)} | [picture](${row.file}) |`,
      ),
      '',
    ];
  });

  writeFileSync(
    join(outDir, 'README.md'),
    [
      '# Prototype screens',
      '',
      "Every screen in the clickable prototype ([restaurant-app-prototype.html](../prototype/restaurant-app-prototype.html)), made by `pnpm screenshots`. Run it again after the prototype changes. Open one screen by adding `#<screen id>` to the prototype's address. Desktop pictures are 1280 x 620 (the size every screen must fit) with a `.full.png` copy of the whole page; phone pictures are 390 x 844.",
      '',
      'Claude Code compares a built screen with its picture: open the running app (`pnpm dev`) and the picture side by side, or use the Playwright MCP to take the same picture of the app and compare.',
      '',
      ...sections,
    ].join('\n'),
  );
}

console.info(`${rows.length} screens saved in docs/screens/`);

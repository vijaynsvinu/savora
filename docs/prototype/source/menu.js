/* ---------- menu ---------- */
const MCATS = [
  ['all', 'All items'],
  ['tiffin', 'Tiffin'],
  ['dosa', 'Dosa'],
  ['meals', 'Rice and meals'],
  ['biryani', '› Biryani'],
  ['starters', 'Starters'],
  ['bev', 'Beverages'],
  ['sweets', 'Sweets'],
];
const COMBOS = [
  [
    1,
    'Mini Tiffin',
    'Tiffin',
    120,
    155,
    '3 fixed parts · Breakfast',
    'All branches',
  ],
  [
    2,
    'Dosa Combo',
    'Tiffin',
    150,
    185,
    '2 fixed parts · 1 choice group',
    'All branches',
  ],
  [
    3,
    'South Indian Thali',
    'Meals',
    199,
    260,
    '6 fixed parts · Lunch',
    'All branches',
  ],
  [
    4,
    'Biryani Meal',
    'Meals',
    289,
    360,
    '1 fixed part · 3 choice groups',
    'All branches',
  ],
  [
    5,
    'Family Biryani Pack',
    'Meals',
    899,
    1120,
    '4 fixed parts · 2 choice groups',
    'All branches',
  ],
  [
    6,
    'Kids Meal',
    'Meals',
    149,
    180,
    '1 fixed part · 2 choice groups',
    '[Branch name]',
  ],
  [
    7,
    'Tandoori Platter',
    'Evening',
    549,
    680,
    '4 fixed parts',
    '[Second branch]',
  ],
  [
    8,
    'Evening Snacks',
    'Evening',
    99,
    130,
    '2 choice groups · 4 PM to 7 PM',
    'All branches',
  ],
  [9, 'Coffee and Vada', 'Drinks', 70, 75, '2 fixed parts', 'All branches'],
  [
    10,
    'Weekend Special',
    'Meals',
    249,
    310,
    '3 fixed parts · Sat and Sun',
    'All branches',
  ],
];
const PICK = [
  [
    'Choose your biryani',
    1,
    1,
    [
      ['Chicken Biryani · Full', 0],
      ['Mutton Biryani · Full', 80],
      ['Veg Biryani · Full', 0],
      ['Egg Biryani · Full', 0],
    ],
  ],
  [
    'Choose a drink',
    1,
    1,
    [
      ['Fresh Lime Soda · Sweet', 0],
      ['Filter Coffee · Regular', 0],
      ['Rose Milk · Regular', 20],
    ],
  ],
  [
    'Add a starter',
    0,
    2,
    [
      ['Chicken 65 · Regular', 120],
      ['Gobi 65 · Regular', 90],
      ['Egg Podimas · Regular', 60],
    ],
  ],
];
Object.assign(S, {
  mcat: 'all',
  mq: '',
  picks: { 0: [0], 1: [], 2: [] },
  csel: {},
  coff: { 6: true, 10: true },
  ccat: 'all',
});
const availSw = (code, name) => {
  const off = S.g['off_' + code];
  return `<button class="switch ${off ? '' : 'on'}" role="switch" aria-checked="${!off}" aria-label="${esc(name)} available" data-a="gsw" data-v="off_${code}" data-d="0"></button>`;
};
const menuHead = (right) =>
  `<div class="row wrap"><span class="t2" style="flex:1;min-width:200px">${MENU.filter((m) => !m.combo).length} items · 7 categories · ${MENU.filter((m) => S.g['off_' + m.code]).length} out of stock</span>${right}</div>`;
scr({
  id: 'menu-items',
  mod: 'menu',
  kind: 'desk',
  name: 'Menu items and categories',
  tab: 'Items',
  icon: 'menu',
  sub: 'Owner · Can edit the menu',
  render() {
    const q = S.mq.trim().toLowerCase(),
      st = G('mst', 'Any station');
    const list = MENU.filter(
      (m) =>
        !m.combo &&
        (S.mcat === 'all' ||
          m.cat === S.mcat ||
          (S.mcat === 'meals' && m.cat === 'biryani')) &&
        (!q || m.name.toLowerCase().includes(q)) &&
        (st === 'Any station' || m.st === st),
    );
    return `<div class="content">${menuHead(`<select class="field" style="width:160px"><option>All branches</option><option>[Branch name]</option><option>[Second branch]</option></select>${btn('Import from Excel', { icon: 'excel', a: 'go', v: 'menu-combo-editor' })}${btn('Export', { icon: 'download' })}${btn('New item', { pri: 1, icon: 'plus', a: 'go', v: 'menu-editor' })}`)}
  <div class="menugrid"><section class="card pad col" style="gap:4px;align-self:start"><div class="row"><b style="flex:1">Categories</b><small class="muted">Drag to reorder</small></div>
  ${MCATS.map(([k, l]) => {
    const n = MENU.filter(
      (m) =>
        !m.combo &&
        (k === 'all' || m.cat === k || (k === 'meals' && m.cat === 'biryani')),
    ).length;
    return `<button class="nav ${S.mcat === k ? 'on' : ''}" style="height:38px" data-a="mcat" data-v="${k}"><span class="muted" aria-hidden="true">⋮⋮</span><span style="flex:1">${l}</span><small class="muted">${n}</small></button>`;
  }).join('')}
  ${btn('+ Add category', { sm: 1, soft: 1, style: 'margin-top:8px' })}</section>
  <section class="card col" style="gap:0;min-width:0"><div class="row wrap pad" style="padding:14px 16px"><label class="search" style="display:flex;flex:1 1 200px">${ic('search')}<input data-in="mq" data-key="mq" value="${esc(S.mq)}" placeholder="Search menu" aria-label="Search menu"></label>${gseg('mst', 'Any station', ['Any station', 'Main kitchen', 'Tandoor', 'Juice counter'])}</div>
  ${
    list.length
      ? tbl(
          [
            'Photo',
            'Code',
            'Item',
            '#Price',
            'GST',
            'Station',
            'Available',
            '',
          ],
          list.map((m) => {
            const out = S.g['off_' + m.code];
            return [
              IMG[m.code]
                ? `<img src="${imgSrc(m.code)}" alt="" class="thumb">`
                : `<button class="thumb add" data-a="toast" data-v="Photo picker opened" aria-label="Add photo for ${esc(m.name)}">+</button>`,
              `<span class="mono">${m.code}</span>`,
              `<div class="row" style="gap:8px">${vm(m.veg)}<div><b>${m.name}</b>${m.variants ? '<div class="muted" style="font-size:12px">Half / Full</div>' : ''}</div></div>`,
              `<b>${money(m.price)}</b>`,
              m.gst,
              `<span class="t2">${m.st}</span>`,
              `<div class="row" style="gap:8px">${availSw(m.code, m.name)}${out ? chip('Out of stock', 'bad') : ''}</div>`,
              btn('Edit', { sm: 1, icon: 'edit', a: 'go', v: 'menu-editor' }),
            ];
          }),
        )
      : `<div class="empty">No items in this category yet. Add one with New item, or import a sheet.</div>`
  }</section></div></div>`;
  },
});
scr({
  id: 'menu-editor',
  mod: 'menu',
  kind: 'desk',
  name: 'Item editor',
  icon: 'edit',
  sub: 'Chicken Biryani · Changes not saved yet',
  render() {
    const secs = [
      ['basics', 'Basics'],
      ['variants', 'Variants'],
      ['addons', 'Add-on groups'],
      ['prices', 'Prices by branch'],
      ['avail', 'Availability'],
      ['recipe', 'Recipe'],
      ['trans', 'Translations'],
    ];
    const rec = [
      ['Seeraga samba rice', '200 g', 34],
      ['Chicken, with bone', '250 g', 60],
      ['Onion', '80 g', 3],
      ['Ghee', '15 ml', 9],
      ['Biryani masala', '10 g', 4],
    ];
    const tr = [
      ['English', 'Chicken Biryani'],
      ['Tamil', 'சிக்கன் பிரியாணி'],
      ['Hindi', 'चिकन बिरयानी'],
      ['Telugu', 'చికెన్ బిర్యానీ'],
      ['Kannada', 'ಚಿಕನ್ ಬಿರಿಯಾನಿ'],
      ['Malayalam', 'ചിക്കൻ ബിരിയാണി'],
      ['Marathi', 'चिकन बिर्याणी'],
      ['Bengali', 'চিকেন বিরিয়ানি'],
      ['Gujarati', ''],
    ];
    const ph = (v, hl) =>
      hl
        ? `<span class="chip info">${v}</span>`
        : `<span class="muted">${v}</span>`;
    return `<div class="content"><div class="row wrap"><div style="flex:1;min-width:220px"><h2 style="font-size:22px;margin:0">Chicken Biryani</h2><span class="t2">Biryani · Main kitchen · </span>${chip('Changes not saved yet', 'warn')}</div>${btn('Cancel', { a: 'go', v: 'menu-items' })}${btn('Save item', { pri: 1, toast: 'Chicken Biryani saved' })}</div>
  <div class="setwrap"><nav class="setnav card pad" style="padding:8px" aria-label="Item sections">${secs.map(([k, l]) => `<a class="nav" href="#sec-${k}" data-a="noop">${l}</a>`).join('')}</nav><div class="col" style="gap:16px">
  ${card('Basics', `<div class="row wrap" style="align-items:flex-start;gap:16px"><div class="col" style="gap:8px;width:180px"><img src="${imgSrc('CB')}" alt="" style="width:180px;height:112px;object-fit:cover;border-radius:12px">${btn('Change photo', { sm: 1 })}</div><div class="g2e" style="flex:1;min-width:260px">${field('Name', 'Chicken Biryani')}${field('Short code', 'CB')}${pick('Category', ['Rice and meals › Biryani', 'Tiffin', 'Dosa', 'Starters'], 'Rice and meals › Biryani')}${pick('Kitchen station', ['Main kitchen', 'Tandoor', 'Juice counter'], 'Main kitchen')}<div class="col" style="gap:6px"><span class="lab">Food type</span>${gseg('ftype', 'Non-veg', ['Veg', 'Non-veg', 'Egg'])}</div><div class="col" style="gap:6px"><span class="lab">GST rate</span>${gseg('gstr', '5%', ['5%', '12%', '18%'])}</div></div></div>${field('Description (optional)', 'Seeraga samba rice cooked with chicken, mint and whole spices. Served with raita and salna.', { area: 1 })}`, `<span id="sec-basics"></span>`)}
  ${card(
    'Variants',
    tbl(
      ['Name', '#Price', 'Shown first'],
      [
        ['Half', '₹140', chip('No', 'grey')],
        ['Full', '₹220', chip('Yes', 'ok')],
      ],
    ) +
      btn('+ Add variant', { sm: 1, soft: 1, style: 'align-self:flex-start' }),
    '',
    {
      sub: 'Every item has at least one. An item with no sizes has one called Regular.',
    },
  )}
  ${card(
    'Add-on groups',
    [
      [
        'Extras',
        'Pick 0 to 3',
        'Extra raita +₹20 · Boiled egg +₹15 · Extra salna +₹20',
      ],
      [
        'Spice level',
        'Pick exactly 1',
        'Mild · Medium (default) · Spicy · all free',
      ],
    ]
      .map(
        ([a, b, c]) =>
          `<div class="row wrap" style="border-top:1px solid var(--border);padding-top:10px"><div style="flex:1;min-width:200px"><b>${a}</b> ${chip(b, 'info')}<div class="t2" style="font-size:13px;margin-top:4px">${c}</div></div>${btn('Edit', { sm: 1 })}</div>`,
      )
      .join('') +
      `<div class="row">${btn('+ New group', { sm: 1, soft: 1 })}${btn('Use a saved group', { sm: 1 })}</div>`,
  )}
  ${card(
    'Prices by branch and order type',
    tbl(
      ['Branch, variant', 'Dine-in', 'Takeaway', 'Parcel'],
      [
        ['[Branch name] · Half', ph('₹140'), ph('₹140'), ph('₹150', 1)],
        ['[Branch name] · Full', ph('₹220'), ph('₹220'), ph('₹235', 1)],
        ['[Second branch] · Half', ph('₹150', 1), ph('₹140'), ph('₹140')],
        ['[Second branch] · Full', ph('₹240', 1), ph('₹220'), ph('₹220')],
      ],
    ) +
      `<div class="row wrap"><span class="t2">Sold at</span>${chip('[Branch name] · Shown', 'ok')}${chip('[Second branch] · Shown', 'ok')}</div>`,
    '',
    {
      sub: "Leave a box empty to use the variant's price. Changed prices are highlighted.",
    },
  )}
  ${card(
    'Availability',
    `<b>Times it can be ordered</b>${[
      ['Lunch', '12:00 PM to 3:30 PM'],
      ['Dinner', '7:00 PM to 11:00 PM'],
    ]
      .map(([a, b]) => kv(a, b))
      .join(
        '',
      )}${btn('+ Add a time', { sm: 1, soft: 1, style: 'align-self:flex-start' })}<b>Days</b><div class="row wrap" style="gap:6px">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<button class="pill ${G('day' + d, true) ? 'on' : ''}" data-a="gsw" data-v="day${d}" data-d="1">${d}</button>`).join('')}</div>`,
  )}
  ${card('Recipe', tbl(['Raw material', 'Quantity', '#Cost'], rec.map((r) => [r[0], r[1], money(r[2])]).concat([['<b>Cost of one plate</b>', '', `<b>₹110</b> <small class="muted">50% of ₹220</small>`]])) + btn('+ Add raw material', { sm: 1, soft: 1, style: 'align-self:flex-start' }), gseg('recipeFor', 'Full', ['Half', 'Full']), { sub: 'Stock goes down by these amounts for each one sold.' })}
  ${card('Translations', `<div class="g2e">${tr.map(([l, v]) => field(l, v, { ph: 'Not added yet' })).join('')}</div>`, chip('8 of 9 done', 'info'), { sub: 'The name printed on bills and KOTs in each language.' })}
  </div></div></div>`;
  },
});
scr({
  id: 'menu-combos',
  mod: 'menu',
  kind: 'desk',
  name: 'All combos',
  tab: 'Combos',
  icon: 'grid',
  render() {
    const q = G('cq2', '').toLowerCase(),
      list = COMBOS.filter(
        (c) =>
          (S.ccat === 'all' ||
            c[2] === S.ccat ||
            (S.ccat === 'off' && S.coff[c[0]])) &&
          (!q || c[1].toLowerCase().includes(q)),
      );
    const sel = Object.keys(S.csel).filter((k) => S.csel[k]);
    return `<div class="content"><div class="row wrap"><span class="t2" style="flex:1">${COMBOS.length} combos · ${COMBOS.filter((c) => !S.coff[c[0]]).length} on sale</span><select class="field" style="width:160px"><option>All branches</option></select>${btn('New combo', { pri: 1, icon: 'plus', a: 'go', v: 'menu-combo-editor' })}</div>
  <div class="row wrap"><label class="search" style="display:flex;flex:1 1 200px;max-width:320px">${ic('search')}<input placeholder="Search combos" data-in="gin" data-v="cq2" data-key="cq2" value="${esc(G('cq2', ''))}" aria-label="Search combos"></label>${seg(
    'ccat',
    S.ccat,
    [
      ['all', 'All'],
      ['Tiffin', 'Tiffin'],
      ['Meals', 'Meals'],
      ['Evening', 'Evening'],
      ['Drinks', 'Drinks'],
      ['off', 'Off'],
    ],
  )}</div>
  ${sel.length ? `<div class="row wrap card pad" style="padding:10px 14px;background:var(--p-soft)"><b style="flex:1">${sel.length} selected</b>${btn('Turn on', { sm: 1, a: 'cbulk', v: 'on' })}${btn('Turn off', { sm: 1, a: 'cbulk', v: 'off' })}${btn('Change branches', { sm: 1 })}${btn('Clear', { sm: 1, a: 'cbulk', v: 'clear' })}</div>` : ''}
  ${card(
    '',
    list.length
      ? tbl(
          [
            '',
            'Combo',
            'Category',
            '#Price',
            'Saves',
            'Branches',
            'On',
            'Actions',
          ],
          list.map(([id, n, cat, p, sep, sub, br]) => ({
            cls: S.csel[id] ? 'selrow' : '',
            c: [
              `<input type="checkbox" data-in="csel" data-v="${id}" ${S.csel[id] ? 'checked' : ''} aria-label="Select ${esc(n)}" style="width:18px;height:18px;accent-color:var(--btn)">`,
              `<b>${n}</b><div class="muted" style="font-size:12px">${sub}</div>`,
              cat,
              `<b>${p > 100 && sub.includes('choice') ? 'from ' : ''}${money(p)}</b>`,
              `<span class="up">${money(sep - p)} · ${Math.round(((sep - p) / sep) * 100)}%</span>`,
              `<span class="t2">${br}</span>`,
              `<button class="switch ${S.coff[id] ? '' : 'on'}" role="switch" aria-checked="${!S.coff[id]}" aria-label="${esc(n)} on sale" data-a="coff" data-v="${id}"></button>`,
              `<div class="row" style="gap:6px">${btn('Duplicate', { sm: 1, toast: n + ' duplicated' })}${btn('Edit', { sm: 1, a: 'go', v: 'menu-combo-editor' })}</div>`,
            ],
          })),
        )
      : '<div class="empty">No combos match. Clear the filters or add a new combo.</div>',
    '',
    { flush: 1 },
  )}</div>`;
  },
});
scr({
  id: 'menu-combo-editor',
  mod: 'menu',
  kind: 'desk',
  name: 'Combo editor, Excel import and export',
  tab: 'Combo editor and Excel',
  icon: 'excel',
  sub: 'Biryani Meal',
  render() {
    const grp = (name, rule, opts) =>
      `<div class="card pad col" style="background:var(--surface2);gap:8px"><div class="row wrap"><input class="field" style="flex:1;min-width:160px" value="${name}" aria-label="Choice group name"><span class="t2">Guest picks</span><div class="qty"><button>−</button><span>${rule[0]}</span><button>+</button></div><span class="t2">to</span><div class="qty"><button>−</button><span>${rule[1]}</span><button>+</button></div></div>${opts.map(([o, x]) => `<div class="row"><span style="flex:1">${o}</span><input class="field" style="width:90px;height:34px" value="${x ? '+ ₹' + x : '₹0'}" aria-label="Extra price"><button class="iconbtn" style="width:32px;height:32px" aria-label="Remove">${ic('close')}</button></div>`).join('')}${btn('+ Add option', { sm: 1, soft: 1, style: 'align-self:flex-start' })}</div>`;
    return `<div class="content"><div class="row wrap"><h2 style="flex:1;font-size:22px;margin:0">Biryani Meal</h2>${btn('Duplicate')}${btn('Save combo', { pri: 1, toast: 'Biryani Meal saved' })}</div>${g2(
      card(
        'Combo',
        `<div class="g2e">${field('Combo name', 'Biryani Meal')}${pick('Category', ['Meals', 'Tiffin', 'Evening', 'Drinks'], 'Meals')}${field('Combo price', '₹289')}${pick('Branches', ['All branches', '[Branch name]', '[Second branch]'], 'All branches')}${pick('When', ['Lunch and dinner', 'All day', 'Breakfast'], 'Lunch and dinner')}${pick('Days', ['Every day', 'Weekends only'], 'Every day')}</div>${trow('On sale', '', 'bmOn', true)}`,
      ) +
        card(
          'Always included',
          `${['Rava Kesari', 'Onion raita'].map((x) => kv(x, chip('Same for every guest', 'grey'))).join('')}${btn('+ Add an item', { sm: 1, soft: 1, style: 'align-self:flex-start' })}`,
          '',
          { sub: 'Same for every guest' },
        ) +
        card(
          'Choice groups',
          PICK.map(([n, mn, mx, o]) => grp(n, [mn, mx], o)).join('') +
            btn('+ Add a choice group', {
              soft: 1,
              style: 'align-self:flex-start',
            }),
        ) +
        card(
          '',
          `${kv('Combo price', '₹289', { line: false, big: 1 })}${kv('Bought separately, first choices', '₹360')}${kv('Guest saves', '₹71 · 20%', { cls: 'up' })}`,
        ),
      card(
        'Import from Excel',
        `<div class="steps"><div class="step"><span class="stepn">1</span><div style="flex:1"><b>Get the template, with your menu in it</b></div>${btn('Download', { sm: 1, icon: 'download' })}</div><div class="step"><span class="stepn">2</span><div style="flex:1"><b>Upload the filled sheet</b><div class="row" style="margin-top:6px">${ic('excel')}<span>menu-december.xlsx</span><small class="muted">64 rows</small></div></div></div><div class="step"><span class="stepn">3</span><div style="flex:1"><b>Check before importing</b><div class="row wrap" style="margin-top:6px">${chip('55 new', 'ok')}${chip('7 will update', 'info')}${chip('2 need fixing', 'bad')}</div></div></div></div>
  <div class="warnbox" style="background:var(--danger-soft);color:var(--danger);flex-direction:column;align-items:flex-start;gap:4px"><span><b>Row 14, Paneer 65:</b> the price is empty.</span><span><b>Row 37, Rose Milk:</b> there's no station called "Bar".</span></div>
  <div class="g2e" style="gap:10px">${btn('Skip the 2 rows')}${btn('Import 62 items', { pri: 1, toast: '62 items imported' })}</div>`,
      ) +
        card(
          'Export to Excel',
          `${['Variants and add-ons', 'Branch and order type prices', 'Translations in all 9 languages'].map((x, i) => `<label class="row"><input type="checkbox" ${i < 2 ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--btn)">${x}</label>`).join('')}${btn('Download menu.xlsx', { icon: 'download' })}`,
        ),
    )}</div>`;
  },
});
function pickerBody(phoneMode) {
  let extra = 0;
  const missing = [];
  const groups = PICK.map(([n, mn, mx, opts], gi) => {
    const picked = S.picks[gi] || [],
      single = mx === 1,
      done = picked.length >= mn;
    if (!done) missing.push(n.replace('Choose ', '').replace('your ', ''));
    picked.forEach((p) => (extra += opts[p][1]));
    return `<section class="col" style="gap:8px"><div class="row"><b style="flex:1">${n}</b>${chip(mn === 0 ? (picked.length ? picked.length + ' picked' : 'Optional') : done ? 'Done' : 'Pick ' + mn, mn > 0 && !done ? 'warn' : done && picked.length ? 'ok' : 'grey')}</div><small class="muted">${mn === 0 ? 'Pick up to ' + mx : 'Pick ' + mn}</small>
    <div class="pickgrid ${phoneMode ? 'one' : ''}">${opts
      .map(([o, x], oi) => {
        const on = picked.includes(oi),
          full = !single && !on && picked.length >= mx;
        return `<button class="preset ${on ? 'on' : ''}" role="${single ? 'radio' : 'checkbox'}" aria-checked="${on}" ${full ? 'disabled style="opacity:.5"' : ''} data-a="cpick" data-v="${gi}|${oi}"><span class="pickmark ${single ? 'r' : ''} ${on ? 'on' : ''}"></span><span style="flex:1">${o}</span><small class="${on ? '' : 'muted'}" style="font-weight:600">${x ? '+ ₹' + x : 'Included'}</small></button>`;
      })
      .join('')}</div></section>`;
  });
  const q = G('cq', 1),
    total = (289 + extra) * q;
  return `<div class="dh"><div style="flex:1"><h2>Biryani Meal</h2><small class="muted">Comes with Rava Kesari and onion raita. From ₹289.</small></div><button class="iconbtn" data-a="${phoneMode ? 'toast' : 'dlgclose'}" data-v="Closed" aria-label="Close">${ic('close')}</button></div><div class="db">${groups.join('')}</div>
  <div class="df" style="flex-wrap:wrap">${missing.length ? `<small class="muted" style="width:100%">Still to pick: ${missing.join(', ')}</small>` : ''}<div class="qty"><button data-a="gnum" data-v="cq|-1" aria-label="One less">−</button><span>${q}</span><button data-a="gnum" data-v="cq|1" aria-label="One more">+</button></div><div class="grow"></div><button class="btn pri" ${missing.length ? 'disabled style="opacity:.55"' : ''} data-a="comboadd" data-v="${total}">Add to bill · ${money(total)}</button></div>`;
}
scr({
  id: 'menu-picker',
  mod: 'menu',
  kind: 'desk',
  name: 'Combo picker at billing',
  tab: 'Combo picker',
  icon: 'cart',
  render() {
    return `<div class="content">${intro('This opens when the cashier taps a combo with choices on the billing screen. Pick the options to see the price change.', btn('Try it on billing', { sm: 1, a: 'trycombo' }))}<div class="card" style="max-width:720px;width:100%;align-self:center">${pickerBody()}</div></div>`;
  },
});
scr({
  id: 'menu-phone',
  mod: 'menu',
  kind: 'phone',
  name: 'Menu stock switch, phone',
  desc: 'Switch items off when they run out',
  icon: 'menu',
  render() {
    const tab = G('mpt', 'items'),
      offN = MENU.filter((m) => S.g['off_' + m.code]).length;
    const list =
      tab === 'combos'
        ? []
        : MENU.filter(
            (m) => !m.combo && (tab === 'items' || S.g['off_' + m.code]),
          );
    return phone(
      phHead(
        'Menu',
        '[Branch name] · switch items off when they run out',
        `<button class="iconbtn" style="width:36px;height:36px" data-a="toast" data-v="New item form opened on the computer" aria-label="Add item">${ic('plus')}</button>`,
      ),
      `<div class="col" style="gap:12px">${gseg('mpt', 'items', [
        ['items', 'Items ' + MENU.filter((m) => !m.combo).length],
        ['off', 'Off ' + offN],
        ['combos', 'Combos ' + COMBOS.length],
      ])}<label class="search" style="display:flex">${ic('search')}<input placeholder="Search menu" aria-label="Search menu"></label>
  ${
    tab === 'combos'
      ? COMBOS.slice(0, 8)
          .map(
            (c) =>
              `<div class="row card" style="padding:10px 12px"><div style="flex:1"><b>${c[1]}</b><div class="muted" style="font-size:12px">${c[5].includes('choice') ? 'from ' : ''}${money(c[3])}</div></div><button class="switch ${S.coff[c[0]] ? '' : 'on'}" role="switch" aria-checked="${!S.coff[c[0]]}" data-a="coff" data-v="${c[0]}" aria-label="${c[1]} on sale"></button></div>`,
          )
          .join('')
      : list.length
        ? list
            .map(
              (m) =>
                `<div class="row card" style="padding:10px 12px">${IMG[m.code] ? `<img src="${imgSrc(m.code)}" alt="" class="thumb">` : `<span class="thumb add">${ini(m.name)}</span>`}<div style="flex:1;min-width:0"><div class="row" style="gap:6px">${vm(m.veg)}<b>${m.name}</b></div><small class="muted">${money(m.price)}${S.g['off_' + m.code] ? ' · Off' : ''}</small></div>${availSw(m.code, m.name)}</div>`,
            )
            .join('')
        : '<div class="empty">Everything is in stock.</div>'
  }</div>`,
      NAV5('menu'),
    );
  },
});
scr({
  id: 'menu-picker-phone',
  mod: 'menu',
  kind: 'phone',
  name: 'Combo picker, phone',
  desc: 'The same choices, full screen on a phone',
  icon: 'cart',
  render() {
    return `<div class="pscreen"><div class="pbody" style="padding:0"><div class="dialog flat">${pickerBody(1)}</div></div></div>`;
  },
});
Object.assign(ACT, {
  mcat: (v) => {
    S.mcat = v;
  },
  coff: (v) => {
    S.coff[v] = !S.coff[v];
  },
  cbulk: (v) => {
    const ids = Object.keys(S.csel).filter((k) => S.csel[k]);
    if (v === 'clear') S.csel = {};
    else {
      ids.forEach((k) => (S.coff[k] = v === 'off'));
      toast(ids.length + ' combos turned ' + v);
    }
  },
  ccat: (v) => {
    S.ccat = v;
  },
  cpick: (v) => {
    const [gi, oi] = v.split('|').map(Number),
      mx = PICK[gi][2],
      p = S.picks[gi] || [];
    S.picks[gi] =
      mx === 1
        ? [oi]
        : p.includes(oi)
          ? p.filter((x) => x !== oi)
          : p.concat(oi);
  },
  gnum: (v) => {
    const [k, d] = v.split('|');
    S.g[k] = Math.max(1, G(k, 1) + +d);
  },
  comboadd: (v) => {
    S.cart.push({
      id: 'BM' + Date.now(),
      name: 'Biryani Meal',
      unit: +v / G('cq', 1),
      qty: G('cq', 1),
      veg: false,
      meta: PICK.map((g, gi) =>
        (S.picks[gi] || []).map((i) => g[3][i][0].split(' · ')[0]).join(', '),
      )
        .filter(Boolean)
        .join(' · '),
    });
    S.dlg = null;
    toast('Biryani Meal added to the bill');
  },
  trycombo: () => {
    ACT.go('bill-counter');
    S.dlg = 'combo:BM';
  },
});
Object.assign(INP, {
  mq: (el) => {
    S.mq = el.value;
  },
  csel: (el) => {
    S.csel[el.dataset.v] = el.checked;
  },
});

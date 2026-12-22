/* ---------- inventory ---------- */
const STOCK = [
  ['Seeraga samba rice', 'Grains', 42, 'kg', 25, 170],
  ['Raw rice (ponni)', 'Grains', 18, 'kg', 40, 52],
  ['Urad dal', 'Grains', 9.5, 'kg', 10, 120],
  ['Chicken, with bone', 'Meat', 14.2, 'kg', 10, 240],
  ['Mutton', 'Meat', -1.5, 'kg', 5, 750],
  ['Eggs', 'Dairy', 240, 'pcs', 120, 6],
  ['Milk', 'Dairy', 22, 'L', 20, 56],
  ['Ghee', 'Dairy', 2.8, 'kg', 3, 620],
  ['Paneer', 'Dairy', 2.5, 'kg', 10, 340],
  ['Onion', 'Vegetables', 35, 'kg', 20, 38],
  ['Tomato', 'Vegetables', 6, 'kg', 15, 30],
  ['Coffee powder', 'Others', 0.8, 'kg', 1, 900],
  ['Sunflower oil', 'Others', 45, 'L', 30, 140],
];
const stState = (r) => (r[2] < 0 ? 'neg' : r[2] <= r[4] ? 'low' : 'ok');
const stChip = (st) =>
  chip(
    st === 'ok' ? 'Enough' : st === 'low' ? 'Low' : 'Below zero',
    st === 'ok' ? 'ok' : st === 'low' ? 'warn' : 'bad',
  );
Object.assign(S, {
  invF: 'all',
  counts: {},
  wq: 1.2,
  mb: [
    ['Tomato', '10 kg', 300],
    ['Coriander leaves', '5 bunches', 50],
    ['Green chilli', '1 kg', 70],
  ],
  low: { 0: true, 1: true, 3: true },
});
scr({
  id: 'inv-stock',
  mod: 'inv',
  kind: 'desk',
  name: 'Stock',
  icon: 'inv',
  sub: '13 raw materials · counted last on 18 Dec, 10:30 PM',
  render() {
    const rows = STOCK.map((r) => ({ r, st: stState(r) })),
      f = S.invF,
      q = G('iq', '').toLowerCase();
    const show = rows.filter(
      (x) =>
        (f === 'all' ||
          (f === 'Low'
            ? x.st === 'low'
            : f === 'Below zero'
              ? x.st === 'neg'
              : x.r[1] === f)) &&
        (!q || x.r[0].toLowerCase().includes(q)),
    );
    const val = STOCK.reduce((a, r) => a + Math.max(0, r[2]) * r[5], 0);
    return `<div class="content"><div class="row wrap"><span class="t2" style="flex:1">[Branch name]</span>${btn('+ Add material', { a: 'go', v: 'inv-material' })}${btn('+ New purchase', { pri: 1, a: 'go', v: 'inv-purchases' })}</div>
  ${kpis([
    ['Stock value', money(Math.round(val)), 'At latest purchase rates'],
    [
      'Running low',
      rows.filter((x) => x.st === 'low').length + ' items',
      'At or under their minimum',
      'down',
    ],
    [
      'Below zero',
      rows.filter((x) => x.st === 'neg').length + ' item',
      'Sold more than was recorded in',
      'down',
    ],
    ['Bought today', '₹12,275', '1 invoice and 1 market buy'],
  ])}
  <div class="row wrap"><label class="search" style="display:flex;flex:1 1 200px;max-width:300px">${ic('search')}<input placeholder="Search materials" data-in="gin" data-v="iq" data-key="iq" value="${esc(G('iq', ''))}" aria-label="Search materials"></label>${seg(
    'invF',
    f,
    [
      ['all', 'All'],
      ['Grains', 'Grains'],
      ['Meat', 'Meat'],
      ['Dairy', 'Dairy'],
      ['Vegetables', 'Vegetables'],
      ['Others', 'Others'],
      ['Low', 'Low'],
      ['Below zero', 'Below zero'],
    ],
  )}</div>
  ${card(
    '',
    show.length
      ? tbl(
          [
            'Raw material',
            '#In stock',
            'Level',
            '#Minimum',
            '#Rate',
            '#Value',
            'Status',
            'History',
          ],
          show.map(({ r, st }) => [
            `<b>${r[0]}</b><div class="muted" style="font-size:12px">${r[1]}</div>`,
            `<b class="${st === 'neg' ? 'down' : ''}">${r[2]} ${r[3]}</b>`,
            bar(
              (r[2] / (r[4] * 2)) * 100,
              st === 'ok'
                ? 'var(--btn)'
                : st === 'low'
                  ? 'var(--warn)'
                  : 'var(--danger)',
            ),
            `<span class="t2">${r[4]} ${r[3]}</span>`,
            `<span class="t2">${money(r[5])}/${r[3]}</span>`,
            money(Math.round(Math.max(0, r[2]) * r[5])),
            stChip(st),
            btn('History', { sm: 1, a: 'go', v: 'inv-material' }),
          ]),
        )
      : '<div class="empty">Nothing matches these filters.</div>',
    '',
    { flush: 1 },
  )}</div>`;
  },
});
scr({
  id: 'inv-material',
  mod: 'inv',
  kind: 'desk',
  name: 'Material and stock history',
  tab: 'Material history',
  icon: 'stock',
  sub: 'Seeraga samba rice',
  render() {
    const hist = [
      [
        '19 Dec, 12:40 PM',
        'Sold',
        'Lunch so far, from recipes',
        '',
        '− 6.8 kg',
        '42 kg',
        'Billing',
        'Sales',
      ],
      [
        '19 Dec, 9:10 AM',
        'Purchase',
        'Invoice SMT-2291, 1 bag',
        '+ 25 kg',
        '',
        '48.8 kg',
        'Ravi',
        'Purchases',
      ],
      [
        '18 Dec, 10:30 PM',
        'Count',
        'Counted 23.8 kg, system had 24.2 kg',
        '',
        '− 400 g',
        '23.8 kg',
        'Ravi',
        'Counts',
      ],
      [
        '18 Dec, 9:00 PM',
        'Wastage',
        'Spilled while washing',
        '',
        '− 1 kg',
        '24.2 kg',
        'Selvi',
        'Wastage',
      ],
      [
        '18 Dec',
        'Sold',
        'Whole day, from recipes',
        '',
        '− 14.6 kg',
        '25.2 kg',
        'Billing',
        'Sales',
      ],
      [
        '17 Dec, 6:00 PM',
        'Transfer',
        'Sent to [Second branch]',
        '',
        '− 10 kg',
        '39.8 kg',
        'Ravi',
        'Sales',
      ],
      [
        '17 Dec, 9:00 AM',
        'Purchase',
        'Invoice SMT-2264, 2 bags',
        '+ 50 kg',
        '',
        '49.8 kg',
        'Ravi',
        'Purchases',
      ],
    ];
    const hf = G('hf', 'All'),
      rows = hist.filter((h) => hf === 'All' || h[7] === hf);
    return `<div class="content"><div class="row wrap"><div style="flex:1;min-width:220px"><h2 style="font-size:22px;margin:0">Seeraga samba rice</h2><span class="t2">Grains and pulses · in stock at [Branch name] and [Second branch]</span></div>${btn('Delete', { danger: 1 })}${btn('Save material', { pri: 1 })}</div>
  ${g2(
    card(
      'Details',
      `<div class="g2e">${field('Name', 'Seeraga samba rice')}${pick('Category', ['Grains and pulses', 'Meat', 'Dairy', 'Vegetables'], 'Grains and pulses')}${pick('Preferred supplier', ['Sri Murugan Traders', 'Fresh Farm Poultry'], 'Sri Murugan Traders')}${pick('Stock is kept in', ['kg', 'g', 'L', 'pcs'], 'kg')}${field('Recipes use', 'g (1 kg = 1000 g)')}${field('Minimum stock', '25 kg')}${field('Order up to', '60 kg')}</div>`,
    ) +
      card(
        'Buying units',
        tbl(
          ['Unit', 'Equals', 'For purchases'],
          [
            ['Bag', '25 kg', chip('Default', 'info')],
            ['Kg', '1 kg', '—'],
          ],
        ) +
          btn('+ Add a buying unit', {
            sm: 1,
            soft: 1,
            style: 'align-self:flex-start',
          }),
        '',
        { sub: 'How suppliers sell it. Stock is always counted in kg.' },
      ),
    card(
      '',
      `<div class="g2e">${[
        ['In stock', '42 kg'],
        ['Worth', '₹7,140'],
        ['Used per day', 'About 9.8 kg'],
        ['Lasts about', '4 days'],
      ]
        .map(
          ([a, b]) =>
            `<div class="col" style="gap:2px"><small class="muted">${a}</small><b style="font-size:22px">${b}</b></div>`,
        )
        .join('')}</div>`,
    ),
  )}
  ${card(
    'Stock history',
    tbl(
      ['When', 'What happened', '#In', '#Out', '#Balance', 'By'],
      rows.map((h) => [
        h[0],
        `<b>${h[1]}</b><div class="muted" style="font-size:12px">${h[2]}</div>`,
        `<span class="up">${h[3]}</span>`,
        `<span class="down">${h[4]}</span>`,
        `<b>${h[5]}</b>`,
        h[6],
      ]),
    ),
    `${gseg('hf', 'All', ['All', 'Purchases', 'Sales', 'Wastage', 'Counts'])}${btn('Export', { sm: 1, icon: 'download' })}`,
  )}</div>`;
  },
});
scr({
  id: 'inv-purchases',
  mod: 'inv',
  kind: 'desk',
  name: 'Purchases',
  icon: 'truck',
  sub: 'Enter a supplier invoice, or a quick market buy',
  render() {
    const lines = [
      ['Seeraga samba rice', '', '1', 'Bag (25 kg)', 4250, 4250],
      ['Urad dal', '₹2 less than last time', '10', 'kg', 118, 1180],
      ['Sunflower oil', '', '2', 'Tin (15 L)', 2050, 4100],
      ['Coffee powder', '₹20 more than last time', '2', 'kg', 880, 1760],
    ];
    return `<div class="content">${intro('Enter a supplier invoice, or a quick market buy with a photo of the bill.', btn('Purchase history', { icon: 'clock', a: 'dlg', v: 'buyhist' }))}
  ${g2(
    card(
      'Supplier invoice',
      `<div class="g2e">${pick('Supplier', ['Sri Murugan Traders', 'Fresh Farm Poultry', 'Ganesh Masala Mart'], 'Sri Murugan Traders')}${field('Invoice number', 'SMT-2291')}${field('Invoice date', '19 Dec 2026')}</div>
  ${tbl(
    ['Material', 'Qty', 'Unit', '#Rate', 'GST', '#Amount'],
    lines.map((l) => [
      `<b>${l[0]}</b>${l[1] ? `<div style="font-size:12px" class="${l[1].includes('less') ? 'up' : 'down'}">${l[1]}</div>` : ''}`,
      l[2],
      l[3],
      money(l[4]),
      '5%',
      `<b>${money(l[5])}</b>`,
    ]),
  )}${btn('+ Add a line', { sm: 1, soft: 1, style: 'align-self:flex-start' })}
  <div class="g2e"><div class="col" style="gap:10px">${field('Paid now', '₹5,000')}<div class="col" style="gap:6px"><span class="lab">Paid by</span>${gseg('ppay', 'UPI', ['Cash', 'UPI', 'Bank'])}</div>${field('Balance due by', '2 Jan 2027')}</div><div class="col" style="gap:0">${kv('Subtotal', '₹11,290.00', { line: false })}${kv('CGST 2.5%', '₹282.25')}${kv('SGST 2.5%', '₹282.25')}${kv('Round-off', '+ ₹0.50')}${kv('Invoice total', '₹11,855', { strong: 1, big: 1 })}${kv('Still owed', '₹6,855', { cls: 'down' })}</div></div>
  <div class="row" style="justify-content:flex-end">${btn('Save as draft')}${btn('Save and add to stock', { pri: 1, toast: 'Invoice saved. Stock updated for 4 materials.' })}</div>`,
      chip('With GST bill', 'info'),
    ),
    card('Quick market buy', marketBuy(), chip('No GST bill', 'grey'), {
      sub: 'For small cash buys. Snap the bill, add what you bought.',
    }),
  )}</div>`;
  },
});
const marketBuy = () =>
  `<div class="photo">${ic('camera')}<span>Photo of the bill</span>${btn('Retake', { sm: 1 })}</div>${pick('Bought from', ['Koyambedu market', 'Local shop'], 'Koyambedu market')}${S.mb.map(([n, q, a]) => `<div class="row" style="border-top:1px solid var(--border);padding-top:10px"><span style="flex:1"><b>${n}</b><div class="muted" style="font-size:12px">${q}</div></span><b>${money(a)}</b></div>`).join('')}${btn('+ Add an item', { sm: 1, soft: 1, a: 'mbadd', style: 'align-self:flex-start' })}<div class="row"><span class="t2" style="flex:1">Paid in cash</span><b style="font-size:20px">${money(S.mb.reduce((a, x) => a + x[2], 0))}</b></div>${btn('Save market buy', { pri: 1, toast: 'Market buy saved' })}`;
const SUPP = [
  ['Sri Murugan Traders', 'Rice, dal, oil, coffee', 6855, 'Due 2 Jan', 'grey'],
  ['Fresh Farm Poultry', 'Chicken, eggs', 12400, '3 days late', 'bad'],
  ['Ganesh Masala Mart', 'Spices, masala', 2150, 'Due 24 Dec', 'grey'],
  ['Milk dealer', 'Milk, curd', 0, 'Paid up', 'ok'],
  ['Koyambedu market', 'Vegetables, cash buys', null, 'Pays in cash', 'grey'],
];
scr({
  id: 'inv-suppliers',
  mod: 'inv',
  kind: 'desk',
  name: 'Suppliers',
  icon: 'truck',
  sub: '5 suppliers · ₹21,405 owed in all',
  render() {
    const cur = G('sup', 1);
    return `<div class="content"><div class="row wrap"><span class="t2" style="flex:1">5 suppliers · ₹21,405 owed in all</span>${btn('+ Add supplier', { pri: 1 })}</div><div class="supgrid">
  ${card('Suppliers', SUPP.map(([n, w, o, when, tn], i) => `<button class="suprow ${cur === i ? 'on' : ''}" data-a="gset" data-v="sup|${i}"><span style="flex:1;min-width:0"><b>${n}</b><small class="muted" style="display:block">${w}</small></span><span style="text-align:right"><b>${o === null ? '—' : money(o)}</b><br>${chip(when, tn)}</span></button>`).join(''), `<span class="t2">You owe <b>₹21,405</b> in all</span>`)}
  <div class="col" style="gap:16px">${card(
    SUPP[cur][0],
    `<div class="row wrap"><div style="flex:1"><small class="muted">You owe</small><div style="font-size:26px;font-weight:700">${SUPP[cur][2] === null ? '—' : money(SUPP[cur][2])}</div>${cur === 1 ? '<small class="down">₹7,600 of this was due on 16 Dec.</small>' : ''}</div></div>
  <div class="card pad col" style="background:var(--surface2)"><b>Record a payment</b><div class="g2e">${field('Amount', '₹7,600')}${pick('Paid by', ['Bank transfer', 'UPI', 'Cash'], 'Bank transfer')}${field('Reference', '', { ph: 'UTR or cheque number' })}</div>${btn('Save payment', { pri: 1, style: 'align-self:flex-start', toast: 'Payment saved' })}</div>`,
    '',
    { sub: 'Chicken and eggs · bills weekly · GST registered' },
  )}
  ${card(
    'Rates over the last 3 bills',
    tbl(
      ['Material', '#9 Dec', '#12 Dec', '#19 Dec'],
      [
        [
          'Chicken, with bone',
          '₹228',
          '₹232',
          '<span class="down">₹240 ↑</span>',
        ],
        ['Eggs', '₹5.80', '₹5.80', '<span class="down">₹6.00 ↑</span>'],
        ['Chicken, boneless', '₹340', '₹340', '<span class="up">₹330 ↓</span>'],
      ],
    ),
  )}
  ${card(
    'Bills and payments',
    [
      ['19 Dec', 'Bill FFP-881', '₹4,800', ''],
      ['16 Dec', 'Paid by UPI', '− ₹6,000', 'up'],
      ['12 Dec', 'Bill FFP-866', '₹5,200', ''],
      ['9 Dec', 'Bill FFP-851', '₹8,400', ''],
    ]
      .map(([d, w, a, c]) =>
        kv(
          `<span class="muted" style="display:inline-block;width:64px">${d}</span>${w}`,
          a,
          { cls: c },
        ),
      )
      .join(''),
  )}</div></div></div>`;
  },
});
const COUNT = [
  ['Seeraga samba rice', 42, 'kg', 170],
  ['Raw rice (ponni)', 18, 'kg', 52],
  ['Urad dal', 9.5, 'kg', 120],
  ['Chicken, with bone', 14.2, 'kg', 240],
  ['Mutton', -1.5, 'kg', 750],
  ['Onion', 35, 'kg', 38],
  ['Ghee', 2.8, 'kg', 620],
  ['Tomato', 6, 'kg', 30],
];
const countRows = () =>
  COUNT.map((r, i) => {
    const c = S.counts[i],
      has = c !== undefined && c !== '',
      d = has ? +c - r[1] : 0;
    return { r, i, c, has, d, v: Math.round(d * r[3]) };
  });
scr({
  id: 'inv-count',
  mod: 'inv',
  kind: 'desk',
  name: 'Stock count and wastage',
  tab: 'Count and wastage',
  icon: 'check',
  sub: 'Count what is on the shelf, and record what was thrown away',
  render() {
    const rows = countRows(),
      done = rows.filter((x) => x.has).length,
      net = rows.reduce((a, x) => a + x.v, 0),
      ch = rows.filter((x) => x.has && x.d).length;
    return `<div class="content">${intro('Count what is on the shelf, and record what was thrown away.', btn('Print count sheet', { icon: 'print' }))}<div class="g2">
  ${card(
    'Stock count, 19 Dec evening',
    tbl(
      ['Material', '#System says', 'Counted', '#Difference', '#Value'],
      rows.map((x) => [
        `<b>${x.r[0]}</b>`,
        `${x.r[1]} ${x.r[2]}`,
        `<input class="field" style="width:100px;height:36px" inputmode="decimal" data-in="cnt" data-v="${x.i}" data-key="cnt${x.i}" value="${esc(x.c || '')}" placeholder="${x.r[1]}" aria-label="Counted ${esc(x.r[0])}">`,
        x.has
          ? `<span class="${x.d < 0 ? 'down' : x.d > 0 ? 'up' : ''}">${x.d > 0 ? '+' : ''}${+x.d.toFixed(2)} ${x.r[2]}</span>`
          : '—',
        x.has
          ? `<span class="${x.v < 0 ? 'down' : ''}">${x.v < 0 ? '− ₹' + (-x.v).toLocaleString('en-IN') : '+ ₹' + x.v.toLocaleString('en-IN')}</span>`
          : '—',
      ]),
    ) +
      `<div class="row wrap"><span class="t2" style="flex:1">${done} of ${COUNT.length} counted · Net ${net < 0 ? '− ₹' + (-net).toLocaleString('en-IN') : '+ ₹' + net.toLocaleString('en-IN')}</span>${btn('Save and finish later')}${btn(ch ? `Post ${ch} changes` : 'Post count', { pri: 1, toast: 'Count posted. Stock history updated.' })}</div><small class="muted">Posting sets stock to what you counted and records each difference in the stock history.</small>`,
  )}
  <div class="col" style="gap:16px">${card('Record wastage', wasteForm())}${card(
    'Wasted this week',
    [
      ['Seeraga samba rice · 1 kg', 'Spilled', '₹170'],
      ['Milk · 2 L', 'Spoiled', '₹112'],
      ['Tomato · 4 kg', 'Spoiled', '₹120'],
    ]
      .map(([a, b, c]) => kv(`${a} ${chip(b, 'grey')}`, c))
      .join(''),
    `<b style="font-size:18px">₹1,240</b>`,
  )}</div></div></div>`;
  },
});
const wasteForm = (ph) =>
  `${pick('Material', ['Chicken, with bone', 'Seeraga samba rice', 'Milk', 'Tomato'], 'Chicken, with bone')}<div class="col" style="gap:6px"><span class="lab">${ph ? 'How much' : 'Quantity'}</span><div class="row"><div class="qty"><button data-a="wq" data-v="-0.1" aria-label="100 g less">−</button><span style="width:56px">${S.wq.toFixed(1)}</span><button data-a="wq" data-v="0.1" aria-label="100 g more">+</button></div><span>kg</span><span class="grow"></span><span class="t2">Value lost <b>${money(Math.round(S.wq * 240))}</b></span></div>${ph ? '<small class="muted">Steps of 100 g.</small>' : ''}</div><div class="col" style="gap:6px"><span class="lab">Reason</span><div class="row wrap" style="gap:6px">${['Burnt', 'Spilled', 'Spoiled', 'Expired', 'Returned by guest', 'Other'].map((r) => `<button class="pill ${G('wr', 'Spoiled') === r ? 'on' : ''}" data-a="gset" data-v="wr|${r}">${r}</button>`).join('')}</div></div>${field('Note (optional)', '', { ph: 'What happened?' })}${btn('Save wastage', { pri: 1, toast: 'Wastage saved' })}`;
scr({
  id: 'inv-reorder',
  mod: 'inv',
  kind: 'desk',
  name: 'Reorder and dish costing',
  tab: 'Reorder and costing',
  icon: 'refresh',
  sub: 'Turn low stock into purchase orders, and see what each dish costs',
  render() {
    const low = [
      [
        'Sri Murugan Traders',
        [
          ['Raw rice (ponni)', '18 kg left, minimum 40 kg', '2 bags (50 kg)'],
          ['Urad dal', '9.5 kg left, minimum 10 kg', '20 kg'],
          ['Coffee powder', '800 g left, minimum 1 kg', '2 kg'],
        ],
      ],
      ['Fresh Farm Poultry', [['Mutton', 'Below zero: −1.5 kg', '8 kg']]],
      ['Milk dealer', [['Ghee', '2.8 kg left, minimum 3 kg', '3 kg']]],
      ['Koyambedu market', [['Tomato', '6 kg left, minimum 15 kg', '15 kg']]],
    ];
    const cost = [
      ['Masala Dosa', 22, 90],
      ['Idli (2 pcs)', 9, 40],
      ['Ghee Roast Dosa', 38, 120],
      ['Veg Biryani · Full', 48, 160],
      ['Chicken Biryani · Full', 100, 220],
      ['Chicken 65', 78, 180],
      ['Filter Coffee', 11, 30],
    ];
    return `<div class="content">${intro('Turn low stock into purchase orders, and see what each dish costs to make.', btn('Purchase orders', { icon: 'receipt' }))}<div class="g2e">
  <div class="col" style="gap:16px">${card('Running low', low.map(([s, it]) => `<div class="col" style="gap:10px;border-top:1px solid var(--border);padding-top:14px"><b>${s}</b>${it.map(([n, w, q]) => `<div class="row"><input type="checkbox" checked style="width:18px;height:18px;accent-color:var(--btn)" aria-label="${n}"><span style="flex:1">${n}<div class="muted" style="font-size:12px">${w}</div></span><span class="chip info">${q}</span></div>`).join('')}</div>`).join('') + `<small class="muted">Tomato is bought at the market, so it goes on the phone's shopping list, not an order.</small>`, '', { sub: "Grouped by supplier. Quantities fill stock back up to each material's order-up-to level." })}
  ${card(
    'Purchase order PO-0042',
    `${[
      ['Raw rice (ponni)', '2 bags (50 kg)', '₹2,600'],
      ['Urad dal', '20 kg', '₹2,360'],
      ['Coffee powder', '2 kg', '₹1,760'],
    ]
      .map(([a, b, c]) => kv(`${a} <small class="muted">${b}</small>`, c))
      .join(
        '',
      )}${kv('About ₹6,720 at last rates', '', { strong: 1 })}<div class="row">${btn('Share as PDF', { icon: 'share' })}${btn('Mark as sent', { pri: 1, toast: 'PO-0042 marked as sent' })}</div>`,
    chip('Draft', 'warn'),
    { sub: 'To Sri Murugan Traders · for delivery 20 Dec' },
  )}</div>
  ${card(
    'Dish costing',
    tbl(
      ['Dish', '#Cost', '#Price', 'Food cost', '#Margin'],
      cost.map(([n, c, p]) => {
        const pc = Math.round((c / p) * 100);
        return [
          `<b>${n}</b>`,
          money(c),
          money(p),
          `<div class="row" style="gap:8px"><div style="flex:1">${bar(pc * 2, pc > 35 ? 'var(--danger)' : 'var(--btn)')}</div><b class="${pc > 35 ? 'down' : ''}" style="width:38px">${pc}%</b></div>`,
          money(p - c),
        ];
      }),
    ) +
      `<div class="warnbox">Chicken Biryani and Chicken 65 cost more than the target since chicken went up to ₹240 a kg.</div>`,
    chip('Target 35%', 'info'),
    { sub: "From each dish's recipe at the latest purchase rates." },
  )}</div></div>`;
  },
});
/* inventory phone */
const invNav = (cur) =>
  phNav(
    [
      ['buy', 'Buy', 'cart', 'inv-ph-buy'],
      ['waste', 'Wastage', 'trash', 'inv-ph-waste'],
      ['count', 'Count', 'check', 'inv-ph-count'],
      ['low', 'Low stock', 'inv', 'inv-ph-low'],
    ],
    cur,
  );
scr({
  id: 'inv-ph-buy',
  mod: 'inv',
  kind: 'phone',
  name: 'Market buy',
  desc: 'Snap the bill, then add what you bought',
  icon: 'cart',
  render() {
    return phone(
      phHead('Market buy', 'Snap the bill, then add what you bought'),
      `<div class="col">${marketBuy()}</div>`,
      invNav('buy'),
    );
  },
});
scr({
  id: 'inv-ph-waste',
  mod: 'inv',
  kind: 'phone',
  name: 'Wastage',
  desc: 'Record what was thrown away',
  icon: 'trash',
  render() {
    return phone(
      phHead('Wastage', 'Record what was thrown away'),
      `<div class="col">${wasteForm(1)}</div>`,
      invNav('waste'),
    );
  },
});
scr({
  id: 'inv-ph-count',
  mod: 'inv',
  kind: 'phone',
  name: 'Stock count',
  desc: 'Evening count, one material at a time',
  icon: 'check',
  render() {
    const rows = countRows(),
      done = rows.filter((x) => x.has).length;
    return phone(
      phHead('Stock count', 'Evening count · [Branch name]'),
      `<div class="col" style="gap:10px"><div class="row"><span class="t2" style="flex:1">${done} of ${COUNT.length} counted</span></div>${bar((done / COUNT.length) * 100)}${rows.map((x) => `<div class="card row" style="padding:10px 12px"><div style="flex:1;min-width:0"><b>${x.r[0]}</b><div class="muted" style="font-size:12px">System says ${x.r[1]} ${x.r[2]}${x.has && x.d ? ` · <span class="${x.d < 0 ? 'down' : 'up'}">${x.d > 0 ? '+' : ''}${+x.d.toFixed(2)} ${x.r[2]}</span>` : ''}</div></div><input class="field" style="width:86px;height:40px;text-align:center" inputmode="decimal" data-in="cnt" data-v="${x.i}" data-key="pc${x.i}" value="${esc(x.c || '')}" placeholder="${x.r[2]}" aria-label="Counted ${esc(x.r[0])}"></div>`).join('')}${btn('Post count', { pri: 1, toast: 'Count posted' })}</div>`,
      invNav('count'),
    );
  },
});
scr({
  id: 'inv-ph-low',
  mod: 'inv',
  kind: 'phone',
  name: 'Low stock',
  desc: 'Tick what to order or buy',
  icon: 'inv',
  render() {
    const L2 = [
      ['Raw rice (ponni)', '18 kg left', '2 bags', 'Sri Murugan'],
      ['Urad dal', '9.5 kg left', '20 kg', 'Sri Murugan'],
      ['Mutton', 'Below zero', '8 kg', 'Fresh Farm'],
      ['Ghee', '2.8 kg left', '3 kg', 'Milk dealer'],
      ['Tomato', '6 kg left', '15 kg', 'Market'],
      ['Coffee powder', '800 g left', '2 kg', 'Sri Murugan'],
    ];
    const picked = L2.filter((_, i) => S.low[i]).length;
    return phone(
      phHead('Low stock', 'Tick what to order or buy'),
      `<div class="col" style="gap:10px">${L2.map(([n, l, q, s], i) => `<label class="card row" style="padding:10px 12px;cursor:pointer;${l === 'Below zero' ? 'border-color:var(--danger)' : ''}"><input type="checkbox" data-in="lowp" data-v="${i}" ${S.low[i] ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--btn)"><span style="flex:1"><b>${n}</b><div style="font-size:12px" class="${l === 'Below zero' ? 'down' : 'muted'}">${l} · ${s}</div></span>${chip(q, 'info')}</label>`).join('')}</div>`,
      `<div class="row" style="padding:12px 16px;border-top:1px solid var(--border);background:var(--surface)"><button class="btn pri" style="flex:1" data-a="toast" data-v="${picked} items added to orders">Order ${picked} items</button></div>${invNav('low')}`,
    );
  },
});
Object.assign(ACT, {
  invF: (v) => {
    S.invF = v;
  },
  gset: (v) => {
    const i = v.indexOf('|');
    const k = v.slice(0, i),
      val = v.slice(i + 1);
    S.g[k] = isNaN(+val) || val === '' ? val : +val;
  },
  wq: (v) => {
    S.wq = Math.max(0.1, Math.round((S.wq + +v) * 10) / 10);
  },
  mbadd: () => {
    S.mb.push(['Curry leaves', '2 bunches', 20]);
  },
});
Object.assign(INP, {
  cnt: (el) => {
    S.counts[el.dataset.v] = el.value.replace(/[^0-9.\-]/g, '');
  },
  lowp: (el) => {
    S.low[el.dataset.v] = el.checked;
  },
});

/* ---------- billing ---------- */
const MENU = [
  {
    code: 'MD',
    name: 'Masala Dosa',
    price: 90,
    veg: true,
    cat: 'dosa',
    fav: true,
    st: 'Main kitchen',
    gst: '5%',
  },
  {
    code: 'ID',
    name: 'Idli (2 pcs)',
    price: 40,
    veg: true,
    cat: 'tiffin',
    fav: true,
    st: 'Main kitchen',
    gst: '5%',
  },
  {
    code: 'VD',
    name: 'Medu Vada',
    price: 45,
    veg: true,
    cat: 'tiffin',
    fav: true,
    st: 'Main kitchen',
    gst: '5%',
  },
  {
    code: 'PG',
    name: 'Ven Pongal',
    price: 60,
    veg: true,
    cat: 'tiffin',
    st: 'Main kitchen',
    gst: '5%',
  },
  {
    code: 'GR',
    name: 'Ghee Roast Dosa',
    price: 120,
    veg: true,
    cat: 'dosa',
    st: 'Main kitchen',
    gst: '5%',
  },
  {
    code: 'OU',
    name: 'Onion Uttapam',
    price: 85,
    veg: true,
    cat: 'dosa',
    st: 'Main kitchen',
    gst: '5%',
  },
  {
    code: 'VB',
    name: 'Veg Biryani',
    price: 160,
    veg: true,
    cat: 'biryani',
    variants: true,
    st: 'Main kitchen',
    gst: '5%',
  },
  {
    code: 'CB',
    name: 'Chicken Biryani',
    price: 220,
    veg: false,
    cat: 'biryani',
    variants: true,
    fav: true,
    st: 'Main kitchen',
    gst: '5%',
  },
  {
    code: 'C65',
    name: 'Chicken 65',
    price: 180,
    veg: false,
    cat: 'starters',
    st: 'Tandoor',
    gst: '5%',
  },
  {
    code: 'SM',
    name: 'South Indian Meals',
    price: 150,
    veg: true,
    cat: 'meals',
    st: 'Main kitchen',
    gst: '5%',
  },
  {
    code: 'PBM',
    name: 'Paneer Butter Masala',
    price: 200,
    veg: true,
    cat: 'meals',
    st: 'Tandoor',
    gst: '5%',
  },
  {
    code: 'PR',
    name: 'Parotta Set',
    price: 100,
    veg: true,
    cat: 'meals',
    st: 'Tandoor',
    gst: '5%',
  },
  {
    code: 'FC',
    name: 'Filter Coffee',
    price: 30,
    veg: true,
    cat: 'bev',
    fav: true,
    st: 'Juice counter',
    gst: '5%',
  },
  {
    code: 'LJ',
    name: 'Fresh Lime Soda',
    price: 50,
    veg: true,
    cat: 'bev',
    st: 'Juice counter',
    gst: '5%',
  },
  {
    code: 'RK',
    name: 'Rava Kesari',
    price: 50,
    veg: true,
    cat: 'sweets',
    st: 'Main kitchen',
    gst: '5%',
  },
  {
    code: 'BM',
    name: 'Biryani Meal',
    price: 289,
    veg: false,
    cat: 'combos',
    combo: true,
    st: 'Main kitchen',
    gst: '5%',
  },
];
const CATS = [
  ['fav', 'Favourites'],
  ['all', 'All'],
  ['tiffin', 'Tiffin'],
  ['dosa', 'Dosa'],
  ['meals', 'Rice and meals'],
  ['biryani', 'Biryani'],
  ['starters', 'Starters'],
  ['bev', 'Beverages'],
  ['sweets', 'Sweets'],
  ['combos', 'Combos'],
];
Object.assign(S, {
  cat: 'fav',
  q: '',
  otype: 'dine',
  table: 'T4',
  billNo: 1042,
  payWith: 'cash',
  got: '',
  photos: true,
  opt: { size: 'Full', add: {}, note: {}, qty: 1 },
  held: [
    ['Table T7 · Dine-in', '4 items · held 12:20 PM', 780],
    ['Token 23 · Parcel', '2 items · held 12:31 PM', 310],
  ],
  cart: [
    {
      id: 'MD',
      name: 'Masala Dosa',
      unit: 90,
      qty: 2,
      veg: true,
      meta: 'Less oil',
    },
    {
      id: 'CB',
      name: 'Chicken Biryani',
      unit: 240,
      qty: 1,
      veg: false,
      meta: 'Full · + Extra raita',
    },
    { id: 'VD', name: 'Medu Vada', unit: 45, qty: 2, veg: true },
    { id: 'FC', name: 'Filter Coffee', unit: 30, qty: 3, veg: true },
  ],
});
const totals = () => {
  const sub = S.cart.reduce((a, c) => a + c.unit * c.qty, 0),
    disc = sub > 0 ? 25 : 0,
    tx = sub - disc,
    cg = Math.round(tx * 2.5) / 100,
    gross = tx + cg * 2,
    total = Math.round(gross);
  return {
    sub,
    disc,
    cg,
    total,
    ro: total - gross,
    n: S.cart.reduce((a, c) => a + c.qty, 0),
  };
};
const itemTile = (m) => {
  const n = (S.cart.find((x) => x.id === m.code) || {}).qty || 0,
    off = S.g['off_' + m.code];
  return `<button class="item ${n ? 'in' : ''}" data-a="add" data-v="${m.code}" ${off ? 'disabled style="opacity:.5"' : ''} aria-label="Add ${esc(m.name)}, ${money(m.price)}">${S.photos ? (IMG[m.code] ? `<img src="${imgSrc(m.code)}" alt="">` : `<div class="ph"><small>No photo yet</small></div>`) : ''}${n ? `<span class="q">× ${n}</span>` : ''}
  <div class="info"><span class="nm">${vm(m.veg)}<span>${m.name}</span></span><span class="row" style="justify-content:space-between"><span class="pr">${m.combo ? 'from ' : ''}${money(m.price)}</span>${m.variants ? '<span class="var">Half / Full</span>' : m.combo ? '<span class="var">Combo</span>' : off ? '<span class="chip grey">Out of stock</span>' : ''}</span></div></button>`;
};
const cartLines = () =>
  S.cart.length
    ? S.cart
        .map(
          (c) =>
            `<div class="line">${vm(c.veg)}<div class="nm"><b>${c.name}</b><small class="muted">${c.meta ? c.meta + ' · ' : ''}${money(c.unit)} each</small></div><div class="qty"><button data-a="dec" data-v="${c.id}" aria-label="One less ${esc(c.name)}">−</button><span>${c.qty}</span><button data-a="inc" data-v="${c.id}" aria-label="One more ${esc(c.name)}">+</button></div><b style="width:60px;text-align:right">${money(c.unit * c.qty)}</b></div>`,
        )
        .join('')
    : '<div class="empty">Tap items to start a bill.</div>';
const totalsBlock = (T, compact) =>
  `<div class="r"><span>Subtotal</span><span>${money2(T.sub)}</span></div><div class="r"><span>Discount <button class="linkbtn" data-a="toast" data-v="Discount editor opened">Edit</button></span><span>− ${money2(T.disc)}</span></div>${compact ? `<div class="r"><span>CGST 2.5% + SGST 2.5%</span><span>${money2(T.cg * 2)}</span></div>` : `<div class="r"><span>CGST 2.5%</span><span>${money2(T.cg)}</span></div><div class="r"><span>SGST 2.5%</span><span>${money2(T.cg)}</span></div>`}<div class="r"><span>Round-off</span><span>${T.ro < 0 ? '− ' : '+ '}${money2(Math.abs(T.ro))}</span></div><div class="r g"><span>Total</span><span>${money(T.total)}</span></div>`;
const billTitle = () =>
  ({
    dine: 'Table ' + S.table + ' · 3 guests',
    take: 'Takeaway · Token 27',
    parcel: 'Parcel · Token 27',
  })[S.otype];
scr({
  id: 'bill-counter',
  mod: 'bill',
  kind: 'desk',
  name: 'Counter billing',
  tab: 'Counter',
  icon: 'bill',
  sub: 'Saturday, 19 December · Lunch service',
  render() {
    const q = S.q.trim().toLowerCase(),
      T = totals();
    const items = MENU.filter((m) =>
      q
        ? m.name.toLowerCase().includes(q)
        : S.cat === 'all' || (S.cat === 'fav' ? m.fav : m.cat === S.cat),
    );
    return `<div class="bill"><section class="menuarea" aria-label="Menu">
  <div class="row wrap">${seg('otype', S.otype, [
    ['dine', 'Dine-in'],
    ['take', 'Takeaway'],
    ['parcel', 'Parcel'],
  ])}<div class="grow"></div><label class="row" style="gap:8px;font-weight:600;font-size:13px">Photos ${sw(S.photos, 'photos', '', 'Food photos')}</label><button class="btn sm" data-a="dlg" data-v="held">Held bills <span class="badge" style="background:var(--btn);color:var(--on-btn)">${S.held.length}</span></button><button class="btn sm" data-a="go" data-v="kitchen-display">Ready to serve <span class="badge" style="background:var(--ok);">3</span></button></div>
  <div class="row wrap"><label class="search" style="display:flex;min-width:0;flex:1 1 220px">${ic('search')}<input data-in="q" data-key="q" value="${esc(S.q)}" placeholder="Search items or type a code" aria-label="Search items"><kbd class="kbd">/</kbd></label><input class="field" style="max-width:200px" placeholder="Customer phone" aria-label="Customer phone"></div>
  <div class="cats" role="tablist" aria-label="Categories">${CATS.map(
    ([k, l]) => {
      const n = MENU.filter(
        (m) => k === 'all' || (k === 'fav' ? m.fav : m.cat === k),
      ).length;
      return `<button class="pill ${S.cat === k && !q ? 'on' : ''}" data-a="cat" data-v="${k}">${k === 'fav' ? '★ ' : ''}${l} <small>${n}</small></button>`;
    },
  ).join('')}</div>
  <div class="grid ${S.photos ? '' : 'dense'}">${items.map(itemTile).join('') || '<div class="empty">No items match. Try another word.</div>'}</div>
  </section>
  <aside class="cart ${S.g.cartOpen ? 'show' : ''}" aria-label="Current bill"><div class="hd"><div class="row"><div style="flex:1"><b style="font-size:17px">${billTitle()}</b><div class="muted" style="font-size:13px">Bill #A-${S.billNo} · ${T.n} items · 12:40 PM</div></div>${S.g.cartOpen ? `<button class="iconbtn" data-a="gsw" data-v="cartOpen" data-d="0" aria-label="Close bill">${ic('close')}</button>` : btn('Open', { sm: 1, a: 'go', v: 'bill-tables' })}</div></div>
  <div class="lines">${cartLines()}</div>
  <div class="tot">${totalsBlock(T)}
  <div class="row" style="margin-top:6px"><button class="btn" style="flex:1" data-a="hold" ${S.cart.length ? '' : 'disabled'}>Hold</button><button class="btn" style="flex:1" data-a="kot" ${S.cart.length ? '' : 'disabled'}>Print KOT</button><button class="btn pri" style="flex:1.3" data-a="pay" ${S.cart.length ? '' : 'disabled'}>Pay ${money(T.total)}</button></div></div></aside></div>
  <button class="mcart" data-a="gsw" data-v="cartOpen" data-d="0"><span>${ic('cart')} ${T.n} items</span><span>View bill · ${money(T.total)}</span></button>`;
  },
});
scr({
  id: 'bill-dialogs',
  mod: 'bill',
  kind: 'desk',
  name: 'Item options, payment and held bills',
  tab: 'Item options and payment',
  icon: 'cash',
  sub: 'Opened over the billing screen',
  render() {
    return `<div class="content">${intro('These open over the billing screen: tap an item with options, press Pay, or open Held bills. You can try each one here.', `<div class="row wrap">${btn('Item options', { a: 'dlg', v: 'opt:CB', sm: 1 })}${btn('Payment', { a: 'pay', sm: 1 })}${btn('Held bills', { a: 'dlg', v: 'held', sm: 1 })}</div>`)}
  <div class="dlgrow"><div class="card">${optBody('CB')}</div><div class="card">${payBody()}</div><div class="card">${heldBody()}</div></div></div>`;
  },
});
const TABLES = [
  ['T1', '2 seats', 'busy', '₹360 · 11 min'],
  ['T2', '4 seats', 'busy', '₹420 · 6 min'],
  ['T3', '4 seats', 'free', ''],
  ['T4', '4 seats', 'busy', '₹604 · 32 min'],
  ['T5', '6 seats', 'free', ''],
  ['T6', '4 seats', 'bill', 'Bill printed · ₹483'],
  ['T7', '2 seats', 'held', 'Held · ₹780'],
  ['T8', '8 seats', 'free', 'Booked for 8 PM'],
  ['T9', '4 seats', 'busy', '₹390 · 4 min'],
  ['T10', '2 seats', 'free', ''],
  ['T11', '4 seats', 'free', ''],
  ['T12', '6 seats', 'bill', 'Bill printed · ₹2,140'],
];
scr({
  id: 'bill-tables',
  mod: 'bill',
  kind: 'desk',
  name: 'Table map',
  tab: 'Tables',
  icon: 'grid',
  extra: true,
  render() {
    return `<div class="content"><div class="row wrap">${chip('4 eating', 'info')}${chip('2 waiting to pay', 'warn')}${chip('1 held', 'grey')}${chip('5 free', 'grey')}<div class="grow"></div>${btn('Merge tables', { sm: 1, soft: 1 })}${btn('Move table', { sm: 1 })}</div>
  <div class="tables">${TABLES.map(([n, s, st, info]) => `<button class="tablecard ${st}" data-a="opentable" data-v="${n}"><b>${n}</b><small class="muted">${s}</small>${chip(st === 'busy' ? 'Eating' : st === 'bill' ? 'Waiting to pay' : st === 'held' ? 'Bill on hold' : 'Free', st === 'busy' ? 'info' : st === 'bill' ? 'warn' : 'grey')}<small class="t2">${info}</small></button>`).join('')}</div></div>`;
  },
});
scr({
  id: 'bill-today',
  mod: 'bill',
  kind: 'desk',
  name: 'Bills today',
  tab: 'Bills today',
  icon: 'receipt',
  extra: true,
  render() {
    const rows = [
      ['A-1041', '12:41 PM', 'Table T2', 'UPI', 1180, 'Paid'],
      ['A-1040', '12:38 PM', 'Token 24 · Parcel', 'Cash', 460, 'Paid'],
      ['A-1039', '12:30 PM', 'Table T7', 'Card', 2140, 'Paid'],
      ['A-1038', '12:22 PM', 'Token 23 · Takeaway', 'UPI', 210, 'Paid'],
      ['A-1037', '12:10 PM', 'Table T1', 'Cash', 890, 'Cancelled'],
      ['A-1036', '11:58 AM', 'Table T5', 'Split', 1560, 'Paid'],
    ];
    return `<div class="content">${kpis([
      ['Bills today', '212', '18 more than last Saturday', 'up'],
      ['Sales today', '₹86,450', '8% more than last Saturday', 'up'],
      ['Average bill', '₹408', 'Last Saturday ₹391'],
      ['Cancelled', '2', '₹640 in all'],
    ])}
  ${card(
    '',
    tbl(
      ['Bill', 'Time', 'For', 'Paid by', '#Amount', 'Status', ''],
      rows.map((r) => [
        `<b>${r[0]}</b>`,
        r[1],
        r[2],
        r[3],
        `<b>${money(r[4])}</b>`,
        chip(r[5], r[5] === 'Paid' ? 'ok' : 'bad'),
        btn('Reprint', { sm: 1, icon: 'print', toast: 'Reprinted ' + r[0] }),
      ]),
    ),
    '',
    { flush: 1 },
  )}</div>`;
  },
});
/* phone billing */
scr({
  id: 'bill-phone',
  mod: 'bill',
  kind: 'phone',
  name: 'Counter billing, phone',
  desc: 'Pick items, see the bill at the bottom',
  icon: 'bill',
  render() {
    const T = totals(),
      items = MENU.filter(
        (m) => S.cat === 'all' || (S.cat === 'fav' ? m.fav : m.cat === S.cat),
      );
    return phone(
      phHead(
        '[Restaurant name]',
        '[Branch name] · Ravi K, cashier',
        `<button class="iconbtn" style="width:36px;height:36px" data-a="dlg" data-v="held" aria-label="Held bills">${ic('receipt')}<span class="dot" style="background:var(--btn)"></span></button>`,
      ),
      `<div class="col" style="gap:12px">${seg('otype', S.otype, [
        ['dine', 'Dine-in'],
        ['take', 'Takeaway'],
        ['parcel', 'Parcel'],
      ])}<div class="row"><span class="chip info">T4 · 3</span><label class="search" style="display:flex;flex:1;min-width:0">${ic('search')}<input placeholder="Search items" aria-label="Search items"></label></div>
  <div class="cats">${CATS.slice(0, 8)
    .map(
      ([k, l]) =>
        `<button class="pill ${S.cat === k ? 'on' : ''}" data-a="cat" data-v="${k}">${l}</button>`,
    )
    .join('')}</div>
  <div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${items.map(itemTile).join('')}</div><div style="height:70px"></div></div>
  <button class="mcart in-ph" data-a="phgo" data-v="bill-sheet"><span>${ic('cart')} Table T4 · ${T.n} items</span><span>View bill · ${money(T.total)}</span></button>`,
      NAV5('bill'),
    );
  },
});
scr({
  id: 'bill-sheet',
  mod: 'bill',
  kind: 'phone',
  name: 'Bill sheet, phone',
  desc: 'The bill slides up over the items',
  icon: 'receipt',
  render() {
    const T = totals();
    return phone(
      phHead(
        'Table T4 · Dine-in',
        `Bill #A-${S.billNo} · ${T.n} items`,
        `<button class="iconbtn" style="width:36px;height:36px" data-a="phgo" data-v="bill-phone" aria-label="Close">${ic('close')}</button>`,
      ),
      `<div class="col" style="gap:0">${cartLines()}</div><div class="tot" style="padding:12px 0">${totalsBlock(T, 1)}</div>${seg(
        'payWith',
        S.payWith,
        [
          ['cash', 'Cash'],
          ['upi', 'UPI'],
          ['card', 'Card'],
          ['split', 'Split'],
        ],
      )}`,
      `<div class="row" style="padding:12px 16px;border-top:1px solid var(--border);background:var(--surface)"><button class="btn" style="flex:1" data-a="hold">Hold</button><button class="btn" style="flex:1" data-a="kot">Print KOT</button><button class="btn pri" style="flex:1.4" data-a="pay">Pay ${money(T.total)}</button></div>`,
    );
  },
});

/* dialogs */
const ADDONS = [
  ['Extra raita', 20],
  ['Boiled egg', 15],
  ['Extra salna', 20],
];
function optBody(code) {
  const m = MENU.find((x) => x.code === code) || MENU[7],
    o = S.opt,
    half = Math.round((m.price * 0.64) / 10) * 10;
  const unit =
    (o.size === 'Half' ? half : m.price) +
    ADDONS.reduce((a, [n, p]) => a + (o.add[n] ? p : 0), 0);
  return `<div class="dh"><h2>${m.name}</h2><button class="iconbtn" data-a="dlgclose" aria-label="Close">${ic('close')}</button></div><div class="db">
  <div class="col" style="gap:8px"><b>Portion</b><div class="g2e" style="gap:8px">${[
    ['Half', half],
    ['Full', m.price],
  ]
    .map(
      ([n, p]) =>
        `<button class="preset ${o.size === n ? 'on' : ''}" data-a="optsize" data-v="${n}"><span style="flex:1"><b>${n}</b></span><b>${money(p)}</b></button>`,
    )
    .join('')}</div></div>
  <div class="col" style="gap:6px"><b>Add-ons</b>${ADDONS.map(([n, p]) => `<label class="row" style="cursor:pointer;padding:6px 0"><input type="checkbox" data-in="optadd" data-v="${n}" ${o.add[n] ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--btn)"><span style="flex:1">${n}</span><span class="t2">+ ${money(p)}</span></label>`).join('')}</div>
  <div class="col" style="gap:8px"><b>Note for kitchen</b><div class="row wrap" style="gap:8px">${['Less spicy', 'No onion', 'Pack separately'].map((n) => `<button class="pill ${o.note[n] ? 'on' : ''}" data-a="optnote" data-v="${n}">${n}</button>`).join('')}</div></div></div>
  <div class="df"><div class="qty"><button data-a="optqty" data-v="-1" aria-label="One less">−</button><span>${o.qty}</span><button data-a="optqty" data-v="1" aria-label="One more">+</button></div><div class="grow"></div><button class="btn pri" data-a="optadd2" data-v="${m.code}">Add to bill · ${money(unit * o.qty)}</button></div>`;
}
function payBody() {
  const T = totals(),
    got = parseFloat(S.got) || 0,
    quick = [
      T.total,
      Math.ceil(T.total / 100) * 100,
      Math.ceil(T.total / 500) * 500,
      2000,
    ].filter((v, i, a) => a.indexOf(v) === i);
  const body =
    S.payWith === 'cash'
      ? `<label class="lab">Cash received<input class="field" inputmode="numeric" data-in="got" data-key="got" value="${esc(S.got)}" placeholder="₹"></label><div class="row wrap">${quick.map((v) => `<button class="pill ${String(v) === S.got ? 'on' : ''}" data-a="got" data-v="${v}">${money(v)}</button>`).join('')}</div>${kv('Change to return', money(Math.max(0, got - T.total)), { big: 1, cls: 'up' })}`
      : S.payWith === 'upi'
        ? `<div class="col" style="align-items:center;gap:8px">${qr(150)}<b>Ask the guest to scan with any UPI app</b><small class="muted" style="text-align:center">The bill closes when the payment is confirmed. You can also mark it paid by hand.</small>${chip('Waiting for payment', 'warn')}</div>`
        : S.payWith === 'card'
          ? `<p class="t2" style="margin:0">Take ${money(T.total)} on the card machine.</p>${field('Last 4 digits of the slip (optional)', '', { ph: '0000' })}`
          : `<div class="col" style="gap:8px">${[
              ['Cash', 300],
              ['UPI', T.total - 300],
            ]
              .map(
                ([m, a]) =>
                  `<div class="row"><span class="chip grey" style="width:64px;justify-content:center">${m}</span><input class="field" value="${money(a)}" aria-label="${m} amount"></div>`,
              )
              .join(
                '',
              )}${btn('+ Add another payment', { sm: 1, soft: 1, style: 'align-self:flex-start' })}${kv('Remaining', '₹0', { cls: 'up' })}</div>`;
  return `<div class="dh"><h2>Payment</h2><button class="iconbtn" data-a="dlgclose" aria-label="Close">${ic('close')}</button></div><div class="db"><div class="row"><div style="flex:1"><small class="muted">${billTitle()} · Bill #A-${S.billNo}</small><div class="t2">Total due</div></div><b style="font-size:28px">${money(T.total)}</b></div>
  <div class="paygrid" style="grid-template-columns:repeat(4,1fr)">${[
    ['cash', 'Cash', 'cash'],
    ['upi', 'UPI', 'phone'],
    ['card', 'Card', 'receipt'],
    ['split', 'Split', 'copy'],
  ]
    .map(
      ([k, l, i]) =>
        `<button class="${S.payWith === k ? 'on' : ''}" data-a="payWith" data-v="${k}">${ic(i)}${l}</button>`,
    )
    .join('')}</div>${body}</div>
  <div class="df"><button class="btn pri" style="flex:1" data-a="paid">Complete and print bill</button></div>`;
}
function heldBody() {
  return `<div class="dh"><h2>Held bills</h2>${chip(S.held.length + ' waiting', 'info')}<button class="iconbtn" data-a="dlgclose" aria-label="Close">${ic('close')}</button></div><div class="db">${S.held.length ? S.held.map(([t, m, a], i) => `<div class="row" style="border-bottom:1px solid var(--border);padding-bottom:12px"><div style="flex:1"><b>${t}</b><div class="muted" style="font-size:13px">${m}</div></div><b>${money(a)}</b>${btn('Resume', { sm: 1, soft: 1, a: 'resume', v: String(i) })}</div>`).join('') : `<div class="empty"><b>No bills on hold</b><div>Hold a bill to keep it here while the table decides.</div></div>`}<small class="muted">Holding a bill keeps its items and any KOT already sent. Resume it from here or from the table map.</small></div>`;
}
const qr = (px = 160) =>
  `<svg width="${px}" height="${px}" viewBox="0 0 21 21" role="img" aria-label="UPI QR code" style="background:#fff;padding:8px;border-radius:12px;border:1px solid var(--border);flex:none">${Array.from(
    { length: 441 },
    (_, i) => {
      const x = i % 21,
        y = (i / 21) | 0,
        inF = (a, b) => x >= a && x < a + 7 && y >= b && y < b + 7,
        f = inF(0, 0) || inF(14, 0) || inF(0, 14);
      let on;
      if (f) {
        const ox = x >= 14 ? x - 14 : x,
          oy = y >= 14 ? y - 14 : y;
        on =
          ox === 0 ||
          oy === 0 ||
          ox === 6 ||
          oy === 6 ||
          (ox > 1 && ox < 5 && oy > 1 && oy < 5);
      } else on = (x * 7 + y * 13 + x * y) % 3 === 0;
      return on
        ? `<rect x="${x}" y="${y}" width="1" height="1" fill="#111"/>`
        : '';
    },
  ).join('')}</svg>`;

/* ---------- kitchen ---------- */
Object.assign(S, {
  station: 'all',
  kview: 'new',
  kds: [
    {
      id: 118,
      where: 'Table T9',
      type: 'Dine-in',
      placed: '12:35 PM',
      mins: 5,
      st: 'Tandoor',
      lane: 'new',
      items: [[2, 'Chicken 65', false, '']],
      done: [],
    },
    {
      id: 119,
      where: 'Table T2',
      type: 'Dine-in',
      placed: '12:22 PM',
      mins: 18,
      st: 'Main kitchen',
      lane: 'prep',
      items: [
        [2, 'Ghee Roast Dosa', true, ''],
        [1, 'Ven Pongal', true, 'less ghee'],
      ],
      done: [],
    },
    {
      id: 120,
      where: 'Token 25',
      type: 'Parcel',
      placed: '12:27 PM',
      mins: 13,
      st: 'Main kitchen',
      lane: 'prep',
      items: [[1, 'Veg Biryani · Half', true, 'extra spicy']],
      done: [0],
    },
    {
      id: 121,
      where: 'Table T7',
      type: 'Dine-in',
      placed: '12:30 PM',
      mins: 10,
      st: 'Main kitchen',
      lane: 'new',
      add: 'KOT 112',
      items: [[1, 'Onion Uttapam', true, 'less spicy']],
      done: [],
    },
    {
      id: 122,
      where: 'Token 27',
      type: 'Takeaway',
      placed: '12:33 PM',
      mins: 7,
      st: 'Main kitchen',
      lane: 'new',
      items: [[3, 'Medu Vada', true, '']],
      done: [],
      cancel: true,
    },
    {
      id: 117,
      where: 'Table T4',
      type: 'Dine-in',
      placed: '12:38 PM',
      mins: 2,
      st: 'Main kitchen',
      lane: 'new',
      items: [
        [2, 'Masala Dosa', true, 'less oil'],
        [1, 'Chicken Biryani · Full · + Extra raita', false, ''],
      ],
      done: [],
    },
    {
      id: 123,
      where: 'Table T4',
      type: 'Dine-in',
      placed: '12:38 PM',
      mins: 2,
      st: 'Tandoor',
      lane: 'prep',
      items: [
        [1, 'Tandoori Chicken', false, ''],
        [4, 'Butter Naan', true, ''],
      ],
      done: [],
    },
    {
      id: 124,
      where: 'Table T4',
      type: 'Dine-in',
      placed: 'just now',
      mins: 0,
      st: 'Juice counter',
      lane: 'new',
      items: [[3, 'Filter Coffee', true, 'one without sugar']],
      done: [],
    },
  ],
  ready: [
    [
      114,
      'Token 24',
      'Parcel',
      '5 min',
      '1 × Veg Biryani, 2 × Parotta',
      'Main kitchen',
    ],
    [
      115,
      'Table T3',
      'Dine-in',
      '3 min',
      '2 × Masala Dosa, 1 × Pongal',
      'Main kitchen',
    ],
    [
      116,
      'Table T6',
      'Dine-in',
      '1 min',
      '2 × Fresh Lime Soda',
      'Juice counter',
    ],
  ],
});
const kot = (k, big) => {
  const late = k.mins >= 15,
    lane = k.lane;
  return `<article class="ticket ${late ? 'late' : ''} ${k.add ? 'addl' : ''}"><div class="th col" style="gap:6px;align-items:stretch"><div class="row"><b style="flex:1;font-size:${big ? 20 : 17}px">KOT ${k.id}</b><span class="row" style="gap:4px;font-weight:700;color:${late ? 'var(--danger)' : 'var(--text2)'}">${ic('clock', 2.2).replace('<svg', '<svg width="16" height="16"')}${k.mins} min</span></div>
  <div style="font-size:13px"><b>${k.where}</b> <span class="muted">· ${k.type} · ${k.placed}</span></div><div class="row wrap" style="gap:6px">${chip(lane === 'new' ? 'New' : 'Preparing', lane === 'new' ? 'info' : 'warn')}${late ? '<span class="chip" style="background:var(--danger);color:#fff">Late</span>' : ''}${k.add ? chip('Additional · adds to ' + k.add, 'warn') : ''}${S.station === 'all' ? chip(k.st, 'grey') : ''}</div></div>
  <ul>${k.items.map(([n, nm, veg, note], i) => `<li class="${k.done.includes(i) || k.cancel ? 'done' : ''}"><span class="n">${n}×</span>${vm(veg)}<div style="flex:1"><button class="linkbtn" style="color:var(--text);font-weight:600;font-size:15px;text-align:left" data-a="itemdone" data-v="${k.id}:${i}">${nm}</button>${note ? `<div class="note">Note: ${note}</div>` : ''}</div></li>`).join('')}</ul>
  ${k.cancel ? `<p class="note" style="color:var(--danger);padding:0 14px">Cancelled by the counter at 12:39 PM. Don't make this.</p>` : ''}
  <div style="padding:10px 14px 14px"><button class="btn ${k.cancel ? '' : lane === 'new' ? 'pri' : 'soft'} lg" style="width:100%;height:48px" data-a="bump" data-v="${k.id}">${k.cancel ? 'Clear' : lane === 'new' ? 'Start preparing' : 'Mark ready'}</button></div></article>`;
};
scr({
  id: 'kitchen-display',
  mod: 'kitchen',
  kind: 'desk',
  name: 'Kitchen display',
  tab: 'Kitchen display',
  icon: 'tv',
  sub: 'Tablet or TV in the kitchen · Late after 15 min',
  render() {
    const list = S.kds.filter((k) => S.station === 'all' || k.st === S.station),
      rd = S.ready.filter((r) => S.station === 'all' || r[5] === S.station);
    const lane = (k, l, dot) => {
      const t = list.filter((x) => x.lane === k);
      return `<section class="lane" aria-label="${l}"><div class="lh"><span class="kdot" style="background:${dot}"></span><span style="flex:1">${l}</span>${chip(t.length, 'grey')}</div>${t.map((x) => kot(x, 1)).join('') || '<div class="empty">Nothing here</div>'}</section>`;
    };
    return `<div class="content"><div class="row wrap">${seg(
      'station',
      S.station,
      [
        ['all', 'All stations'],
        ['Main kitchen', 'Main kitchen'],
        ['Tandoor', 'Tandoor'],
        ['Juice counter', 'Juice counter'],
      ],
    )}<div class="grow"></div>${chip('Late after 15 min', 'grey')}<b>12:40 PM</b></div>
  <div class="kds">${lane('new', 'New', 'var(--warn)')}${lane('prep', 'Preparing', 'var(--p-text)')}<section class="lane"><div class="lh"><span class="kdot" style="background:var(--ok)"></span><span style="flex:1">Ready for pickup</span>${chip(rd.length, 'grey')}</div>${rd.map((r) => `<div class="ticket" style="padding:12px 14px"><div class="row"><div style="flex:1"><b style="font-size:16px">${r[1]}</b><div class="muted" style="font-size:12px">KOT ${r[0]} · ${r[2]} · ${r[5]} · ready ${r[3]} ago</div><div style="font-weight:600;font-size:13px;margin-top:4px">${r[4]}</div></div>${btn('Served', { sm: 1, a: 'served', v: String(r[0]) })}</div></div>`).join('') || '<div class="empty">Nothing waiting</div>'}</section></div></div>`;
  },
});
scr({
  id: 'kitchen-phone',
  mod: 'kitchen',
  kind: 'phone',
  name: 'Kitchen, phone',
  desc: "One column at a time, for a cook's phone",
  icon: 'kitchen',
  render() {
    const list = S.kds.filter((k) => S.station === 'all' || k.st === S.station),
      late = list.filter((k) => k.mins >= 15 && k.lane !== 'ready').length;
    const v = S.kview,
      shown = list.filter((k) => k.lane === v);
    return phone(
      phHead(
        'Kitchen',
        '12:40 PM',
        `<button class="iconbtn" style="width:36px;height:36px" data-a="dark" aria-label="Light or dark">${ic(isDark() ? 'sun' : 'moon')}</button>`,
      ),
      `<div class="col" style="gap:12px">${seg('station', S.station, [
        ['all', 'All'],
        ['Main kitchen', 'Main'],
        ['Tandoor', 'Tandoor'],
        ['Juice counter', 'Juice'],
      ])}${seg('kview', v, [
        ['new', 'New ' + list.filter((k) => k.lane === 'new').length],
        ['prep', 'Preparing ' + list.filter((k) => k.lane === 'prep').length],
        ['ready', 'Ready ' + S.ready.length],
      ])}
  ${late ? `<div class="warnbox" style="background:var(--danger-soft);color:var(--danger)"><b>${late === 1 ? '1 order is past 15 minutes' : late + ' orders are past 15 minutes'}</b></div>` : ''}
  ${v === 'ready' ? `<div class="card" style="padding:4px 16px">${S.ready.map((r) => `<div class="row" style="padding:12px 0;border-bottom:1px solid var(--border)"><div style="flex:1"><b>${r[1]}</b><div class="muted" style="font-size:12px">KOT ${r[0]} · ${r[2]} · ready ${r[3]} ago</div><div style="font-weight:600;font-size:13px">${r[4]}</div></div>${btn('Served', { sm: 1, a: 'served', v: String(r[0]) })}</div>`).join('')}</div>` : shown.map((k) => kot(k)).join('') || '<div class="empty">Nothing here</div>'}</div>`,
      NAV5('kitchen'),
    );
  },
});

/* actions */
Object.assign(ACT, {
  cat: (v) => {
    S.cat = v;
    S.q = '';
  },
  otype: (v) => {
    S.otype = v;
  },
  photos: () => {
    S.photos = !S.photos;
  },
  opentable: (v) => {
    S.table = v;
    S.otype = 'dine';
    ACT.go('bill-counter');
  },
  add: (v) => {
    const m = MENU.find((x) => x.code === v);
    if (m.combo) {
      S.dlg = 'combo:' + v;
      S.g.cq = 1;
      return;
    }
    if (m.variants) {
      S.opt = { size: 'Full', add: {}, note: {}, qty: 1 };
      S.dlg = 'opt:' + v;
      return;
    }
    const c = S.cart.find((x) => x.id === v);
    if (c) c.qty++;
    else
      S.cart.push({ id: v, name: m.name, unit: m.price, qty: 1, veg: m.veg });
  },
  inc: (v) => {
    S.cart.find((x) => x.id === v).qty++;
  },
  dec: (v) => {
    const c = S.cart.find((x) => x.id === v);
    c.qty--;
    if (!c.qty) S.cart = S.cart.filter((x) => x !== c);
  },
  optsize: (v) => {
    S.opt.size = v;
  },
  optnote: (v) => {
    S.opt.note[v] = !S.opt.note[v];
  },
  optqty: (v) => {
    S.opt.qty = Math.max(1, S.opt.qty + +v);
  },
  optadd2: (v) => {
    const m = MENU.find((x) => x.code === v),
      o = S.opt,
      half = Math.round((m.price * 0.64) / 10) * 10,
      adds = ADDONS.filter(([n]) => o.add[n]);
    const unit =
      (o.size === 'Half' ? half : m.price) +
      adds.reduce((a, [, p]) => a + p, 0);
    const meta = [
      o.size,
      ...adds.map(([n]) => '+ ' + n),
      ...Object.keys(o.note).filter((n) => o.note[n]),
    ].join(' · ');
    const id = v + '-' + meta;
    const c = S.cart.find((x) => x.id === id);
    if (c) c.qty += o.qty;
    else S.cart.push({ id, name: m.name, unit, qty: o.qty, veg: m.veg, meta });
    S.dlg = null;
    toast(m.name + ' added');
  },
  hold: () => {
    const T = totals();
    S.held.unshift([billTitle(), T.n + ' items · held just now', T.total]);
    S.cart = [];
    S.billNo++;
    toast('Bill held. Resume it from Held bills.');
  },
  resume: (v) => {
    const h = S.held.splice(+v, 1)[0];
    S.dlg = null;
    toast(h[0] + ' resumed');
  },
  kot: () => {
    toast('KOT ' + (125 + S.kds.length - 8) + ' sent to the kitchen');
    S.kds.push({
      id: 125 + S.kds.length - 8,
      where: S.otype === 'dine' ? 'Table ' + S.table : 'Token 27',
      type: { dine: 'Dine-in', take: 'Takeaway', parcel: 'Parcel' }[S.otype],
      placed: 'just now',
      mins: 0,
      st: 'Main kitchen',
      lane: 'new',
      items: S.cart.map((c) => [c.qty, c.name, c.veg, c.meta || '']),
      done: [],
    });
  },
  pay: () => {
    S.dlg = 'pay';
    S.got = '';
    S.g.cartOpen = false;
  },
  payWith: (v) => {
    S.payWith = v;
  },
  got: (v) => {
    S.got = v;
  },
  paid: () => {
    const T = totals();
    toast('Bill #A-' + S.billNo + ' paid · ' + money(T.total) + ' · printing');
    S.billNo++;
    S.cart = [];
    S.dlg = null;
  },
  station: (v) => {
    S.station = v;
  },
  kview: (v) => {
    S.kview = v;
  },
  bump: (v) => {
    const k = S.kds.find((x) => x.id === +v);
    if (k.cancel || k.lane === 'prep') {
      S.kds = S.kds.filter((x) => x !== k);
      if (!k.cancel) {
        S.ready.unshift([
          k.id,
          k.where,
          k.type,
          'just now',
          k.items.map((i) => i[0] + ' × ' + i[1]).join(', '),
          k.st,
        ]);
        toast(k.where + ' is ready');
      }
    } else k.lane = 'prep';
  },
  served: (v) => {
    S.ready = S.ready.filter((r) => r[0] !== +v);
    toast('Marked as served');
  },
  itemdone: (v) => {
    const [id, i] = v.split(':'),
      k = S.kds.find((x) => x.id === +id),
      n = +i;
    k.done = k.done.includes(n)
      ? k.done.filter((x) => x !== n)
      : k.done.concat(n);
  },
});
Object.assign(INP, {
  q: (el) => {
    S.q = el.value;
  },
  got: (el) => {
    S.got = el.value.replace(/[^0-9.]/g, '');
  },
  optadd: (el) => {
    S.opt.add[el.dataset.v] = el.checked;
  },
});

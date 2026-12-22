/* ---------- final screens in the clean, roomy look ---------- */
Object.assign(P, {
  bksp: 'M21 5H9l-6 7 6 7h12zM12 9l6 6M18 9l-6 6',
  move: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  send: 'M4 12l16-8-6 16-3-7-7-1z',
  bag: 'M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 0 1 6 0v2',
  table: 'M4 9h16M6 9v10M18 9v10M8 5h8',
  alert: 'M12 3l10 18H2L12 3zM12 10v4M12 17h0',
});
const NARROW = () =>
  !!(window.matchMedia && matchMedia('(max-width:900px)').matches);
const MI = (c) => MENU.find((m) => m.code === c);
const QK = ['MD', 'ID', 'VD', 'FC', 'CB', 'GR', 'SM', 'VB', 'C65', 'OU'];
const mkLine = (c, qty, meta) => {
  const m = MI(c);
  return {
    id: c,
    name: m.name,
    unit: m.price,
    qty,
    veg: m.veg,
    meta: meta || '',
    sent: 0,
  };
};
const NOW = '12:41 PM',
  TODAY = 'Saturday, 19 December';
const pic = (c, cls = '') =>
  IMG[c]
    ? `<img class="${cls}" src="${imgSrc(c)}" alt="">`
    : `<span class="noimg ${cls}">${esc(c)}</span>`;
const offOf = (c) => S.g['off_' + c];
Object.assign(S.g, { off_PG: 'Rest of today', off_LJ: 'For 1 hour' });

const F = {
  svc: 'both',
  q: '',
  cat: 'fav',
  sheet: false,
  cur: 'T4',
  token: 27,
  billNo: 1050,
  kot: 118,
  bills: {},
  pay: {
    method: 'cash',
    got: '',
    print: true,
    wa: false,
    next: true,
    splitCash: '',
  },
  done: [],
  sales: 86450,
  billsToday: 131,
  plan: 'list',
  selT: 'T4',
  tsheet: null,
  seatN: 2,
  draft: null,
  lsel: 'T6',
  kst: 'All',
  klane: 'new',
  called: 24,
  ciQ: '',
  ciSel: null,
  pin: '',
  ciDone: null,
  cap: { t: 'T6', q: '', cat: 'fav', items: { MD: 2, FC: 2 }, pick: false },
  offQ: '',
  offAsk: null,
  ex: { amt: '', cat: 'Milk', by: 'Cash', photo: false },
  exp: [
    { t: 'Milk', amt: 840, by: 'Cash', at: '7:10 AM', who: 'Murugan' },
    { t: 'Vegetables', amt: 1240, by: 'UPI', at: '9:05 AM', who: 'Ravi K' },
    { t: 'Gas cylinder', amt: 2300, by: 'Cash', at: '11:30 AM', who: 'Ravi K' },
  ],
  needs: [
    [
      'disc',
      'Approve a ₹250 discount',
      'Table T12 · asked by Divya N',
      [
        ['Approve', 'Discount approved'],
        ['Say no', 'Discount turned down'],
      ],
    ],
    [
      'stock',
      'Paneer is running low',
      '2.5 kg left. You usually order at 10 kg.',
      [['Order 10 kg', 'Paneer order sent to Sri Balaji Dairy']],
    ],
    [
      'print',
      'Juice counter printer is offline',
      'Its tickets are going to the kitchen printer.',
      [['See printers', 'go:set-printers']],
    ],
  ],
  set: {
    tokStart: '1',
    tokReset: true,
    tokScreen: true,
    guests: true,
    payFirst: true,
  },
};
const B = (id, label, sub, kind, since, cart, o = {}) => {
  F.bills[id] = Object.assign(
    {
      id,
      label,
      sub,
      kind,
      since,
      no: 'A-' + F.billNo++,
      disc: 0,
      cart,
      otype: kind === 'token' ? 'here' : 'dine',
    },
    o,
  );
};
B(
  'T4',
  'Table T4',
  '3 guests · Divya N',
  'table',
  12,
  [
    mkLine('MD', 2, 'Less oil'),
    mkLine('CB', 1),
    mkLine('VD', 2),
    mkLine('FC', 3),
  ],
  { disc: 25, cust: { n: 'Arjun K', visits: 6, pts: 120 } },
);
B(
  'T7',
  'Table T7',
  '4 guests · Imran K',
  'table',
  31,
  [mkLine('SM', 2), mkLine('C65', 1), mkLine('PBM', 1), mkLine('FC', 4)],
  { held: true },
);
B('K26', 'Token 26', 'Parcel', 'token', 4, [mkLine('VB', 1), mkLine('GR', 1)], {
  tok: 26,
  otype: 'parcel',
});
B('T9', 'Table T9', '2 guests · Karthik V', 'table', 22, [
  mkLine('CB', 1),
  mkLine('LJ', 2),
  mkLine('RK', 1),
]);
B('T1', 'Table T1', '2 guests · Divya N', 'table', 24, [
  mkLine('MD', 2),
  mkLine('FC', 2),
]);
B('T2', 'Table T2', '4 guests · Imran K', 'table', 6, [
  mkLine('CB', 1),
  mkLine('VB', 1),
  mkLine('LJ', 2),
]);
B('T5', 'Table T5', '6 guests · Karthik V', 'table', 48, [
  mkLine('SM', 3),
  mkLine('C65', 2),
  mkLine('PR', 2),
  mkLine('RK', 3),
]);
B('T11', 'Table T11', '3 guests · Divya N', 'table', 11, [
  mkLine('PBM', 1),
  mkLine('PR', 2),
  mkLine('FC', 1),
]);
B('T12', 'Table T12', '5 guests · Karthik V', 'table', 33, [
  mkLine('CB', 3),
  mkLine('C65', 1),
  mkLine('LJ', 3),
  mkLine('RK', 2),
]);
Object.values(F.bills).forEach((b) => b.cart.forEach((c) => (c.sent = c.qty)));
F.bills.K26.cart.forEach((c) => (c.sent = 0));

const FW = 820,
  FH = 500;
F.tables = [
  { id: 'T1', cap: 2, g: 2, st: 'eat', x: 30, y: 30, w: 100, h: 100, r: 1 },
  { id: 'T2', cap: 4, g: 4, st: 'ready', x: 170, y: 30, w: 140, h: 110 },
  { id: 'T3', cap: 4, g: 0, st: 'free', x: 350, y: 30, w: 140, h: 110 },
  { id: 'T4', cap: 4, g: 3, st: 'eat', x: 530, y: 30, w: 140, h: 110 },
  { id: 'T5', cap: 6, g: 6, st: 'bill', x: 30, y: 190, w: 210, h: 110 },
  { id: 'T6', cap: 4, g: 4, st: 'order', x: 280, y: 190, w: 140, h: 110 },
  { id: 'T7', cap: 4, g: 4, st: 'eat', x: 460, y: 190, w: 140, h: 110 },
  {
    id: 'T8',
    cap: 8,
    g: 0,
    st: 'free',
    x: 640,
    y: 175,
    w: 160,
    h: 140,
    note: 'Booked 8 PM',
  },
  { id: 'T9', cap: 2, g: 2, st: 'late', x: 30, y: 370, w: 100, h: 100, r: 1 },
  { id: 'T10', cap: 2, g: 0, st: 'free', x: 170, y: 370, w: 100, h: 100, r: 1 },
  { id: 'T11', cap: 4, g: 3, st: 'eat', x: 310, y: 365, w: 140, h: 110 },
  { id: 'T12', cap: 6, g: 5, st: 'bill', x: 490, y: 365, w: 210, h: 110 },
];
const TST = {
  free: ['Free', 'grey'],
  order: ['Ordering', 'info'],
  eat: ['Eating', 'grey'],
  ready: ['Food ready', 'ok'],
  bill: ['Wants bill', 'warn'],
  late: ['Late order', 'bad'],
};
const SINCE = { T6: 3 };
F.kds = [
  {
    id: 112,
    at: 'T9',
    kind: 'table',
    min: 22,
    lane: 'new',
    st: 'Main kitchen',
    items: [
      [1, 'Chicken Biryani', 'Less spicy'],
      [1, 'Rava Kesari'],
    ],
  },
  {
    id: 114,
    at: 'K26',
    kind: 'token',
    min: 4,
    lane: 'new',
    st: 'Main kitchen',
    items: [
      [1, 'Veg Biryani'],
      [1, 'Ghee Roast Dosa', 'Parcel'],
    ],
  },
  {
    id: 115,
    at: 'T4',
    kind: 'table',
    min: 3,
    lane: 'new',
    st: 'Main kitchen',
    items: [
      [2, 'Masala Dosa', 'Less oil'],
      [2, 'Medu Vada'],
    ],
  },
  {
    id: 116,
    at: 'T11',
    kind: 'table',
    min: 2,
    lane: 'new',
    st: 'Tandoor',
    items: [
      [1, 'Paneer Butter Masala'],
      [2, 'Parotta Set'],
    ],
  },
  {
    id: 108,
    at: 'T5',
    kind: 'table',
    min: 14,
    lane: 'cook',
    st: 'Tandoor',
    items: [
      [2, 'Chicken 65'],
      [2, 'Parotta Set'],
    ],
    done: [0],
  },
  {
    id: 110,
    at: 'K25',
    kind: 'token',
    min: 9,
    lane: 'cook',
    st: 'Main kitchen',
    items: [
      [2, 'Masala Dosa'],
      [2, 'Filter Coffee'],
    ],
  },
  {
    id: 111,
    at: 'T12',
    kind: 'table',
    min: 7,
    lane: 'cook',
    st: 'Main kitchen',
    items: [
      [3, 'Chicken Biryani'],
      [1, 'Chicken 65'],
    ],
  },
  {
    id: 113,
    at: 'T2',
    kind: 'table',
    min: 1,
    lane: 'cook',
    st: 'Juice counter',
    items: [[2, 'Fresh Lime Soda']],
  },
  {
    id: 106,
    at: 'T2',
    kind: 'table',
    min: 6,
    lane: 'ready',
    st: 'Main kitchen',
    items: [
      [1, 'Chicken Biryani'],
      [1, 'Veg Biryani'],
    ],
  },
  {
    id: 109,
    at: 'K24',
    kind: 'token',
    min: 2,
    lane: 'ready',
    st: 'Main kitchen',
    items: [
      [1, 'Ghee Roast Dosa'],
      [1, 'Filter Coffee'],
    ],
  },
];
F.staff = [
  {
    id: 'S101',
    n: 'Ravi Kumar',
    role: 'Cashier',
    shift: '9 AM to 6 PM',
    in: '8:55 AM',
  },
  {
    id: 'S102',
    n: 'Imran Khan',
    role: 'Captain',
    shift: '10 AM to 7 PM',
    in: '9:58 AM',
  },
  {
    id: 'S103',
    n: 'Karthik V',
    role: 'Captain',
    shift: '10 AM to 7 PM',
    in: '10:04 AM',
  },
  {
    id: 'S104',
    n: 'Murugan S',
    role: 'Head cook',
    shift: '7 AM to 4 PM',
    in: '6:52 AM',
  },
  {
    id: 'S105',
    n: 'Lakshmi P',
    role: 'Cook',
    shift: '12 PM to 9 PM',
    in: null,
  },
  {
    id: 'S106',
    n: 'Divya N',
    role: 'Captain',
    shift: '11 AM to 8 PM',
    in: '10:57 AM',
  },
  {
    id: 'S107',
    n: 'Suresh B',
    role: 'Cleaning',
    shift: '1 PM to 10 PM',
    in: null,
  },
  {
    id: 'S108',
    n: 'Anitha R',
    role: 'Juice counter',
    shift: '12 PM to 9 PM',
    in: null,
  },
  {
    id: 'S109',
    n: 'Prakash M',
    role: 'Delivery',
    shift: '11 AM to 8 PM',
    in: '11:06 AM',
  },
  {
    id: 'S110',
    n: 'Fathima S',
    role: 'Cook',
    shift: '2 PM to 11 PM',
    in: null,
  },
];

/* ---------- small parts ---------- */
const curBill = () => F.bills[F.cur];
const visBill = (b) => !(F.svc === 'counter' && b.kind === 'table');
const vBills = () => Object.values(F.bills).filter(visBill);
const syncCart = () => {
  const b = curBill();
  S.cart = b ? b.cart : [];
};
syncCart();
const ftot = (b) => {
  const sub = b.cart.reduce((a, c) => a + c.unit * c.qty, 0),
    disc = sub ? Math.min(b.disc || 0, sub) : 0,
    tx = sub - disc,
    gst = Math.round(tx * 5) / 100,
    total = Math.round(tx + gst) + (b.fee || 0);
  return {
    fee: b.fee || 0,
    sub,
    disc,
    gst,
    total,
    ro: total - tx - gst,
    n: b.cart.reduce((a, c) => a + c.qty, 0),
  };
};
const fsearch = (q) => {
  q = q.trim().toLowerCase();
  if (!q) return [];
  const r = MENU.filter(
    (m) =>
      m.code.toLowerCase().startsWith(q) || m.name.toLowerCase().includes(q),
  );
  return r.sort(
    (a, b) =>
      (b.code.toLowerCase() === q) - (a.code.toLowerCase() === q) ||
      b.code.toLowerCase().startsWith(q) - a.code.toLowerCase().startsWith(q),
  );
};
const qtyIn = (c) => {
  const b = curBill();
  return b
    ? b.cart.filter((x) => x.id === c).reduce((a, x) => a + x.qty, 0)
    : 0;
};
const sage = (inner, cls = '') =>
  `<section class="sage ${cls}">${inner}</section>`;
const VR = '<span class="vr" aria-hidden="true"></span>';
const fk = (v, l, s = '') =>
  `<div class="fk"><b>${v}</b><span>${l}</span>${s ? `<small>${s}</small>` : ''}</div>`;
const fc = (inner, cls = '', attr = '') =>
  `<section class="fcard ${cls}" ${attr}>${inner}</section>`;
const fh = (t, right = '', sub = '') =>
  `<div class="fch"><div style="flex:1;min-width:0"><h2>${t}</h2>${sub ? `<small class="muted">${sub}</small>` : ''}</div>${right}</div>`;
const ghost = (icon, label, a, v = '') =>
  `<button class="fghost" data-a="${a}" data-v="${esc(v)}">${ic(icon)}${label}</button>`;
const blk = (label, a, v = '', icon = '', o = {}) =>
  `<button class="btn pri ${o.sm ? 'sm' : ''} ${o.cls || ''}" data-a="${a}" data-v="${esc(v)}" ${o.dis ? 'disabled' : ''}>${icon ? ic(icon) : ''}${label}</button>`;
const npad = (
  a,
  keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'del'],
) =>
  `<div class="npad">${keys.map((k) => `<button data-a="${a}" data-v="${k}" aria-label="${k === 'del' ? 'Delete' : k === 'clr' ? 'Clear' : k}">${k === 'del' ? ic('bksp') : k === 'clr' ? 'Clear' : k}</button>`).join('')}</div>`;
const step = (a, id, n, label) =>
  `<div class="qty"><button data-a="${a}" data-v="${id}|-1" aria-label="One less ${esc(label)}">−</button><span>${n}</span><button data-a="${a}" data-v="${id}|1" aria-label="One more ${esc(label)}">+</button></div>`;
const visTk = (t) =>
  (F.kst === 'All' || t.st === F.kst) &&
  !(F.svc === 'counter' && t.kind === 'table');
const tkLabel = (t) =>
  t.kind === 'token'
    ? `Token ${t.at.slice(1)}`
    : t.kind === 'delivery'
      ? `Delivery ${t.at.slice(1)}`
      : `Table ${t.at}`;
const tableOf = (id) => F.tables.find((t) => t.id === id);
const fsc = (inner) =>
  `<div class="scrim fsc" data-a="fscrim"><div class="fsheetc" role="dialog">${inner}</div></div>`;
const inCount = () => F.staff.filter((x) => x.in).length;
const svcOpts = () =>
  F.svc === 'table'
    ? 'Table service'
    : F.svc === 'counter'
      ? 'Counter and token'
      : 'Tables and counter';

function newBill(o = {}) {
  let id, b;
  if (o.table) {
    const t = tableOf(o.table);
    id = o.table;
    b = {
      label: 'Table ' + id,
      sub: `${t.g || F.seatN} guests · Ravi K`,
      kind: 'table',
      otype: 'dine',
    };
  } else if (o.delivery) {
    F.dno = (F.dno || 3) + 1;
    id = 'D' + F.dno;
    b = {
      label: 'Delivery ' + F.dno,
      sub: 'Arjun K · phone order',
      kind: 'delivery',
      otype: 'delivery',
      disc: 0,
    };
  } else {
    id = 'K' + F.token;
    b = {
      label: 'Token ' + F.token,
      sub: o.parcel ? 'Parcel' : 'Eat here',
      kind: 'token',
      tok: F.token,
      otype: o.parcel ? 'parcel' : 'here',
    };
    F.token++;
  }
  F.bills[id] = Object.assign(
    { id, since: 0, no: 'A-' + F.billNo++, disc: 0, cart: [] },
    b,
  );
  if (o.delivery && o.fee) F.bills[id].fee = 30;
  F.cur = id;
  syncCart();
  return id;
}
function sendKot(b, quiet) {
  const items = b.cart
    .filter((c) => c.qty > (c.sent || 0))
    .map((c) => {
      const n = c.qty - (c.sent || 0);
      c.sent = c.qty;
      return [n, c.name, c.meta || undefined];
    })
    .map((x) => x.filter((y) => y !== undefined));
  if (!items.length) {
    if (!quiet) toast('Everything on this bill is already in the kitchen');
    return 0;
  }
  const st = MI(b.cart[0].id).st;
  F.kds.unshift({
    id: F.kot,
    at: b.id,
    kind: b.kind,
    min: 0,
    lane: 'new',
    st,
    items,
  });
  if (!quiet) toast(`KOT ${F.kot} sent to the kitchen`);
  F.kot++;
  return 1;
}

/* ---------- side menu, header, bottom bar ---------- */
function sidebar() {
  const cur = S.scr,
    s = byId(cur),
    cm = s && !s.fin ? s.mod : cur.endsWith('-phone') ? cur.slice(0, -6) : '';
  const nk = F.kds.filter((t) => t.lane === 'new' && visTk(t)).length;
  const it = (id, icon, label, badge, k) =>
    `<button class="nav ${cur === id ? 'on' : ''}" ${cur === id ? 'aria-current="page"' : ''} data-a="go" data-v="${id}">${ic(icon)}<span>${label}</span>${badge ? `<span class="nbadge ${k ? 'k' : ''}">${badge}</span>` : ''}</button>`;
  const ML = {
    bill: 'Bills and dialogs',
    kitchen: 'Kitchen extras',
    menu: 'Menu',
    inv: 'Stock',
    staff: 'Staff',
    rep: 'Expenses and reports',
    set: 'Settings',
    common: 'Common screens',
  };
  const icn = { inv: 'stock', common: 'day' };
  const sh = F.staff.filter((x) => x.in);
  return `<aside class="side fside ${S.drawer ? 'open' : ''}" aria-label="Main menu">
  <div class="brand"><div class="logo">R</div><div style="min-width:0;flex:1"><b>[Restaurant name]</b><small>[Branch name] · Counter 1</small></div>${S.drawer ? `<button class="iconbtn" data-a="drawer" aria-label="Close menu">${ic('close')}</button>` : ''}</div>
  <div class="navgrp">Every day</div>
  ${it('f-bill', 'bill', 'Billing', vBills().length)}${it('f-pay', 'cash', 'Take payment')}${F.svc !== 'counter' ? it('f-tables', 'grid', 'Tables', F.tables.filter((t) => t.st !== 'free').length) : ''}${it('f-kitchen', 'kitchen', 'Kitchen', nk, 1)}${F.svc !== 'table' ? it('f-tokens', 'tv', 'Token screen') : ''}${it('f-checkin', 'user', 'Staff check-in')}
  <div class="navgrp">Phone app</div>
  ${F.svc !== 'counter' ? it('f-captain', 'cart', 'Captain order') : ''}${it('f-owner', 'rep', 'Owner, today')}${it('f-soldout', 'menu', 'Sold out items', Object.keys(S.g).filter((k) => k.startsWith('off_') && S.g[k]).length)}${it('f-expense', 'receipt', 'Add expense')}
  <div class="navgrp">Setup</div>
  ${it('f-service', 'set', 'Service style')}${it('f-layout', 'edit', 'Floor plan editor')}
  <div class="navgrp">All modules</div>
  ${MODS.map(([k]) => `<button class="nav sm ${cm === k ? 'on' : ''}" data-a="gomod" data-v="${k}">${ic(icn[k] || k)}<span>${ML[k]}</span></button>`).join('')}
  <button class="nav sm ${cur === 'all' ? 'on' : ''}" data-a="go" data-v="all">${ic('grid')}<span>Every screen</span></button>
  <div class="navgrp row" style="gap:6px"><span style="flex:1">On shift now</span><button class="linkbtn" style="font-size:11px;text-transform:none;letter-spacing:0" data-a="go" data-v="f-checkin">Check in</button></div>
  ${sh
    .slice(0, 4)
    .map(
      (x) =>
        `<div class="shiftrow">${av(x.n, { size: 28 })}<span style="min-width:0"><b>${x.n}</b><small>${x.role} · in ${x.in}</small></span></div>`,
    )
    .join(
      '',
    )}${sh.length > 4 ? `<div class="shiftrow muted" style="font-size:12px">+ ${sh.length - 4} more in · ${F.staff.length - sh.length} not in yet</div>` : ''}
  <div class="foot"><div class="avatar">RK</div><div style="flex:1;min-width:0"><b style="display:block;font-size:13px">Ravi Kumar</b><small class="muted">Cashier · Shift 2</small></div><button class="iconbtn" data-a="go" data-v="common-signin" aria-label="Sign out">${ic('lock')}</button></div>
  </aside>`;
}
function topbar(title, sub, head) {
  head = head || {};
  const unread = NOTES.filter((n) => !S.read[n[0]]).length;
  return `<header class="top ftop">
  <button class="iconbtn burger" data-a="drawer" aria-label="Open menu">${ic('burger')}</button>
  <div class="ttl"><h1>${title}</h1>${sub ? `<small class="tsub">${sub}</small>` : ''}</div>
  ${head.search || `<button class="search" data-a="cmd" aria-label="Search">${ic('search')}<span style="flex:1;text-align:left">Search dishes, bills, staff</span><kbd class="kbd">Ctrl K</kbd></button>`}
  <div class="grow"></div><div class="row hide-s" style="gap:4px">${head.extra || ''}</div>${head.primary ? `<span class="hide-s">${head.primary}</span>` : ''}
  <button class="iconbtn" data-a="quick" aria-label="Theme colour">${ic('palette')}</button>
  <button class="iconbtn" data-a="dark" aria-label="${isDark() ? 'Switch to light' : 'Switch to dark'}">${ic(isDark() ? 'sun' : 'moon')}</button>
  <button class="iconbtn" data-a="notif" aria-label="Notifications">${ic('bell')}${unread ? '<span class="dot"></span>' : ''}</button>
  </header>`;
}
function bottomnav() {
  const items = [
    ['bill', 'Billing', 'f-bill'],
    F.svc !== 'counter'
      ? ['grid', 'Tables', 'f-tables']
      : ['tv', 'Tokens', 'f-tokens'],
    ['kitchen', 'Kitchen', 'f-kitchen'],
    ['rep', 'Today', 'f-owner'],
  ];
  return `<nav class="bottomnav" aria-label="Main">${items.map(([k, l, id]) => `<button class="${S.scr === id ? 'on' : ''}" data-a="go" data-v="${id}">${ic(k)}${l}</button>`).join('')}<button data-a="drawer">${ic('burger')}More</button></nav>`;
}
function shell() {
  let body,
    title,
    sub,
    head = null;
  const s = byId(S.scr);
  if (S.scr === 'all') {
    title = 'Every screen';
    sub = 'Pick any screen to open it';
    body = allScreens();
  } else if (S.scr.endsWith('-phone') && !s) {
    const m = S.scr.slice(0, -6);
    title = MODS.find((x) => x[0] === m)[1];
    sub = 'Phone screens';
    body =
      (m === 'set' ? '' : `<div class="tabwrap">${modTabs(m)}</div>`) +
      (m === 'set' ? setFrame(phoneView(m)) : phoneView(m));
  } else {
    title = s.title || MODS.find((x) => x[0] === s.mod)[1];
    sub = s.sub || s.name;
    head = s.head ? s.head() : null;
    body =
      (s.noTabs ? '' : `<div class="tabwrap">${modTabs(s.mod)}</div>`) +
      s.render();
  }
  const ph = S.scr.endsWith('-phone') || (s && s.stage);
  return `<div class="app ${ph ? 'on-ph' : ''}">${sidebar()}${S.drawer ? '<div class="scrim" style="z-index:66" data-a="drawer"></div>' : ''}
  <div class="main ${S.scr === 'bill-counter' || (s && s.mcart && NARROW()) ? 'with-mcart' : ''} ${ph ? 'on-ph' : ''}">${topbar(title, sub, head)}${body}</div></div>${bottomnav()}`;
}
const finalCard = () =>
  card(
    'Every day, the new designs',
    `<div class="scrgrid">${SCREENS.filter((x) => x.fin)
      .map(
        (x) =>
          `<button class="scrbtn" data-a="go" data-v="${x.id}">${ic(x.icon || 'grid')}<span><b>${x.title}</b><small class="muted">${x.stage ? 'Phone' : x.full ? 'Full screen' : 'Computer and phone'}</small></span></button>`,
      )
      .join('')}</div>`,
    '',
    {
      sub: 'The nine screens you picked, plus the floor plan editor, service style and token screen.',
    },
  );
const fin = (o) =>
  scr(
    Object.assign({ fin: true, hidden: true, noTabs: true, kind: 'desk' }, o),
  );
const stage = (scrHtml, info) =>
  `<div class="content fstage"><div class="finfo">${fc(`<span class="chip info">${ic('phone')} Phone app</span><h2 style="font-size:20px;margin:6px 0 0">${info.t}</h2><p class="t2" style="margin:0">${info.who}</p><ul class="fpts">${info.pts.map((p) => `<li>${ic('check')}<span>${p}</span></li>`).join('')}</ul>${info.links ? `<div class="row wrap" style="gap:8px">${info.links.map(([l, id]) => `<button class="btn sm" data-a="go" data-v="${id}">${l}</button>`).join('')}</div>` : ''}`, 'pad col')}</div><div class="device">${scrHtml}</div></div>`;
const fnav = (cur) =>
  `<nav class="pnav" aria-label="Phone app">${[
    ['f-captain', 'Order', 'cart'],
    ['f-owner', 'Today', 'rep'],
    ['f-soldout', 'Sold out', 'menu'],
    ['f-expense', 'Expense', 'receipt'],
  ]
    .filter((x) => !(x[0] === 'f-captain' && F.svc === 'counter'))
    .map(
      ([id, l, i]) =>
        `<button class="${cur === id ? 'on' : ''}" data-a="go" data-v="${id}">${ic(i)}${l}</button>`,
    )
    .join('')}</nav>`;

/* ---------- 1. Billing ---------- */
const searchBox = (key, ph, drop) => {
  const r = fsearch(F.q).slice(0, 6);
  return `<label class="search fsearch ${drop ? 'hasdrop' : ''}">${ic('search')}<input data-in="fq" data-key="${key}" value="${esc(F.q)}" placeholder="${ph}" aria-label="${ph}" autocomplete="off"><kbd class="kbd">/</kbd>
  ${F.q.trim() ? `<div class="fdrop" role="listbox">${r.length ? r.map((m, i) => `<button class="fres ${i ? '' : 'first'}" data-a="fadd" data-v="${m.code}" ${offOf(m.code) ? 'disabled' : ''}><span class="code">${m.code}</span>${vm(m.veg)}<span style="flex:1;min-width:0">${m.name}${offOf(m.code) ? ' · <small class="muted">sold out</small>' : ''}</span><b>${money(m.price)}</b>${i ? '' : '<kbd class="kbd">Enter</kbd>'}</button>`).join('') : `<div class="empty" style="padding:16px">No dish matches “${esc(F.q)}”. Try a code like MD.</div>`}</div>` : ''}</label>`;
};
const qkTile = (c, i) => {
  const m = MI(c),
    n = qtyIn(c),
    off = offOf(c);
  return `<button class="qk ${n ? 'in' : ''}" data-a="fadd" data-v="${c}" ${off ? 'disabled' : ''} aria-label="Add ${esc(m.name)}, ${money(m.price)}"><span class="qimg">${pic(c)}<kbd class="qn">${(i + 1) % 10}</kbd>${n ? `<span class="qq">× ${n}</span>` : ''}${off ? '<span class="qoff">Sold out</span>' : ''}</span><span class="qi"><span class="nm">${vm(m.veg)}<b>${m.name}</b></span><span class="row" style="justify-content:space-between;gap:6px"><b>${money(m.price)}</b><small class="code">${c}</small></span></span></button>`;
};
const catPills = (a, cur) =>
  `<div class="cats" role="tablist">${CATS.filter((c) => c[0] !== 'combos')
    .map(
      ([k, l]) =>
        `<button class="pill ${cur === k ? 'on' : ''}" data-a="${a}" data-v="${k}">${l}</button>`,
    )
    .join('')}</div>`;
const inCat = (m, cat) =>
  cat === 'all' || (cat === 'fav' ? m.fav : m.cat === cat);
function billCard() {
  const b = curBill();
  if (!b)
    return `<aside class="fcard fbill"><div class="empty"><b>No bill open</b><div style="margin:6px 0 14px">Start a new bill, or open one from the list.</div>${blk('New bill', 'fnew', '', 'plus')}</div></aside>`;
  const T = ftot(b),
    unsent = b.cart.some((c) => c.qty > (c.sent || 0));
  const types =
    b.kind === 'table'
      ? [
          ['dine', 'Dine-in'],
          ['take', 'Takeaway'],
          ['parcel', 'Parcel'],
        ]
      : b.kind === 'delivery'
        ? [
            ['delivery', 'Delivery'],
            ['pickup', 'Customer picks up'],
          ]
        : [
            ['here', 'Eat here'],
            ['parcel', 'Parcel'],
          ];
  return `<aside class="fcard fbill" aria-label="Current bill">
  <div class="fbh"><div style="flex:1;min-width:0"><b style="font-size:17px">${b.label}</b><small class="muted" style="display:block">Bill ${b.no} · ${b.sub}</small></div>${b.held ? chip('Held', 'warn') : ''}${NARROW() ? `<button class="iconbtn" data-a="fsheet" aria-label="Close bill">${ic('close')}</button>` : ''}</div>
  <div style="padding:12px 18px 0">${seg('fotype', b.otype, types)}</div>
  ${b.cust ? `<div class="fcust on">${av(b.cust.n, { size: 30 })}<span style="flex:1;min-width:0"><b>${b.cust.n} · ${b.cust.visits}th visit</b><small class="muted">${b.cust.pts} points · usually Masala Dosa</small></span><button class="linkbtn" data-a="fcust" data-v="x">Remove</button></div>` : `<button class="fcust" data-a="fcust">${ic('user')}<span>Add customer phone for points and a WhatsApp bill</span></button>`}
  <div class="flines">${b.cart.length ? b.cart.map((c) => `<div class="fline">${vm(c.veg)}<div class="nm"><b>${c.name}</b><small class="muted"><span class="code">${c.id}</span> ${money(c.unit)}${c.meta ? ' · ' + esc(c.meta) : ''}${c.qty > (c.sent || 0) ? ' · <span style="color:var(--warn)">not sent</span>' : ''}</small></div>${step('fqty', c.id, c.qty, c.name)}<b class="amt">${money(c.unit * c.qty)}</b></div>`).join('') : '<div class="empty">Tap a quick key, press its number, or search a dish by name or code.</div>'}
  <div class="row wrap" style="gap:6px;padding:12px 0 4px">${[
    ['edit', 'Note', 'fnote'],
    ['cash', b.disc ? 'Discount ' + money(b.disc) : 'Discount', 'fdisc'],
    ['copy', 'Split', 'fsplit'],
    ['clock', b.held ? 'Unhold' : 'Hold', 'fhold'],
  ]
    .map(
      ([i, l, a]) => `<button class="meta" data-a="${a}">${ic(i)}${l}</button>`,
    )
    .join('')}</div></div>
  <div class="ftot"><div class="r small"><span>Subtotal ${money(T.sub)}${T.disc ? ` · discount − ${money(T.disc)}` : ''}</span><span>GST 5% ${money2(T.gst)}${T.fee ? ` · delivery ${money(T.fee)}` : ''}</span></div>
  <div class="r g"><span>Total <small class="muted" style="font-size:13px;font-weight:500">· ${T.n} items</small></span><span>${money(T.total)}</span></div>
  <div class="row" style="gap:8px"><button class="btn pri lg" style="flex:1" data-a="fpaywith" data-v="upi" ${T.n ? '' : 'disabled'}>UPI ${money(T.total)}<kbd class="kbd kinv">F2</kbd></button><button class="btn lg" style="flex:1" data-a="fpaywith" data-v="cash" ${T.n ? '' : 'disabled'}>Cash<kbd class="kbd">F3</kbd></button></div>
  <div class="row" style="gap:8px"><button class="btn sm" style="flex:1" data-a="fpaywith" data-v="card" ${T.n ? '' : 'disabled'}>Card</button><button class="btn sm ${unsent ? 'soft' : ''}" style="flex:1.4" data-a="fkot" ${T.n ? '' : 'disabled'}>${ic('send')}Send to kitchen</button><button class="btn sm" style="flex:1" data-a="fprint" ${T.n ? '' : 'disabled'}>${ic('print')}Bill</button></div></div></aside>`;
}
const openBills = () =>
  vBills()
    .map((b) => {
      const T = ftot(b);
      return `<button class="obill ${F.cur === b.id ? 'on' : ''}" data-a="fopen" data-v="${b.id}"><b>${b.kind === 'token' ? 'Token ' + b.tok : b.kind === 'delivery' ? 'Delivery ' + b.id.slice(1) : b.id}</b><small>${money(T.total)} · ${b.held ? 'held' : b.since + ' min'}</small></button>`;
    })
    .join('');
fin({
  id: 'f-bill',
  mod: 'bill',
  title: 'Billing',
  icon: 'bill',
  name: 'Billing',
  mcart: true,
  sub: TODAY + ' · Lunch',
  head() {
    return {
      search: NARROW() ? '' : searchBox('fq', 'Search dish name or code', 1),
      extra:
        ghost(
          'clock',
          `Held ${Object.values(F.bills).filter((b) => b.held).length}`,
          'fheldlist',
        ) + ghost('receipt', "Today's bills", 'go', 'bill-today'),
      primary: blk('New bill', 'fnew', '', 'plus'),
    };
  },
  render() {
    const b = curBill(),
      T = b ? ftot(b) : null;
    const list = MENU.filter((m) => !m.combo && inCat(m, F.cat));
    if (NARROW())
      return `<div class="content fnb">
      <div class="oscroll"><button class="obill new" data-a="fnew">${ic('plus')}<b>New bill</b></button>${openBills()}</div>
      ${searchBox('fqn', 'Search dish name or code', 0)}
      ${catPills('fcat', F.cat)}
      <div class="qgrid2">${list
        .map((m) =>
          qkTile(m.code, QK.indexOf(m.code) < 0 ? 99 : QK.indexOf(m.code)),
        )
        .join('')
        .replace(/<kbd class="qn">\d<\/kbd>/g, '')}</div></div>
      ${b ? `<button class="mcart" data-a="fsheet"><span>${ic('cart')}${b.label} · ${T.n} items</span><span>View bill · ${money(T.total)}</span></button>` : ''}
      ${F.sheet ? `<div class="fsheet">${billCard()}</div>` : ''}${nbDialog()}`;
    return `<div class="content fsplitw"><div class="fsplit"><div class="col fmainc">
      ${sage(`<div class="col" style="gap:8px;flex:1;min-width:0"><div class="row"><b style="flex:1">Open bills</b><small class="t2">${vBills().length} open · tap one to switch</small></div><div class="oscroll"><button class="obill new" data-a="fnew">${ic('plus')}<b>New bill</b><small>F1</small></button>${openBills()}</div></div>`)}
      <div class="row wrap"><b style="font-size:15px">Quick keys</b><small class="muted">Press the number on the keyboard, or tap</small><div class="grow"></div><button class="linkbtn" style="font-size:12px" data-a="go" data-v="f-service">Service: ${svcOpts()}</button></div>
      <div class="qgrid">${QK.map(qkTile).join('')}</div>
      <div class="col" style="gap:10px"><div class="row"><b style="font-size:15px">All dishes</b><small class="muted">Tap a row to add it</small></div>${catPills('fcat', F.cat)}</div>
      ${fc(`<div class="dlist">${list.map((m) => `<button class="drow" data-a="fadd" data-v="${m.code}" ${offOf(m.code) ? 'disabled' : ''}><span class="code">${m.code}</span>${vm(m.veg)}<span class="dn">${m.name}${offOf(m.code) ? ' <small class="chip grey" style="height:20px">Sold out</small>' : ''}</span><b>${money(m.price)}</b>${qtyIn(m.code) ? `<span class="chip info" style="height:22px">× ${qtyIn(m.code)}</span>` : `<span class="plus">${ic('plus')}</span>`}</button>`).join('')}</div>`)}
    </div>${billCard()}</div></div>${nbDialog()}`;
  },
});

/* ---------- 2. Payment ---------- */
const qrSvg = () => {
  let s = '',
    seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let y = 0; y < 25; y++)
    for (let x = 0; x < 25; x++) {
      const f = (x < 7 && y < 7) || (x > 17 && y < 7) || (x < 7 && y > 17);
      if (f) {
        const e = Math.max(
          Math.abs(x > 17 ? x - 21 : x - 3),
          Math.abs(y > 17 ? y - 21 : y - 3),
        );
        if (e === 3 || e <= 1)
          s += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
      } else if (rnd() > 0.55)
        s += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
  return `<svg viewBox="-1 -1 27 27" class="qr" role="img" aria-label="UPI QR code"><rect x="-1" y="-1" width="27" height="27" fill="#fff"/><g fill="#141414">${s}</g></svg>`;
};
fin({
  id: 'f-pay',
  mod: 'bill',
  title: 'Take payment',
  icon: 'cash',
  name: 'Take payment',
  head() {
    return { extra: ghost('print', 'Print bill', 'fprint') };
  },
  render() {
    const b = curBill();
    if (!b || !b.cart.length)
      return `<div class="content">${fc(`<div class="empty"><b>No bill to pay</b><div style="margin:6px 0 14px">Open a bill with items first.</div>${blk('Go to billing', 'go', 'f-bill', 'bill')}</div>`)}</div>`;
    const T = ftot(b),
      m = F.pay.method,
      got = +F.pay.got || 0,
      sc = +F.pay.splitCash || 0;
    const ok =
      m === 'cash'
        ? got >= T.total
        : m === 'split'
          ? sc > 0 && sc < T.total
          : true;
    const quick = [
      ...new Set(
        [
          T.total,
          Math.ceil(T.total / 100) * 100,
          Math.ceil(T.total / 500) * 500,
          2000,
        ].filter((x) => x >= T.total),
      ),
    ].slice(0, 4);
    const band = sage(
      `${fk(money(T.total), 'To pay · ' + b.label, `Bill ${b.no} · ${T.n} items`)}${VR}${m === 'cash' ? fk(got ? money(got) : '₹0', 'Cash received') + VR + fk(got >= T.total ? money(got - T.total) : got ? '− ' + money(T.total - got) : '₹0', got >= T.total ? 'Give back' : got ? 'Still short' : 'Give back', got && got < T.total ? 'Ask for more cash' : '') : m === 'split' ? fk(money(sc), 'In cash') + VR + fk(money(Math.max(0, T.total - sc)), 'By UPI') : fk({ upi: 'UPI', card: 'Card' }[m], 'Paying by', m === 'upi' ? 'Waiting for the customer to scan' : 'Amount sent to the card machine')}`,
    );
    const meth = `<div class="ptiles">${[
      ['upi', 'UPI', 'Scan the QR', 'phone'],
      ['cash', 'Cash', 'Type what you got', 'cash'],
      ['card', 'Card', 'Card machine', 'receipt'],
      ['split', 'Split', 'Cash and UPI', 'copy'],
    ]
      .map(
        ([k, l, s, i]) =>
          `<button class="ptile ${m === k ? 'on' : ''}" data-a="fmethod" data-v="${k}">${ic(i)}<b>${l}</b><small>${s}</small></button>`,
      )
      .join('')}</div>`;
    const panel =
      m === 'cash'
        ? fc(
            `${fh('Cash received', '', 'Type on the keypad, or tap a note')}<div class="amtbox">${got ? money(got) : '<span class="muted">₹0</span>'}</div><div class="row wrap" style="gap:8px">${quick.map((q, i) => `<button class="pill ${got === q ? 'on' : ''}" data-a="fgot" data-v="${q}">${i ? money(q) : 'Exact ' + money(q)}</button>`).join('')}<button class="pill" data-a="fgot" data-v="">Clear</button></div>`,
            'pad col',
          )
        : m === 'upi'
          ? fc(
              `<div class="row" style="gap:20px;align-items:center;flex-wrap:wrap">${qrSvg()}<div class="col" style="gap:8px;flex:1;min-width:200px"><b style="font-size:18px">${money(T.total)} to [Restaurant name]</b><span class="t2">Ask the customer to scan with any UPI app. The QR also shows on the customer screen.</span><span class="chip warn" style="align-self:flex-start">${ic('clock')} Waiting for payment</span></div></div>`,
              'pad',
            )
          : m === 'card'
            ? fc(
                `${fh('Card machine', chip('Connected', 'ok'))}<p class="t2" style="margin:0">${money(T.total)} is on the card machine. Ask the customer to tap, insert or swipe.</p>`,
                'pad col',
              )
            : fc(
                `${fh('Split the bill', '', 'Type the cash part on the keypad. The rest goes to UPI.')}<div class="row wrap" style="gap:8px">${[
                  ['Half', Math.round(T.total / 2)],
                  ['₹500', 500],
                  ['₹200', 200],
                ]
                  .filter((x) => x[1] < T.total)
                  .map(
                    ([l, v]) =>
                      `<button class="pill ${sc === v ? 'on' : ''}" data-a="fsplitc" data-v="${v}">${l} in cash</button>`,
                  )
                  .join(
                    '',
                  )}</div>${kv('Cash', money(sc))}${kv('UPI', money(Math.max(0, T.total - sc)))}`,
                'pad col',
              );
    const summary = fc(
      `${fh(`Bill ${b.no} · ${b.label}`, `<button class="linkbtn" data-a="go" data-v="f-bill">Change items</button>`)}<div class="psum">${b.cart.map((c) => `<div class="row">${vm(c.veg)}<span style="flex:1">${c.qty} × ${c.name}</span><b>${money(c.unit * c.qty)}</b></div>`).join('')}</div>${kv('Subtotal', money(T.sub))}${T.disc ? kv('Discount', '− ' + money(T.disc)) : ''}${kv('GST 5%', money2(T.gst))}${kv('Total', money(T.total), { strong: 1, big: 1 })}`,
      'pad col',
    );
    const label =
      m === 'upi'
        ? 'Payment received'
        : m === 'card'
          ? 'Card paid'
          : `Paid ${money(T.total)}`;
    const after = fc(
      `${fh('After paying')}${[
        ['print', 'Print the bill'],
        [
          'wa',
          b.cust
            ? 'Send bill on WhatsApp to ' + b.cust.n
            : 'Send bill on WhatsApp',
        ],
        ['next', 'Start the next bill'],
      ]
        .map(
          ([k, l]) =>
            `<div class="row" style="padding:8px 0;border-top:1px solid var(--border)"><span style="flex:1">${l}</span>${sw(F.pay[k], 'fpopt', k, l)}</div>`,
        )
        .join(
          '',
        )}${b.kind !== 'table' && b.cart.some((c) => c.qty > (c.sent || 0)) ? `<small class="t2">${b.label} goes to the kitchen once paid.</small>` : ''}<button class="btn pri lg" data-a="fpaid" ${ok ? '' : 'disabled'}>${ic('check')}${label} <kbd class="kbd kinv">Enter</kbd></button>${!ok && m === 'cash' ? `<small class="muted" style="text-align:center">Type the cash you got first</small>` : ''}`,
      'pad col',
    );
    const pad = m === 'cash' || m === 'split' ? fc(npad('fnum'), 'pad') : '';
    const stp = `<div class="steps3"><button data-a="go" data-v="f-bill" class="done">${ic('check')}Bill</button><i></i><span class="on"><b>2</b>Payment</span><i></i><span><b>3</b>Done</span></div>`;
    if (NARROW())
      return `<div class="content">${stp}${band}${meth}${panel}${pad}${after}${summary}</div>`;
    return `<div class="content">${stp}<div class="fsplit"><div class="col fmainc">${band}${meth}${panel}${summary}</div><div class="col fright">${pad}${after}</div></div></div>`;
  },
});

/* ---------- 3. Tables and floor plan ---------- */
const chairs = (t) => {
  const n = t.cap;
  let o = '';
  if (t.r) {
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n - Math.PI / 2;
      o += `<i class="ch" style="left:calc(${50 + Math.cos(a) * 62}% - 6px);top:calc(${50 + Math.sin(a) * 62}% - 6px)"></i>`;
    }
  } else {
    const top = Math.ceil(n / 2),
      bot = n - top;
    for (let i = 0; i < top; i++)
      o += `<i class="ch" style="left:calc(${((i + 1) / (top + 1)) * 100}% - 7px);top:-11px"></i>`;
    for (let i = 0; i < bot; i++)
      o += `<i class="ch" style="left:calc(${((i + 1) / (bot + 1)) * 100}% - 7px);bottom:-11px"></i>`;
  }
  return o;
};
const tAmt = (t) => (F.bills[t.id] ? money(ftot(F.bills[t.id]).total) : '');
const tMin = (t) => (F.bills[t.id] ? F.bills[t.id].since : SINCE[t.id] || 0);
const tableEl = (t, edit) => {
  const sel = edit ? F.lsel === t.id : F.selT === t.id;
  return `<button class="ftab st-${edit ? 'edit' : t.st} ${t.r ? 'round' : ''} ${sel ? 'sel' : ''} ${!edit && !tMatch(t) ? 'dim' : ''}" style="left:${(t.x / FW) * 100}%;top:${(t.y / FH) * 100}%;width:${(t.w / FW) * 100}%;height:${(t.h / FH) * 100}%" data-a="${edit ? 'lsel' : 'tsel'}" data-v="${t.id}" ${edit ? `data-drag="${t.id}"` : ''} aria-label="Table ${t.id}, ${t.cap} seats${edit ? '' : ', ' + TST[t.st][0]}">${chairs(t)}<b>${t.id}</b><small>${edit ? t.cap + ' seats' : t.st === 'free' ? t.cap + ' seats' : t.g + ' of ' + t.cap}</small>${!edit && t.st !== 'free' ? `<small class="tx">${tAmt(t) || TST[t.st][0]}${tMin(t) ? ' · ' + tMin(t) + 'm' : ''}</small>` : !edit && t.note ? `<small class="tx">${t.note}</small>` : ''}</button>`;
};
const floor = (list, edit) =>
  `<div class="floor ${edit ? 'edit' : ''}" data-floor style="aspect-ratio:${FW}/${FH}"><span class="flabel">Entrance</span><span class="flabel r">Kitchen</span>${list.map((t) => tableEl(t, edit)).join('')}</div>`;
function tPanel(t) {
  const b = F.bills[t.id],
    T = b ? ftot(b) : null,
    [sl, tone] = TST[t.st];
  return `<div class="row"><b style="font-size:20px;flex:1">Table ${t.id}</b>${chip(sl, tone)}</div>
  <div class="seats">${Array.from({ length: t.cap }, (_, i) => `<i class="${i < t.g ? 'f' : ''}"></i>`).join('')}<span class="t2">${t.st === 'free' ? `${t.cap} seats, all free` : `${t.g} of ${t.cap} seats used`}</span></div>
  ${
    t.st === 'free'
      ? `${t.note ? `<div class="warnbox" style="padding:10px 12px">${ic('clock')}<b>${t.note}</b></div>` : ''}<div class="row"><span style="flex:1" class="t2">Guests</span>${step('fseat', t.id, F.seatN, 'guest')}</div>${blk('Seat guests and start bill', 'tstart', t.id, 'plus')}${F.svc !== 'counter' ? `<button class="btn" data-a="fcapfor" data-v="${t.id}">${ic('phone')}Take order on phone</button>` : ''}`
      : `${
          b
            ? `<div class="psum">${b.cart
                .slice(0, 5)
                .map(
                  (c) =>
                    `<div class="row"><span style="flex:1">${c.qty} × ${c.name}</span><b>${money(c.unit * c.qty)}</b></div>`,
                )
                .join(
                  '',
                )}${b.cart.length > 5 ? `<small class="muted">+ ${b.cart.length - 5} more</small>` : ''}</div>${kv('Bill ' + b.no, money(T.total), { strong: 1 })}<small class="muted">${b.sub} · seated ${b.since} minutes ago</small>`
            : `<p class="t2" style="margin:0">The captain is taking the order on the phone.</p>`
        }
  <div class="col" style="gap:8px">${b ? blk(t.st === 'bill' ? 'Take payment' : 'Open bill', t.st === 'bill' ? 'tpay' : 'topen', t.id, t.st === 'bill' ? 'cash' : 'bill') : blk('Open captain order', 'fcapfor', t.id, 'phone')}<div class="row" style="gap:8px">${b && t.st !== 'bill' ? `<button class="btn sm" style="flex:1" data-a="tprint" data-v="${t.id}">${ic('print')}Print bill</button>` : ''}<button class="btn sm" style="flex:1" data-a="toast" data-v="Pick the table to move ${t.id} to">${ic('move')}Move</button>${t.st === 'ready' || t.st === 'late' ? `<button class="btn sm" style="flex:1" data-a="tserved" data-v="${t.id}">${ic('check')}Served</button>` : ''}</div></div>`
  }`;
}
const tMatch = (t) => {
  const q = (F.tq || '').trim().toLowerCase();
  if (!q) return true;
  const b = F.bills[t.id];
  return (
    t.id.toLowerCase() === q ||
    t.id.toLowerCase().startsWith(q) ||
    (q.length > 1 &&
      ((b &&
        (b.sub + ' ' + (b.cust ? b.cust.n : '')).toLowerCase().includes(q)) ||
        TST[t.st][0].toLowerCase().includes(q) ||
        (t.note || '').toLowerCase().includes(q)))
  );
};
const tSearch = (key) =>
  `<label class="search fsearch tsearch">${ic('search')}<input data-in="tq" data-key="${key}" value="${esc(F.tq || '')}" placeholder="Find table, guest or captain" aria-label="Find table, guest or captain" autocomplete="off">${F.tq ? `<small class="muted" style="white-space:nowrap">${F.tables.filter(tMatch).length} found</small>` : '<kbd class="kbd">/</kbd>'}</label>`;
fin({
  id: 'f-tables',
  mod: 'bill',
  title: 'Tables',
  icon: 'grid',
  name: 'Tables',
  sub: 'Main hall · ' + TODAY,
  head() {
    return {
      extra: ghost('edit', 'Edit layout', 'go', 'f-layout'),
      primary: blk('New bill', 'fnew', '', 'plus'),
    };
  },
  render() {
    if (F.svc === 'counter')
      return `<div class="content">${fc(`<div class="empty"><b>Tables are turned off</b><div style="margin:6px 0 14px">Your service style is counter and token, so there is no floor plan.</div>${blk('Change service style', 'go', 'f-service', 'set')}</div>`)}</div>`;
    const cnt = (k) => F.tables.filter((t) => t.st === k).length,
      used = F.tables.reduce((a, t) => a + t.g, 0),
      seats = F.tables.reduce((a, t) => a + t.cap, 0);
    const t = tableOf(F.selT) || F.tables[0];
    const band = sage(
      `${fk(cnt('free'), 'Free')}${VR}${fk(cnt('eat') + cnt('order') + cnt('ready'), 'Eating or ordering')}${VR}${fk(cnt('bill'), 'Want the bill')}${VR}${fk(cnt('late'), 'Late orders')}${VR}${fk(`${used} of ${seats}`, 'Seats used')}`,
      'wrapband',
    );
    const legend = `<div class="legend">${Object.entries(TST)
      .map(([k, [l]]) => `<span><i class="lg st-${k}"></i>${l}</span>`)
      .join('')}</div>`;
    if (NARROW())
      return `<div class="content">${band}<div class="row">${seg(
        'fplan',
        F.plan,
        [
          ['list', 'List'],
          ['plan', 'Floor plan'],
        ],
      )}<div class="grow"></div><button class="btn sm" data-a="go" data-v="f-layout">${ic('edit')}Edit</button></div>
      ${
        F.plan === 'plan'
          ? `<div class="floorwrap">${floor(F.tables)}</div>${legend}`
          : `<div class="tlist">${F.tables
              .filter(tMatch)
              .map(
                (x) =>
                  `<button class="tli st-${x.st}" data-a="tsel" data-v="${x.id}"><div class="row"><b style="font-size:18px;flex:1">${x.id}</b>${chip(TST[x.st][0], TST[x.st][1])}</div><div class="seats sm">${Array.from({ length: x.cap }, (_, i) => `<i class="${i < x.g ? 'f' : ''}"></i>`).join('')}</div><small class="t2">${x.st === 'free' ? x.cap + ' seats free' + (x.note ? ' · ' + x.note : '') : `${x.g} of ${x.cap} seats · ${tAmt(x) || 'ordering'}`}</small></button>`,
              )
              .join('')}</div>`
      }
      ${F.tsheet ? fsc(`<div class="col" style="gap:12px">${tPanel(tableOf(F.tsheet))}<button class="btn" data-a="fsclose">Close</button></div>`) : ''}</div>`;
    return `<div class="content">${band}<div class="fsplit"><div class="col fmainc">${fc(
      `${fh(
        'Main hall',
        `<div class="row" style="gap:8px">${seg('toast', 'Main hall', [
          ['Main hall', 'Main hall'],
          ['Garden is set up in the layout editor', 'Garden'],
          ['AC room is set up in the layout editor', 'AC room'],
        ])}</div>`,
        'Tap a table to see its bill',
      )}<div class="floorwrap">${floor(F.tables)}</div>${legend}`,
      'pad col',
    )}</div><div class="col fright">${fc(tPanel(t), 'pad col')}</div></div></div>`;
  },
});

/* ---------- 3b. Floor plan editor ---------- */
const dr = () =>
  F.draft || (F.draft = F.tables.map((t) => Object.assign({}, t)));
fin({
  id: 'f-layout',
  mod: 'set',
  title: 'Floor plan editor',
  icon: 'edit',
  name: 'Floor plan editor',
  sub: 'Main hall · drag tables to move them',
  head() {
    return {
      extra: ghost('back', 'Cancel', 'lcancel'),
      primary: blk('Save layout', 'lsave', '', 'check'),
    };
  },
  render() {
    const L = dr(),
      t = L.find((x) => x.id === F.lsel),
      seats = L.reduce((a, x) => a + x.cap, 0);
    const panel = t
      ? `${fh('Table ' + t.id, `<button class="btn sm danger" data-a="ldel" data-v="${t.id}">${ic('trash')}Remove</button>`)}
      <label class="lab">Table name<input class="field" data-in="lname" data-key="lname" value="${esc(t.id)}" maxlength="6"></label>
      <div class="row"><div style="flex:1"><b>Seats</b><small class="muted" style="display:block">How many people fit</small></div>${step('lcap', t.id, t.cap, 'seat')}</div>
      <div class="col" style="gap:6px"><b>Shape</b>${seg(
        'lshape',
        t.r ? 'round' : t.w >= 180 ? 'long' : 'square',
        [
          ['square', 'Square'],
          ['round', 'Round'],
          ['long', 'Long'],
        ],
      )}</div>
      <div class="col" style="gap:6px"><b>Nudge</b><div class="row" style="gap:6px">${[
        ['←', '-10|0'],
        ['→', '10|0'],
        ['↑', '0|-10'],
        ['↓', '0|10'],
      ]
        .map(
          ([l, v]) =>
            `<button class="btn sm" style="flex:1" data-a="lnudge" data-v="${v}" aria-label="Move ${l}">${l}</button>`,
        )
        .join('')}</div></div>`
      : `<div class="empty">Tap a table to change its seats or shape.</div>`;
    return `<div class="content">${sage(`${fk(L.length, 'Tables')}${VR}${fk(seats, 'Seats in the hall')}${VR}<div class="col" style="gap:4px;flex:1;min-width:200px"><b>Main hall</b><small class="t2">Drag a table to move it. Changes show on the Tables screen after you save.</small></div>${blk('Add table', 'ladd', '', 'plus', { sm: 1 })}`, 'wrapband')}
      <div class="fsplit"><div class="col fmainc">${fc(`<div class="floorwrap">${floor(L, 1)}</div>`, 'pad')}</div><div class="col fright">${fc(panel, 'pad col')}<div class="row" style="gap:8px" ><button class="btn" style="flex:1" data-a="lcancel">Cancel</button>${blk('Save layout', 'lsave', '', 'check', { cls: 'grow1' })}</div></div></div></div>`;
  },
});

/* ---------- 4. Kitchen ---------- */
fin({
  id: 'f-kitchen',
  mod: 'kitchen',
  title: 'Kitchen',
  icon: 'kitchen',
  name: 'Kitchen',
  sub: 'All stations · ' + NOW,
  head() {
    return {
      extra:
        ghost('tv', 'Token screen', 'go', 'f-tokens') +
        ghost('print', 'Reprint', 'toast', 'Last ticket printed again'),
      primary: blk('Recall last', 'krecall', '', 'refresh'),
    };
  },
  render() {
    const vis = F.kds.filter(visTk),
      lanes = [
        ['new', 'New', 'Start cooking', 'kstart'],
        ['cook', 'Cooking', 'Ready', 'kready'],
        ['ready', 'Ready to serve', 'Picked up', 'kdone'],
      ];
    const make = {};
    vis
      .filter((t) => t.lane !== 'ready')
      .forEach((t) =>
        t.items.forEach(([n, nm], i) => {
          if (!(t.done || []).includes(i)) make[nm] = (make[nm] || 0) + n;
        }),
      );
    const top = Object.entries(make).sort((a, b) => b[1] - a[1]);
    const late = vis.filter((t) => t.lane !== 'ready' && t.min >= 20).length;
    const ticket = (t, ln) => {
      const lt = t.lane !== 'ready' && t.min >= 20;
      return `<article class="tk ${lt ? 'late' : ''}"><header><b>${tkLabel(t)}</b><small>KOT ${t.id}${t.kind === 'token' ? ' · Pay first' : ''}</small><span class="grow"></span><span class="tmin">${lt ? 'Late · ' : ''}${t.min} min</span></header>
      <ul>${t.items.map(([n, nm, note], i) => `<li class="${(t.done || []).includes(i) ? 'done' : ''}"><button data-a="kitem" data-v="${t.id}|${i}"><span class="n">${n}×</span><span style="flex:1;text-align:left">${nm}${note ? `<small class="knote">${note}</small>` : ''}</span></button></li>`).join('')}</ul>
      <footer>${ln[0] === 'ready' && t.kind === 'token' ? `<button class="btn sm" data-a="kcall" data-v="${t.id}">${ic('bell')}Call token</button>` : ''}<button class="btn sm ${ln[0] === 'new' ? 'pri' : ''}" style="flex:1" data-a="${ln[3]}" data-v="${t.id}">${ln[2]}</button></footer></article>`;
    };
    const stations = ['All', 'Main kitchen', 'Tandoor', 'Juice counter'];
    const band = sage(
      `<div class="col" style="gap:8px;flex:1;min-width:0"><div class="row"><b style="flex:1">Make now</b><small class="t2">${vis.filter((t) => t.lane !== 'ready').length} tickets · ${late ? `<b style="color:var(--danger)">${late} late</b>` : 'none late'}</small></div><div class="row wrap" style="gap:6px">${
        top.length
          ? top
              .slice(0, 8)
              .map(([nm, n]) => `<span class="mk"><b>${n}</b>${nm}</span>`)
              .join('')
          : '<small class="t2">Nothing to cook right now</small>'
      }</div></div>`,
    );
    const lanesHtml = lanes
      .filter(
        (l) =>
          !NARROW() ||
          l[0] === F.klane ||
          (S.ls && S.ls.scr === 'f-kitchen' && S.ls.q),
      )
      .map((l) => {
        const ts = vis.filter((t) => t.lane === l[0]);
        return `<section class="klane"><div class="kh"><b>${l[1]}</b><span class="nbadge">${ts.length}</span></div>${ts.map((t) => ticket(t, l)).join('') || '<div class="empty" style="padding:24px">Nothing here</div>'}</section>`;
      })
      .join('');
    return `<div class="content">${band}<div class="row wrap">${seg(
      'kst',
      F.kst,
      stations.map((s) => [s, s === 'All' ? 'All stations' : s]),
    )}${
      NARROW()
        ? seg(
            'klane',
            F.klane,
            lanes.map((l) => [
              l[0],
              `${l[1].split(' ')[0]} ${vis.filter((t) => t.lane === l[0]).length}`,
            ]),
          )
        : '<small class="muted" style="margin-left:auto">Tap a dish to tick it off</small>'
    }</div><div class="kgrid">${lanesHtml}</div></div>`;
  },
});

/* ---------- token screen ---------- */
fin({
  id: 'f-tokens',
  mod: 'kitchen',
  title: 'Token screen',
  icon: 'tv',
  name: 'Token screen',
  full: true,
  render() {
    const tk = F.kds.filter((t) => t.kind === 'token'),
      ready = tk.filter((t) => t.lane === 'ready').map((t) => +t.at.slice(1)),
      mk = tk.filter((t) => t.lane !== 'ready').map((t) => +t.at.slice(1));
    return `<div class="ftok"><header><button class="iconbtn backbtn" data-a="go" data-v="${S.back}" aria-label="Back to the app" title="Back to the app">${ic('back', 2.2)}</button><div class="logo">R</div><b>[Restaurant name]</b><span class="grow"></span><span class="t2">${NOW}</span></header>
    <div class="ftokb"><section class="tnow">${F.called ? `<small>Now calling</small><b class="tbig">${F.called}</b><span>Please collect at the counter</span>` : '<small>Now calling</small><b class="tbig muted">—</b>'}</section>
    <section class="tcol"><h2>Ready</h2><div class="tchips">${ready.map((n) => `<span class="${n === F.called ? 'on' : ''}">${n}</span>`).join('') || '<small class="muted">None yet</small>'}</div><h2 style="margin-top:24px">Being made</h2><div class="tchips soft">${mk.map((n) => `<span>${n}</span>`).join('') || '<small class="muted">None</small>'}</div></section></div>
    <p class="muted" style="text-align:center;margin:0;padding:0 16px 80px">This is the screen customers see. Tokens move here from the kitchen's Ready lane.</p></div>`;
  },
});

/* ---------- 5. Staff check-in ---------- */
fin({
  id: 'f-checkin',
  mod: 'staff',
  title: 'Staff check-in',
  icon: 'user',
  name: 'Staff check-in',
  full: true,
  render() {
    const q = F.ciQ.trim().toLowerCase(),
      list = F.staff.filter(
        (x) =>
          !q ||
          x.n.toLowerCase().includes(q) ||
          x.id.toLowerCase().includes(q) ||
          x.id.slice(1).startsWith(q),
      );
    const p = F.staff.find((x) => x.id === F.ciSel);
    const right = F.ciDone
      ? `<div class="cidone"><span class="okc">${ic('check', 2.6)}</span><b>${F.ciDone.action === 'in' ? 'Checked in' : 'Checked out'} at ${NOW}</b><span class="t2">${F.ciDone.action === 'in' ? `Have a good shift, ${F.ciDone.n.split(' ')[0]}.` : `See you next time, ${F.ciDone.n.split(' ')[0]}.`}</span>${blk('Done', 'cireset', '', '')}</div>`
      : p
        ? `<div class="col" style="gap:14px;align-items:center;text-align:center">${av(p.n, { size: 76 })}<div><b style="font-size:22px">${p.n}</b><div class="t2">${p.role} · ${p.id} · Shift ${p.shift}</div></div>${p.in ? chip('In since ' + p.in, 'ok') : chip('Not in yet', 'grey')}<b>Type your 4 number PIN</b><div class="dots">${[0, 1, 2, 3].map((i) => `<i class="${i < F.pin.length ? 'f' : ''}"></i>`).join('')}</div>${npad('cipin', ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clr', '0', 'del'])}<small class="muted">${p.in ? 'Your PIN checks you out.' : 'Your PIN checks you in.'} In this prototype, any 4 numbers work.</small><button class="linkbtn" data-a="cisel" data-v="">Not ${p.n.split(' ')[0]}? Go back</button></div>`
        : `<div class="empty" style="padding:48px 16px"><span class="okc soft">${ic('user', 2)}</span><b style="font-size:18px;display:block;margin-top:12px">Find your name</b><div>Search by name or staff ID, then type your PIN.</div></div>`;
    return `<div class="kiosk fci"><header class="fcih"><button class="iconbtn backbtn" data-a="go" data-v="${S.back}" aria-label="Back to the app" title="Back to the app">${ic('back', 2.2)}</button><div class="logo">R</div><div style="min-width:0;flex:1"><b>[Restaurant name]</b><small class="muted" style="display:block">Staff check-in · [Branch name]</small></div><div style="text-align:right"><b style="font-size:20px">${NOW}</b><small class="muted" style="display:block">${TODAY}</small></div></header>
    <div class="fcib ${p || F.ciDone ? 'has' : ''}"><section class="fcard pad col fcil"><label class="search fsearch">${ic('search')}<input data-in="ciq" data-key="ciq" value="${esc(F.ciQ)}" placeholder="Search name or staff ID" aria-label="Search name or staff ID" autocomplete="off"></label>
    <div class="row wrap" style="gap:6px">${chip(inCount() + ' in now', 'ok')}${chip(F.staff.length - inCount() + ' not in yet', 'grey')}</div>
    <div class="cigrid">${list.map((x) => `<button class="cip ${F.ciSel === x.id ? 'on' : ''}" data-a="cisel" data-v="${x.id}">${av(x.n, { size: 44 })}<span style="min-width:0;flex:1;text-align:left"><b>${x.n}</b><small class="muted">${x.role} · ${x.id}</small><small class="${x.in ? 'okt' : 'muted'}">${x.in ? 'In since ' + x.in : 'Not in yet'}</small></span></button>`).join('') || `<div class="empty">No one matches “${esc(F.ciQ)}”.</div>`}</div></section>
    <section class="fcard pad fcir">${right}</section></div></div>`;
  },
});

/* ---------- 6. Phone screens ---------- */
fin({
  id: 'f-captain',
  mod: 'bill',
  title: 'Captain order',
  icon: 'cart',
  name: 'Captain order',
  stage: true,
  sub: 'Phone app for captains',
  render() {
    if (F.svc === 'counter')
      return `<div class="content">${fc(`<div class="empty"><b>Captain orders need table service</b><div style="margin:6px 0 14px">Your service style is counter and token, so captains are not used.</div>${blk('Change service style', 'go', 'f-service', 'set')}</div>`)}</div>`;
    const C = F.cap,
      t = tableOf(C.t) || F.tables[0],
      q = C.q.trim().toLowerCase();
    const items = MENU.filter(
      (m) =>
        !m.combo &&
        (q
          ? m.code.toLowerCase().startsWith(q) ||
            m.name.toLowerCase().includes(q)
          : inCat(m, C.cat)),
    );
    const n = Object.values(C.items).reduce((a, x) => a + x, 0),
      amt = Object.entries(C.items).reduce(
        (a, [c, x]) => a + MI(c).price * x,
        0,
      );
    const body = `<div class="col" style="gap:12px"><label class="search fsearch">${ic('search')}<input data-in="capq" data-key="capq" value="${esc(C.q)}" placeholder="Search dish name or code" aria-label="Search dish name or code" autocomplete="off"></label>
      ${
        q
          ? ''
          : `<div class="cats">${CATS.filter((c) => c[0] !== 'combos')
              .map(
                ([k, l]) =>
                  `<button class="pill ${C.cat === k ? 'on' : ''}" data-a="capcat" data-v="${k}">${l}</button>`,
              )
              .join('')}</div>`
      }
      <div class="cgrid">${
        items
          .map((m) => {
            const k = C.items[m.code] || 0,
              off = offOf(m.code);
            return `<div class="ctile ${k ? 'in' : ''} ${off ? 'off' : ''}">${pic(m.code, 'cimg')}<div class="ci"><span class="nm">${vm(m.veg)}<b>${m.name}</b></span><small class="muted"><span class="code">${m.code}</span> ${money(m.price)}</small>${off ? '<span class="chip grey" style="height:24px">Sold out</span>' : k ? step('capq2', m.code, k, m.name) : `<button class="btn sm" data-a="capq2" data-v="${m.code}|1">${ic('plus')}Add</button>`}</div></div>`;
          })
          .join('') ||
        '<div class="empty">No dish matches. Try a code like CB.</div>'
      }</div></div>`;
    const scrHtml = `<div class="pscreen">${phHead('Table ' + t.id, `${t.g || F.seatN} guests · Imran K, captain`, `<button class="btn sm" data-a="cappick">${ic('grid')}Change</button>`, { back: 1, backA: 'go', backV: 'f-tables' })}<div class="pbody">${body}</div>${n ? `<div class="fsend"><span style="flex:1;min-width:0"><b>${n} items · ${money(amt)}</b><small>Goes to the kitchen and to the bill</small></span><button class="btn pri" data-a="capsend">${ic('send')}Send</button></div>` : ''}${fnav('f-captain')}
      ${C.pick ? `<div class="psheet" data-a="fscrim"><div class="psc"><b style="font-size:16px">Pick a table</b><div class="tpick">${F.tables.map((x) => `<button class="${x.id === C.t ? 'on' : ''} st-${x.st}" data-a="capt" data-v="${x.id}"><b>${x.id}</b><small>${TST[x.st][0]}</small></button>`).join('')}</div></div></div>` : ''}</div>`;
    return stage(scrHtml, {
      t: 'Captain order',
      who: 'Captains take the order at the table on their phone.',
      pts: [
        'Search any dish by name or code, like CB for Chicken Biryani',
        'Photos and a big Add button for fast taps',
        'Send puts the order in the kitchen and on the table bill',
        'Sold out dishes are greyed out at once',
      ],
      links: [
        ['See the kitchen', 'f-kitchen'],
        ['See the tables', 'f-tables'],
      ],
    });
  },
});
fin({
  id: 'f-owner',
  mod: 'rep',
  title: 'Owner, today',
  icon: 'rep',
  name: 'Owner, today',
  stage: true,
  sub: 'Phone app for the owner',
  render() {
    const hrs = [
        ['8', 4],
        ['9', 9],
        ['10', 7],
        ['11', 12],
        ['12', 18],
        ['1', 24],
        ['2', 15],
        ['3', 6],
      ],
      mx = 24,
      ex = F.exp.reduce((a, x) => a + x.amt, 0);
    const body = `<div class="col" style="gap:12px">
      <div class="fcard pad col" style="gap:6px"><small class="t2">Sales today</small><b style="font-size:32px;line-height:1.1">${money(F.sales)}</b><small><span class="okt">Up 12%</span> <span class="muted">on last Saturday · ${F.billsToday + F.done.length} bills</span></small><div class="hbars">${hrs.map(([h, v], i) => `<span><i style="height:${(v / mx) * 100}%;background:${i === 5 ? 'var(--btn)' : 'var(--tint)'}"></i><small>${h}</small></span>`).join('')}</div></div>
      ${F.needs.length ? `<div class="fcard pad col" style="gap:4px"><div class="row"><b style="flex:1">Needs you</b><span class="nbadge k">${F.needs.length}</span></div>${F.needs.map(([k, t, s, acts]) => `<div class="need"><b>${t}</b><small class="muted">${s}</small><div class="row" style="gap:6px;margin-top:6px">${acts.map(([l], i) => `<button class="btn sm ${i ? '' : 'pri'}" data-a="oneed" data-v="${k}|${i}">${l}</button>`).join('')}</div></div>`).join('')}</div>` : `<div class="fcard pad"><b>Nothing needs you right now</b></div>`}
      <div class="sage col" style="gap:8px;align-items:stretch"><b>How people paid</b>${[
        ['UPI', 62, '₹53,600'],
        ['Cash', 30, '₹25,900'],
        ['Card', 8, '₹6,950'],
      ]
        .map(
          ([l, p, v]) =>
            `<div class="row" style="gap:10px"><span style="width:42px">${l}</span><div class="bar" style="flex:1;background:var(--surface)"><i style="width:${p}%;background:var(--btn)"></i></div><b style="width:72px;text-align:right">${v}</b></div>`,
        )
        .join('')}</div>
      <div class="g2p"><button class="fcard pad col tlink" data-a="go" data-v="f-checkin"><small class="t2">Staff in</small><b style="font-size:22px">${inCount()} of ${F.staff.length}</b><small class="muted">${F.staff
        .filter((x) => !x.in)
        .map((x) => x.n.split(' ')[0])
        .slice(0, 2)
        .join(
          ', ',
        )} not in</small></button><button class="fcard pad col tlink" data-a="go" data-v="f-expense"><small class="t2">Spent today</small><b style="font-size:22px">${money(ex)}</b><small class="muted">${F.exp.length} expenses</small></button></div>
      <div class="fcard pad col" style="gap:2px"><b>Top dishes</b>${[
        ['Filter Coffee', 140],
        ['Masala Dosa', 84],
        ['Chicken Biryani', 61],
        ['Medu Vada', 58],
      ]
        .map(
          ([n, v], i) =>
            `<div class="row" style="padding:6px 0;border-top:${i ? '1px solid var(--border)' : '0'}"><span style="flex:1">${n}</span><b>${v}</b></div>`,
        )
        .join('')}</div></div>`;
    return stage(
      `<div class="pscreen">${phHead('Today', TODAY + ' · [Restaurant name]', `<button class="iconbtn" style="width:36px;height:36px" data-a="toast" data-v="Pulled the latest numbers" aria-label="Refresh">${ic('refresh')}</button>`)}<div class="pbody">${body}</div>${fnav('f-owner')}</div>`,
      {
        t: 'Owner, today',
        who: 'The owner sees the whole day on one phone screen.',
        pts: [
          'Sales today, with a quick hour by hour look',
          'Things that need a yes, with the button right there',
          'How people paid, staff in, and money spent',
          'Payments from the counter add to the total live',
        ],
        links: [
          ['Take a payment', 'f-pay'],
          ['Add an expense', 'f-expense'],
        ],
      },
    );
  },
});
fin({
  id: 'f-soldout',
  mod: 'menu',
  title: 'Sold out items',
  icon: 'menu',
  name: 'Sold out items',
  stage: true,
  sub: 'Phone app for the kitchen and counter',
  render() {
    const q = F.offQ.trim().toLowerCase(),
      list = MENU.filter(
        (m) =>
          !m.combo &&
          (!q ||
            m.name.toLowerCase().includes(q) ||
            m.code.toLowerCase().startsWith(q)),
      ),
      offs = MENU.filter((m) => offOf(m.code));
    const groups = CATS.filter((c) => !['fav', 'all', 'combos'].includes(c[0]))
      .map(([k, l]) => [l, list.filter((m) => m.cat === k)])
      .filter((g) => g[1].length);
    const body = `<div class="col" style="gap:12px"><label class="search fsearch">${ic('search')}<input data-in="offq" data-key="offq" value="${esc(F.offQ)}" placeholder="Search dish name or code" aria-label="Search dish name or code" autocomplete="off"></label>
      ${offs.length ? `<div class="sage col" style="gap:6px;align-items:stretch;padding:12px 14px"><div class="row"><b style="flex:1">${offs.length} off right now</b><button class="linkbtn" data-a="offall">Turn all back on</button></div><small class="t2">${offs.map((m) => m.name).join(', ')}</small></div>` : ''}
      ${groups
        .map(
          ([l, ms]) =>
            `<div class="fcard" style="padding:2px 14px"><div class="grph">${l}</div>${ms
              .map((m) => {
                const o = offOf(m.code);
                return `<div class="orow ${o ? 'off' : ''}">${pic(m.code, 'othumb')}<span style="flex:1;min-width:0"><b>${m.name}</b><small class="muted"><span class="code">${m.code}</span> ${money(m.price)}${o ? ` · <span style="color:var(--danger)">Off, ${o.toLowerCase()}</span>` : ''}</small></span>${sw(!o, 'offtog', m.code, (o ? 'Turn on ' : 'Mark sold out ') + m.name)}</div>`;
              })
              .join('')}</div>`,
        )
        .join('')}</div>`;
    const ask = F.offAsk ? MI(F.offAsk) : null;
    return stage(
      `<div class="pscreen">${phHead('Sold out items', 'Switch off what the kitchen cannot make')}<div class="pbody">${body}</div>${fnav('f-soldout')}
      ${ask ? `<div class="psheet" data-a="fscrim"><div class="psc"><b style="font-size:17px">${ask.name} is sold out</b><small class="t2">Billing and captains stop taking it. For how long?</small>${['For 1 hour', 'Rest of today', 'Until I turn it on'].map((l) => `<button class="btn lg" data-a="offset" data-v="${l}">${l}</button>`).join('')}<button class="linkbtn" data-a="fsclose" style="align-self:center;padding:8px">Cancel</button></div></div>` : ''}</div>`,
      {
        t: 'Sold out items',
        who: 'Anyone at the counter or kitchen can switch a dish off in two taps.',
        pts: [
          'A switch on every dish, grouped by category',
          'Pick for how long: an hour, rest of today, or until turned back on',
          'Billing and captain phones grey out the dish at once',
          'One tap turns everything back on',
        ],
        links: [['See it in billing', 'f-bill']],
      },
    );
  },
});
const USUAL = [
  ['Milk', 840, 'Every day'],
  ['Vegetables', 1200, 'Every day'],
  ['Gas cylinder', 2300, 'Every week'],
  ['Tea and coffee powder', 380, 'Every week'],
  ['Cleaning things', 250, 'Every week'],
];
fin({
  id: 'f-expense',
  mod: 'rep',
  title: 'Add expense',
  icon: 'receipt',
  name: 'Add expense',
  stage: true,
  sub: 'Phone app for the owner and cashier',
  render() {
    const E = F.ex,
      tot = F.exp.reduce((a, x) => a + x.amt, 0);
    const body = `<div class="col" style="gap:12px"><div><b>Repeat a usual one</b><small class="muted" style="display:block">Tap to fill it in, then check the amount</small></div>
      <div class="oscroll">${USUAL.map(([t, a, h]) => `<button class="usual ${E.cat === t && +E.amt === a ? 'on' : ''}" data-a="exusual" data-v="${t}|${a}"><b>${t}</b><span>${money(a)}</span><small>${h}</small></button>`).join('')}</div>
      <div class="fcard pad col" style="gap:10px"><small class="t2">Amount</small><div class="amtbox sm">${E.amt ? money(+E.amt) : '<span class="muted">₹0</span>'}</div>${npad('exnum')}</div>
      <div class="col" style="gap:6px"><b>What for</b><div class="row wrap" style="gap:6px">${['Milk', 'Vegetables', 'Gas cylinder', 'Groceries', 'Cleaning things', 'Repairs', 'Other'].map((c) => `<button class="pill ${E.cat === c ? 'on' : ''}" data-a="excat" data-v="${c}">${c}</button>`).join('')}</div></div>
      <div class="col" style="gap:6px"><b>Paid by</b>${seg('exby', E.by, [
        ['Cash', 'Cash'],
        ['UPI', 'UPI'],
        ['Card', 'Card'],
      ])}</div>
      <button class="photo" style="height:64px;flex-direction:row" data-a="exphoto">${ic(E.photo ? 'check' : 'camera')}${E.photo ? 'Photo of the bill added' : 'Add photo of the bill'}</button>
      ${blk(E.amt ? `Save ${money(+E.amt)} for ${E.cat}` : 'Save expense', 'exsave', '', 'check', { dis: !+E.amt, cls: 'lg' })}
      <div class="fcard" style="padding:4px 14px"><div class="row" style="padding:10px 0"><b style="flex:1">Today</b><b>${money(tot)}</b></div>${F.exp.map((x) => `<div class="row" style="padding:10px 0;border-top:1px solid var(--border)"><span style="flex:1;min-width:0"><b>${x.t}</b><small class="muted" style="display:block">${x.by} · ${x.at} · ${x.who}</small></span><b>${money(x.amt)}</b></div>`).join('')}</div></div>`;
    return stage(
      `<div class="pscreen">${phHead('Add expense', 'Money paid out today')}<div class="pbody">${body}</div>${fnav('f-expense')}</div>`,
      {
        t: 'Add expense',
        who: 'Money paid out goes in quickly, so the day close matches.',
        pts: [
          'Repeat a usual one, like milk or vegetables, in one tap',
          'Big keypad for the amount',
          'Pick what for and how it was paid',
          'Photo of the bill is optional',
        ],
        links: [['See owner today', 'f-owner']],
      },
    );
  },
});

/* ---------- 7. Service style ---------- */
fin({
  id: 'f-service',
  mod: 'set',
  title: 'Service style',
  icon: 'set',
  name: 'Service style',
  sub: 'How this restaurant takes orders',
  render() {
    const opts = [
      [
        'table',
        'Table service',
        'Captains take orders at the table. Customers pay after eating.',
        [
          'Floor plan and table bills',
          'Captain phone orders',
          'Bill printed at the table',
        ],
      ],
      [
        'counter',
        'Counter and token',
        'Customers order and pay at the counter, then get a token number.',
        [
          'No tables or captains',
          'Token number on every bill',
          'Token screen calls the number',
        ],
      ],
      [
        'both',
        'Both',
        'Tables inside, plus a counter for quick orders and parcels.',
        [
          'Tables and tokens together',
          'New token from billing, table bills from Tables',
          'Kitchen shows both',
        ],
      ],
    ];
    const changes =
      F.svc === 'table'
        ? [
            'Tables and Captain order are in the menu',
            'Token screen is hidden',
            'New bill starts from a table',
          ]
        : F.svc === 'counter'
          ? [
              'Tables and Captain order are hidden',
              'New bill gives the next token number',
              'Kitchen shows tokens, and the token screen calls them',
            ]
          : [
              'Everything is on',
              'New token from Billing, table bills from Tables',
              'Kitchen shows tables and tokens',
            ];
    return `<div class="content"><p class="t2" style="margin:0">Pick how orders come in. Menus and screens change to match, on every device.</p>
    <div class="svc">${opts.map(([k, t, d, pts]) => `<button class="svco ${F.svc === k ? 'on' : ''}" role="radio" aria-checked="${F.svc === k}" data-a="fsvc" data-v="${k}"><span class="row"><span class="pickmark r ${F.svc === k ? 'on' : ''}"></span><b style="font-size:16px;flex:1">${t}</b>${k === 'both' ? chip('Most common', 'info') : ''}</span><span class="t2">${d}</span><ul class="fpts">${pts.map((p) => `<li>${ic('check')}<span>${p}</span></li>`).join('')}</ul></button>`).join('')}</div>
    <div class="g2e top">${fc(`${fh('What changes now')}<ul class="fpts">${changes.map((p) => `<li>${ic('check')}<span>${p}</span></li>`).join('')}</ul>`, 'pad col')}
    ${fc(
      `${fh('Details')}${
        F.svc !== 'table'
          ? `<div class="row" style="padding:8px 0"><span style="flex:1">First token number each day</span><input class="field" style="width:90px" data-in="toks" data-key="toks" value="${esc(F.set.tokStart)}" inputmode="numeric"></div>${[
              ['tokReset', 'Start tokens again every day'],
              ['tokScreen', 'Show the token screen to customers'],
              ['payFirst', 'Take payment before the kitchen starts'],
            ]
              .map(
                ([k, l]) =>
                  `<div class="row" style="padding:8px 0;border-top:1px solid var(--border)"><span style="flex:1">${l}</span>${sw(F.set[k], 'fsetsw', k, l)}</div>`,
              )
              .join('')}`
          : ''
      }${F.svc !== 'counter' ? `<div class="row" style="padding:8px 0;border-top:1px solid var(--border)"><span style="flex:1">Ask how many guests when seating</span>${sw(F.set.guests, 'fsetsw', 'guests', 'Ask how many guests')}</div><div class="row" style="padding:8px 0;border-top:1px solid var(--border)"><span style="flex:1">Tables and seats</span><button class="btn sm" data-a="go" data-v="f-layout">${ic('edit')}Floor plan editor</button></div>` : ''}`,
      'pad col',
    )}</div></div>`;
  },
});

/* ---------- actions ---------- */
const delta = (v) => {
  const i = v.lastIndexOf('|');
  return [v.slice(0, i), +v.slice(i + 1)];
};
Object.assign(ACT, {
  fscrim: (v, el, e) => {
    if (e.target === el) ACT.fsclose();
  },
  fsclose: () => {
    F.sheet = false;
    F.tsheet = null;
    F.offAsk = null;
    F.cap.pick = false;
  },
  fadd: (v) => {
    const m = MI(v);
    if (offOf(v)) {
      toast(m.name + ' is sold out right now');
      return;
    }
    if (!curBill()) newBill();
    const b = curBill(),
      l = b.cart.find((x) => x.id === v);
    if (l) l.qty++;
    else b.cart.push(mkLine(v, 1));
    F.q = '';
  },
  fqty: (v) => {
    const [id, d] = delta(v),
      b = curBill(),
      l = b.cart.find((x) => x.id === id);
    if (!l) return;
    l.qty += d;
    if (l.qty <= 0) b.cart.splice(b.cart.indexOf(l), 1);
  },
  fopen: (v) => {
    F.cur = v;
    syncCart();
  },
  fnew: () => {
    if (F.svc === 'table') {
      ACT.go('f-tables');
      toast('Tap a free table to start its bill');
      return;
    }
    newBill();
    toast('New bill, token ' + (F.token - 1));
    F.sheet = false;
  },
  fnewtok: () => {
    newBill();
    ACT.go('f-bill');
    toast('New bill, token ' + (F.token - 1));
  },
  fcat: (v) => {
    F.cat = v;
  },
  fotype: (v) => {
    const b = curBill();
    if (!b) return;
    b.otype = v;
    if (b.kind === 'token') b.sub = v === 'parcel' ? 'Parcel' : 'Eat here';
  },
  fsheet: () => {
    F.sheet = !F.sheet;
  },
  fcust: (v) => {
    const b = curBill();
    if (!b) return;
    if (v === 'x') delete b.cust;
    else {
      b.cust = { n: 'Arjun K', visits: 6, pts: 120 };
      toast('Found Arjun K from the phone number');
    }
  },
  fnote: () => toast('Note box opened for this bill'),
  fdisc: () => {
    const b = curBill();
    if (!b) return;
    b.disc = b.disc ? 0 : 25;
    toast(b.disc ? 'Discount of ₹25 added' : 'Discount removed');
  },
  fsplit: () => {
    F.pay.method = 'split';
    ACT.go('f-pay');
  },
  fhold: () => {
    const b = curBill();
    if (!b) return;
    b.held = !b.held;
    toast(b.held ? b.label + ' is on hold' : b.label + ' is back');
  },
  fheldlist: () => {
    const h = Object.values(F.bills).find((b) => b.held);
    if (h) {
      F.cur = h.id;
      syncCart();
      toast('Opened held bill, ' + h.label);
    } else toast('No bills on hold');
  },
  fkot: () => {
    const b = curBill();
    if (b) sendKot(b);
  },
  fprint: () => {
    const b = curBill();
    if (!b) return;
    b.printed = true;
    const t = tableOf(b.id);
    if (t && b.kind === 'table') t.st = 'bill';
    toast('Bill printed for ' + b.label);
  },
  fpaywith: (v) => {
    F.pay.method = v;
    F.pay.got = '';
    ACT.go('f-pay');
  },
  fmethod: (v) => {
    F.pay.method = v;
  },
  fgot: (v) => {
    F.pay.got = v;
  },
  fsplitc: (v) => {
    F.pay.splitCash = v;
  },
  fnum: (v) => {
    const k = F.pay.method === 'split' ? 'splitCash' : 'got';
    let s = String(F.pay[k] || '');
    if (v === 'del') s = s.slice(0, -1);
    else if (s.length < 6) s = (s + v).replace(/^0+/, '');
    F.pay[k] = s;
  },
  fpopt: (v) => {
    F.pay[v] = !F.pay[v];
  },
  fpaid: () => {
    const b = curBill();
    if (!b || !b.cart.length) return;
    const T = ftot(b),
      m = F.pay.method,
      got = +F.pay.got || 0;
    if (m === 'cash' && got < T.total) return;
    let msg = `Paid ${money(T.total)} by ${{ cash: 'cash', upi: 'UPI', card: 'card', split: 'cash and UPI' }[m]}.`;
    if (m === 'cash' && got > T.total)
      msg += ` Give back ${money(got - T.total)}.`;
    if ((b.kind === 'token' || b.kind === 'delivery') && sendKot(b, 1))
      msg += ` ${b.label} sent to the kitchen.`;
    F.sales += T.total;
    F.done.unshift({ id: b.id, total: T.total, m });
    const t = tableOf(b.id);
    if (t && b.kind === 'table') {
      t.st = 'free';
      t.g = 0;
    }
    delete F.bills[b.id];
    F.pay.got = '';
    F.pay.splitCash = '';
    if (F.pay.next && F.svc !== 'table') newBill();
    else {
      F.cur = (vBills()[0] || {}).id || '';
      syncCart();
    }
    ACT.go('f-bill');
    toast(msg);
  },
  tsel: (v) => {
    F.selT = v;
    if (NARROW()) F.tsheet = v;
    F.seatN = Math.min(2, tableOf(v).cap);
  },
  fseat: (v) => {
    const [id, d] = delta(v),
      t = tableOf(id);
    F.seatN = Math.max(1, Math.min(t.cap, F.seatN + d));
  },
  fplan: (v) => {
    F.plan = v;
  },
  tstart: (v) => {
    const t = tableOf(v);
    t.g = F.seatN;
    t.st = 'order';
    newBill({ table: v });
    F.tsheet = null;
    ACT.go('f-bill');
    toast(`Table ${v} seated, ${t.g} guests`);
  },
  topen: (v) => {
    F.cur = v;
    syncCart();
    F.tsheet = null;
    ACT.go('f-bill');
  },
  tpay: (v) => {
    F.cur = v;
    syncCart();
    F.tsheet = null;
    F.pay.method = 'upi';
    ACT.go('f-pay');
  },
  tprint: (v) => {
    F.bills[v].printed = true;
    tableOf(v).st = 'bill';
    toast('Bill printed for table ' + v);
  },
  tserved: (v) => {
    tableOf(v).st = 'eat';
    toast('Table ' + v + ' marked served');
  },
  fcapfor: (v) => {
    F.cap.t = v;
    F.tsheet = null;
    ACT.go('f-captain');
  },
  lsel: (v) => {
    F.lsel = v;
  },
  lcap: (v) => {
    const [id, d] = delta(v),
      t = dr().find((x) => x.id === id);
    t.cap = Math.max(1, Math.min(12, t.cap + d));
    if (!t.r) {
      t.w = t.cap > 4 ? 210 : 140;
    }
  },
  lshape: (v) => {
    const t = dr().find((x) => x.id === F.lsel);
    if (!t) return;
    t.r = v === 'round' ? 1 : 0;
    if (v === 'round') {
      t.w = t.h = 100;
      t.cap = Math.min(t.cap, 6);
    } else if (v === 'long') {
      t.w = 210;
      t.h = 110;
    } else {
      t.w = 140;
      t.h = 110;
    }
    t.x = Math.min(t.x, FW - t.w);
    t.y = Math.min(t.y, FH - t.h);
  },
  lnudge: (v) => {
    const t = dr().find((x) => x.id === F.lsel);
    if (!t) return;
    const [dx, dy] = v.split('|').map(Number);
    t.x = Math.max(0, Math.min(FW - t.w, t.x + dx));
    t.y = Math.max(0, Math.min(FH - t.h, t.y + dy));
  },
  ladd: () => {
    const L = dr(),
      n = Math.max(...L.map((t) => +t.id.replace(/\D/g, '') || 0)) + 1;
    L.push({
      id: 'T' + n,
      cap: 4,
      g: 0,
      st: 'free',
      x: 340,
      y: 200,
      w: 140,
      h: 110,
    });
    F.lsel = 'T' + n;
    toast('Table T' + n + ' added. Drag it into place.');
  },
  ldel: (v) => {
    const L = dr(),
      t = L.find((x) => x.id === v);
    if (t && t.st !== 'free') {
      toast(`Table ${v} has guests now. Free it first.`);
      return;
    }
    F.draft = L.filter((x) => x.id !== v);
    F.lsel = null;
    toast('Table ' + v + ' removed');
  },
  lsave: () => {
    const L = dr();
    L.forEach((t) => {
      if (t.g > t.cap) t.g = t.cap;
    });
    F.tables = L.map((t) => Object.assign({}, t));
    F.draft = null;
    ACT.go('f-tables');
    toast('Layout saved');
  },
  lcancel: () => {
    F.draft = null;
    ACT.go('f-tables');
  },
  kst: (v) => {
    F.kst = v;
  },
  klane: (v) => {
    F.klane = v;
  },
  kitem: (v) => {
    const [id, i] = v.split('|').map(Number),
      t = F.kds.find((x) => x.id === id);
    t.done = t.done || [];
    const k = t.done.indexOf(i);
    if (k < 0) t.done.push(i);
    else t.done.splice(k, 1);
  },
  kstart: (v) => {
    const t = F.kds.find((x) => x.id === +v);
    t.lane = 'cook';
    toast(tkLabel(t) + ' is cooking');
  },
  kready: (v) => {
    const t = F.kds.find((x) => x.id === +v);
    t.lane = 'ready';
    t.min = 0;
    const tb = tableOf(t.at);
    if (tb && t.kind === 'table') tb.st = 'ready';
    if (t.kind === 'token') F.called = +t.at.slice(1);
    toast(
      tkLabel(t) +
        ' is ready' +
        (t.kind === 'token'
          ? '. Token called on the screen.'
          : '. Captain told.'),
    );
  },
  kdone: (v) => {
    const t = F.kds.find((x) => x.id === +v);
    F.kds = F.kds.filter((x) => x !== t);
    F.lastDone = t;
    const tb = tableOf(t.at);
    if (tb && tb.st === 'ready') tb.st = 'eat';
    toast(tkLabel(t) + ' picked up');
  },
  kcall: (v) => {
    const t = F.kds.find((x) => x.id === +v);
    F.called = +t.at.slice(1);
    toast('Calling token ' + F.called);
  },
  krecall: () => {
    if (!F.lastDone) {
      toast('Nothing to bring back');
      return;
    }
    F.lastDone.lane = 'ready';
    F.kds.push(F.lastDone);
    toast(tkLabel(F.lastDone) + ' is back in Ready');
    F.lastDone = null;
  },
  cisel: (v) => {
    F.ciSel = v || null;
    F.pin = '';
    F.ciDone = null;
  },
  cipin: (v) => {
    if (v === 'del') F.pin = F.pin.slice(0, -1);
    else if (v === 'clr') F.pin = '';
    else if (F.pin.length < 4) F.pin += v;
    if (F.pin.length === 4) {
      const p = F.staff.find((x) => x.id === F.ciSel);
      const act = p.in ? 'out' : 'in';
      p.in = act === 'in' ? NOW : null;
      F.ciDone = { n: p.n, action: act };
      F.pin = '';
    }
  },
  cireset: () => {
    F.ciSel = null;
    F.ciDone = null;
    F.ciQ = '';
  },
  capcat: (v) => {
    F.cap.cat = v;
  },
  capq2: (v) => {
    const [c, d] = delta(v);
    if (offOf(c)) return;
    const n = (F.cap.items[c] || 0) + d;
    if (n <= 0) delete F.cap.items[c];
    else F.cap.items[c] = n;
  },
  cappick: () => {
    F.cap.pick = true;
  },
  capt: (v) => {
    F.cap.t = v;
    F.cap.pick = false;
  },
  capsend: () => {
    const C = F.cap,
      t = tableOf(C.t),
      keep = F.cur;
    if (!F.bills[C.t]) {
      const g = t.g || F.seatN;
      t.g = g;
      newBill({ table: C.t });
      F.cur = keep;
      syncCart();
    }
    const b = F.bills[C.t];
    Object.entries(C.items).forEach(([c, n]) => {
      const l = b.cart.find((x) => x.id === c);
      if (l) l.qty += n;
      else b.cart.push(mkLine(c, n));
    });
    sendKot(b, 1);
    if (t.st === 'free' || t.st === 'order') t.st = 'eat';
    C.items = {};
    toast(
      `Sent to the kitchen as KOT ${F.kot - 1}, and added to table ${C.t}'s bill`,
    );
  },
  oneed: (v) => {
    const [k, i] = v.split('|'),
      n = F.needs.find((x) => x[0] === k),
      r = n[3][+i][1];
    if (r.startsWith('go:')) {
      ACT.go(r.slice(3));
      return;
    }
    F.needs = F.needs.filter((x) => x !== n);
    toast(r);
  },
  offtog: (v) => {
    if (offOf(v)) {
      S.g['off_' + v] = false;
      toast(MI(v).name + ' is back on');
    } else F.offAsk = v;
  },
  offset: (v) => {
    S.g['off_' + F.offAsk] = v;
    toast(MI(F.offAsk).name + ' marked sold out, ' + v.toLowerCase());
    F.offAsk = null;
  },
  offall: () => {
    Object.keys(S.g).forEach((k) => {
      if (k.startsWith('off_')) S.g[k] = false;
    });
    toast('Every dish is back on');
  },
  exusual: (v) => {
    const [t, a] = v.split('|');
    F.ex.cat = t;
    F.ex.amt = a;
  },
  exnum: (v) => {
    let s = F.ex.amt;
    if (v === 'del') s = s.slice(0, -1);
    else if (s.length < 6) s = (s + v).replace(/^0+/, '');
    F.ex.amt = s;
  },
  excat: (v) => {
    F.ex.cat = v;
  },
  exby: (v) => {
    F.ex.by = v;
  },
  exphoto: () => {
    F.ex.photo = !F.ex.photo;
  },
  exsave: () => {
    const a = +F.ex.amt;
    if (!a) return;
    F.exp.unshift({ t: F.ex.cat, amt: a, by: F.ex.by, at: NOW, who: 'Ravi K' });
    toast(`Saved ${money(a)} for ${F.ex.cat}`);
    F.ex = { amt: '', cat: 'Milk', by: 'Cash', photo: false };
  },
  fsvc: (v) => {
    F.svc = v;
    const b = curBill();
    if (!b || !visBill(b)) {
      const tk = vBills()[0];
      if (tk) {
        F.cur = tk.id;
        syncCart();
      } else newBill();
    }
    toast('Service style set to ' + svcOpts().toLowerCase());
  },
  fsetsw: (v) => {
    F.set[v] = !F.set[v];
  },
});
Object.assign(INP, {
  fq: (el) => {
    F.q = el.value;
  },
  ciq: (el) => {
    F.ciQ = el.value;
  },
  capq: (el) => {
    F.cap.q = el.value;
  },
  offq: (el) => {
    F.offQ = el.value;
  },
  lname: (el) => {
    const t = dr().find((x) => x.id === F.lsel),
      v = el.value.trim().toUpperCase();
    if (!t || !v || dr().some((x) => x !== t && x.id === v)) return true;
    if (F.bills[t.id]) return true;
    t.id = v;
    F.lsel = v;
  },
  toks: (el) => {
    F.set.tokStart = el.value.replace(/\D/g, '');
    return true;
  },
});
CMDS.unshift(
  ['Every day', 'Billing', 'Search by name or code', 'f-bill'],
  ['Every day', 'Take payment', 'Cash, UPI, card or split', 'f-pay'],
  ['Every day', 'Tables and floor plan', 'Seats per table', 'f-tables'],
  ['Every day', 'Floor plan editor', 'Move tables, set seats', 'f-layout'],
  ['Every day', 'Kitchen', 'Three lanes', 'f-kitchen'],
  ['Every day', 'Staff check-in', 'Search name or staff ID', 'f-checkin'],
  ['Every day', 'Captain order', 'Phone', 'f-captain'],
  ['Every day', 'Owner, today', 'Phone', 'f-owner'],
  ['Every day', 'Sold out items', 'Phone', 'f-soldout'],
  ['Every day', 'Add expense', 'Phone', 'f-expense'],
  ['Every day', 'Service style', 'Tables, counter or both', 'f-service'],
  ['Every day', 'Token screen', 'For customers', 'f-tokens'],
);

/* ---------- keyboard, dragging, resize ---------- */
document.addEventListener('keydown', (e) => {
  if (S.cmd || S.dlg || F.nb) return;
  const tg = e.target,
    typing = tg && /^(input|textarea|select)$/i.test(tg.tagName);
  const run = (a, v) => {
    e.preventDefault();
    ACT[a](v);
    render();
  };
  if (S.scr === 'f-bill') {
    if (e.key === 'F1') return run('fnew');
    if (e.key === 'F2') return run('fpaywith', 'upi');
    if (e.key === 'F3') return run('fpaywith', 'cash');
    if (typing && tg.dataset.in === 'fq') {
      if (e.key === 'Enter') {
        const r = fsearch(F.q).find((m) => !offOf(m.code));
        if (r) run('fadd', r.code);
      } else if (e.key === 'Escape') {
        F.q = '';
        render();
      }
      return;
    }
    if (!typing && e.key === '/') {
      e.preventDefault();
      const n = root.querySelector('[data-in="fq"]');
      if (n) n.focus();
      return;
    }
    if (!typing && /^[0-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey)
      return run('fadd', QK[(+e.key + 9) % 10]);
  }
  if (S.scr === 'f-tables') {
    if (typing && tg.dataset.in === 'tq' && e.key === 'Enter') {
      const t = F.tables.find(tMatch);
      if (t) {
        e.preventDefault();
        ACT.tsel(t.id);
        render();
      }
      return;
    }
    if (!typing && e.key === '/') {
      e.preventDefault();
      const n = root.querySelector('[data-in="tq"]');
      if (n) n.focus();
      return;
    }
  }
  if (S.scr === 'f-pay' && !typing) {
    if (/^[0-9]$/.test(e.key)) return run('fnum', e.key);
    if (e.key === 'Backspace') return run('fnum', 'del');
    if (e.key === 'Enter') {
      const b = root.querySelector('[data-a="fpaid"]');
      if (b && !b.disabled) return run('fpaid');
    }
  }
  if (S.scr === 'f-checkin' && !typing && F.ciSel && !F.ciDone) {
    if (/^[0-9]$/.test(e.key)) return run('cipin', e.key);
    if (e.key === 'Backspace') return run('cipin', 'del');
  }
});
let drag = null;
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('[data-drag]');
  if (!el || S.scr !== 'f-layout') return;
  const fl = el.closest('[data-floor]'),
    r = fl.getBoundingClientRect(),
    t = dr().find((x) => x.id === el.dataset.drag);
  drag = {
    el,
    t,
    r,
    sx: e.clientX,
    sy: e.clientY,
    ox: t.x,
    oy: t.y,
    moved: false,
  };
  el.setPointerCapture && el.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const { el, t, r } = drag,
    k = FW / r.width;
  const dx = (e.clientX - drag.sx) * k,
    dy = (e.clientY - drag.sy) * k;
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
  t.x = Math.round(Math.max(0, Math.min(FW - t.w, drag.ox + dx)) / 5) * 5;
  t.y = Math.round(Math.max(0, Math.min(FH - t.h, drag.oy + dy)) / 5) * 5;
  el.style.left = (t.x / FW) * 100 + '%';
  el.style.top = (t.y / FH) * 100 + '%';
  el.classList.add('dragging');
});
document.addEventListener('pointerup', () => {
  if (!drag) return;
  const d = drag;
  drag = null;
  F.lsel = d.t.id;
  if (d.moved) render();
});
let wasN = NARROW();
window.addEventListener('resize', () => {
  const n = NARROW();
  if (n !== wasN) {
    wasN = n;
    F.sheet = false;
    F.tsheet = null;
    render();
  }
});

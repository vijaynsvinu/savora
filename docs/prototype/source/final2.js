/* ---------- round 2: app menu, new bill, designers, flows ---------- */
Object.assign(P, {
  chev: 'M9 6l6 6-6 6',
  flow: 'M6 3v6M6 15v6M18 9v6M6 9a3 3 0 1 0 0 6M18 9a3 3 0 1 0 0-6M18 15a3 3 0 1 0 0 6M9 12h6',
  bike: 'M5 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM5 15l4-7h5l3 7M12 8l-2-3h-2',
  token: 'M4 6h16v12H4zM8 10h8M8 14h5',
  layout: 'M4 4h16v16H4zM4 9h16M9 9v11',
  doc: 'M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h4',
});
const NAVT = [
  [
    'bill',
    'Billing',
    'bill',
    () => [
      ['f-bill', 'Counter'],
      F.svc !== 'counter' && ['f-tables', 'Tables'],
      ['bill-today', 'Bills today'],
      ['common-close', 'Day close'],
    ],
  ],
  [
    'kitchen',
    'Kitchen',
    'kitchen',
    () => [
      ['f-kitchen', 'Kitchen screen'],
      F.svc !== 'table' && ['f-tokens', 'Token screen'],
    ],
  ],
  [
    'menu',
    'Menu',
    'menu',
    () => [
      ['menu-items', 'Items'],
      ['menu-combos', 'Combos'],
    ],
  ],
  [
    'inv',
    'Stock',
    'stock',
    () => [
      ['inv-stock', 'Stock'],
      ['inv-purchases', 'Purchases'],
      ['inv-suppliers', 'Suppliers'],
      ['inv-count', 'Count and wastage'],
      ['inv-reorder', 'Reorder and costing'],
    ],
  ],
  [
    'staff',
    'Staff',
    'staff',
    () => [
      ['staff-team', 'Team'],
      ['staff-roles', 'Roles'],
      ['staff-roster', 'Shifts and roster'],
      ['staff-attendance', 'Attendance'],
      ['f-checkin', 'Check-in kiosk'],
      ['staff-leave', 'Leave and advances'],
      ['staff-payroll', 'Payroll'],
    ],
  ],
  [
    'rep',
    'Reports',
    'rep',
    () => [
      ['rep-dash', 'Dashboard'],
      ['rep-sales', 'Sales'],
      ['rep-exp', 'Expenses'],
      ['rep-cash', 'Cash book'],
      ['rep-gst', 'GST'],
      ['rep-pnl', 'Profit and loss'],
    ],
  ],
  [
    'set',
    'Settings',
    'set',
    () => [
      ['set-business', 'Business and tax'],
      ['f-service', 'Service style'],
      F.svc !== 'counter' && ['f-layout', 'Floor plan'],
      ['f-billdesign', 'Bill design'],
      ['f-payslipdesign', 'Payslip design'],
      ['set-numbering', 'Numbering'],
      ['set-printers', 'Printers'],
      ['set-devices', 'Devices'],
      ['set-rules', 'Staff and kitchen rules'],
      ['set-theme', 'Theme and colours'],
      ['set-backups', 'Backups'],
      ['set-updates', 'Updates'],
    ],
  ],
];
const navItems = (k) => NAVT.find((x) => x[0] === k)[3]().filter(Boolean);
const PARENT = {
  'f-pay': 'f-bill',
  'bill-counter': 'f-bill',
  'bill-dialogs': 'f-bill',
  'bill-tables': 'f-tables',
  'kitchen-display': 'f-kitchen',
  'common-token': 'f-tokens',
  'menu-editor': 'menu-items',
  'menu-combo-editor': 'menu-combos',
  'menu-picker': 'menu-combos',
  'inv-material': 'inv-stock',
  'staff-profile': 'staff-team',
  'staff-payslip': 'staff-payroll',
  'staff-kiosk': 'f-checkin',
  'rep-recurring': 'rep-exp',
  'rep-inv': 'rep-dash',
  'rep-staff': 'rep-dash',
  'set-bill': 'f-billdesign',
  'common-prints': 'bill-today',
  'common-notif': 'f-bill',
  'common-search': 'f-bill',
  'common-states': 'f-bill',
};
const PROTO = [
  'all',
  'p-flows',
  'f-captain',
  'f-owner',
  'f-soldout',
  'f-expense',
];
function navOf(id) {
  if (
    PROTO.includes(id) ||
    id.endsWith('-phone') ||
    (byId(id) && byId(id).kind === 'phone')
  )
    return ['proto', ['all', 'p-flows'].includes(id) ? 'all' : 'phone'];
  const look = (x) => NAVT.find(([k]) => navItems(k).some((i) => i[0] === x));
  let m = look(id);
  if (m) return [m[0], id];
  const p = PARENT[id];
  if (p && (m = look(p))) return [m[0], p];
  const s = byId(id);
  return [s ? s.mod : 'bill', null];
}
const isOpen = (k) =>
  k in (S.nopen || {}) ? S.nopen[k] : navOf(S.scr)[0] === k;
function sidebar() {
  const [cm, ci] = navOf(S.scr),
    nk = F.kds.filter((t) => t.lane === 'new' && visTk(t)).length;
  const badge = {
    'f-bill': vBills().length,
    'f-tables': F.tables.filter((t) => t.st !== 'free').length,
    'f-kitchen': nk,
  };
  const sec = ([k, l, icon]) => {
    const items = navItems(k),
      open = isOpen(k),
      one = items.length === 1;
    return `<div class="nsec ${open && !one ? 'open' : ''} ${cm === k ? 'act' : ''}"><button class="nhead" ${one ? `data-a="go" data-v="${items[0][0]}"` : `data-a="nhead" data-v="${k}" aria-expanded="${open}"`}>${ic(icon)}<span>${l}</span>${k === 'kitchen' && nk ? `<span class="nbadge k">${nk}</span>` : k === 'bill' ? `<span class="nbadge dsk">${vBills().length}</span>` : ''}${one ? '' : `<span class="chev">${ic('chev')}</span>`}</button>
    ${one ? '' : `<div class="nsub">${items.map(([id, il]) => `<button class="nitem ${ci === id ? 'on' : ''}" ${ci === id ? 'aria-current="page"' : ''} data-a="go" data-v="${id}"><span>${il}</span>${badge[id] ? `<span class="nbadge ${id === 'f-kitchen' ? 'k' : ''}">${badge[id]}</span>` : ''}</button>`).join('')}</div>`}</div>`;
  };
  return `<aside class="side fside ${S.drawer ? 'open' : ''}" aria-label="Main menu">
  <div class="brand"><div class="logo">R</div><div style="min-width:0;flex:1"><b>[Restaurant name]</b><small>[Branch name] · Counter 1</small></div><button class="iconbtn sclose" data-a="drawer" aria-label="Close menu">${ic('close')}</button></div>
  <nav class="nlist">${NAVT.map(sec).join('')}</nav>
  <div class="proto"><div class="plabel">Prototype only</div><button class="nitem ${ci === 'phone' ? 'on' : ''}" data-a="go" data-v="f-captain">${ic('phone')}<span>Phone app</span></button><button class="nitem ${ci === 'all' ? 'on' : ''}" data-a="go" data-v="all">${ic('flow')}<span>All screens and flows</span></button></div>
  <div class="foot"><div class="avatar">RK</div><div style="flex:1;min-width:0"><b style="display:block;font-size:13px">Ravi Kumar</b><small class="muted">Cashier · Shift 2 · ${inCount()} staff in</small></div><button class="iconbtn" data-a="go" data-v="common-signin" aria-label="Sign out">${ic('lock')}</button></div>
  </aside>`;
}
function topbar(title, sub, head) {
  head = head || {};
  const unread = NOTES.filter((n) => !S.read[n[0]]).length,
    [cm, ci] = navOf(S.scr),
    mod = NAVT.find((x) => x[0] === cm),
    par = PARENT[S.scr];
  const parL =
    par && mod ? (navItems(cm).find((i) => i[0] === par) || [])[1] : '';
  const crumb =
    cm === 'proto'
      ? 'Prototype only'
      : mod
        ? mod[1] + (parL && ci !== S.scr ? ` › ${parL}` : '')
        : '';
  return `<header class="top ftop">
  <button class="iconbtn burger" data-a="drawer" aria-label="Open menu">${ic('burger')}</button>
  <div class="ttl">${crumb ? (par && ci !== S.scr ? `<button class="crumb" data-a="go" data-v="${par}">${ic('back')}${crumb}</button>` : `<small class="crumb">${crumb}</small>`) : ''}<h1>${title}</h1></div>
  ${head.search || ''}
  <div class="grow"></div><div class="row hide-s hx" style="gap:4px">${head.extra || ''}</div>${head.primary ? `<span class="hp">${head.primary}</span>` : ''}
  <button class="iconbtn hide-xs" data-a="cmd" aria-label="Search everything">${ic('search')}</button>
  <button class="iconbtn hide-xs" data-a="quick" aria-label="Theme colour">${ic('palette')}</button>
  <button class="iconbtn" data-a="dark" aria-label="${isDark() ? 'Switch to light' : 'Switch to dark'}">${ic(isDark() ? 'sun' : 'moon')}</button>
  <button class="iconbtn" data-a="notif" aria-label="Notifications">${ic('bell')}${unread ? '<span class="dot"></span>' : ''}</button>
  </header>`;
}
function bottomnav() {
  const [cm, ci] = navOf(S.scr);
  const items = [
    ['bill', 'Billing', 'f-bill'],
    F.svc !== 'counter'
      ? ['grid', 'Tables', 'f-tables']
      : ['tv', 'Tokens', 'f-tokens'],
    ['kitchen', 'Kitchen', 'f-kitchen'],
    ['rep', 'Reports', 'rep-dash'],
  ];
  return `<nav class="bottomnav" aria-label="Main">${items.map(([k, l, id]) => `<button class="${ci === id || (id === 'rep-dash' && cm === 'rep') ? 'on' : ''}" data-a="go" data-v="${id}">${ic(k)}${l}</button>`).join('')}<button data-a="drawer">${ic('burger')}More</button></nav>`;
}
function shell() {
  let body,
    title,
    head = null;
  const s = byId(S.scr),
    [cm, ci] = navOf(S.scr);
  if (S.scr === 'all') {
    title = 'All screens and flows';
    body = allScreens();
  } else if (S.scr.endsWith('-phone') && !s) {
    const m = S.scr.slice(0, -6);
    title = MODS.find((x) => x[0] === m)[1] + ', phone screens';
    body = m === 'set' ? setFrame(phoneView(m)) : phoneView(m);
  } else {
    const item =
      ci && NAVT.find((x) => x[0] === cm)
        ? (navItems(cm).find((i) => i[0] === S.scr) || [])[1]
        : '';
    title = item || s.title || s.name;
    head = s.head ? s.head() : null;
    body = s.render();
  }
  const ph = S.scr.endsWith('-phone') || (s && s.stage);
  return `<div class="app ${ph ? 'on-ph' : ''}">${sidebar()}${S.drawer ? '<div class="scrim" style="z-index:66" data-a="drawer"></div>' : ''}
  <div class="main ${S.scr === 'bill-counter' || (s && s.mcart && NARROW()) ? 'with-mcart' : ''} ${ph ? 'on-ph' : ''}">${topbar(title, '', head)}${body}</div></div>${bottomnav()}`;
}
const pbanner = () =>
  `<div class="pbanner">${ic('flow')}<span><b>Only in this prototype.</b> The real app will not have this page. It lists every screen, and the flows to hand to whoever builds the app.</span></div>`;
const ptabs = (cur) =>
  seg('go', cur, [
    ['all', 'Screens'],
    ['p-flows', 'Flows'],
  ]);
function allScreens() {
  const scrBtn = (id, l, k) =>
    `<button class="scrbtn" data-a="go" data-v="${id}">${ic(k)}<span><b>${l}</b><small class="muted">${id}</small></span></button>`;
  const detail = (m) =>
    SCREENS.filter(
      (x) =>
        x.mod === m &&
        x.kind === 'desk' &&
        !x.full &&
        !NAVT.some(([k]) => navItems(k).some((i) => i[0] === x.id)) &&
        x.id !== 'set-phone' &&
        !PROTO.includes(x.id),
    );
  return `<div class="content">${pbanner()}${ptabs('all')}
  ${NAVT.map(([k, l, icn]) =>
    fc(
      `${fh(l, '', 'In the app menu')}<div class="scrgrid">${navItems(k)
        .map(([id, il]) =>
          scrBtn(id, il, byId(id) && byId(id).full ? 'tv' : icn),
        )
        .join('')}</div>${
        detail(k).length
          ? `<small class="t2" style="font-weight:600">Opened from inside these screens</small><div class="scrgrid">${detail(
              k,
            )
              .map((x) => scrBtn(x.id, x.tab || x.name, 'doc'))
              .join('')}</div>`
          : ''
      }`,
      'pad col',
    ),
  ).join('')}
  ${fc(
    `${fh('Phone app', '', 'For captains, the owner and the kitchen')}<div class="scrgrid">${['f-captain', 'f-owner', 'f-soldout', 'f-expense'].map((id) => scrBtn(id, byId(id).title, 'phone')).join('')}${MODS.map(
      ([m]) => modScreens(m, 'phone'),
    )
      .flat()
      .map(
        (x) =>
          `<button class="scrbtn" data-a="ph" data-v="${x.mod}|${x.id}">${ic('phone')}<span><b>${x.name}</b><small class="muted">${x.id}</small></span></button>`,
      )
      .join('')}</div>`,
    'pad col',
  )}
  ${fc(
    `${fh('Full screen', '', 'Open on their own device or screen')}<div class="scrgrid">${SCREENS.filter(
      (x) => x.full,
    )
      .map((x) => scrBtn(x.id, x.title || x.name, 'tv'))
      .join('')}</div>`,
    'pad col',
  )}</div>`;
}

/* ---------- new bill ---------- */
const nbTypes = () =>
  [
    F.svc !== 'counter' && ['table', 'Table', 'Guests sit at a table', 'grid'],
    F.svc !== 'table' && ['token', 'Token', 'Eat here, pay first', 'token'],
    ['parcel', 'Parcel', 'Takeaway, packed', 'bag'],
    ['delivery', 'Delivery', 'Phone or online order', 'bike'],
  ].filter(Boolean);
function nbDialog() {
  const N = F.nb;
  if (!N) return '';
  const q = (N.q || '').trim().toLowerCase(),
    list = F.tables
      .filter((t) => !q || t.id.toLowerCase().includes(q))
      .sort((a, b) => (a.st !== 'free') - (b.st !== 'free'));
  const sel = N.t && tableOf(N.t),
    busy = sel && F.bills[sel.id];
  const det =
    N.type === 'table'
      ? `<label class="search fsearch">${ic('search')}<input data-in="nbq" data-key="nbq" value="${esc(N.q || '')}" placeholder="Find a table, like T3" aria-label="Find a table" autocomplete="off"></label>
      <div class="nbt">${list.map((t) => `<button class="st-${t.st} ${N.t === t.id ? 'on' : ''}" data-a="nbt" data-v="${t.id}"><b>${t.id}</b><small>${t.st === 'free' ? t.cap + ' seats' : TST[t.st][0]}</small></button>`).join('') || '<div class="empty">No table matches.</div>'}</div>
      ${sel ? (busy ? `<div class="note">${ic('bill')}<span>${sel.id} already has a bill, ${money(ftot(busy).total)}. Starting will open that bill.</span></div>` : `<div class="row"><span style="flex:1"><b>Guests at ${sel.id}</b><small class="muted" style="display:block">${sel.cap} seats</small></span>${step('nbg', 'g', N.g, 'guest')}</div>`) : '<small class="muted">Pick a table to start its bill.</small>'}`
      : N.type === 'delivery'
        ? `<label class="lab">Customer phone<input class="field" placeholder="[Phone number]" inputmode="tel"></label><label class="lab">Name<input class="field" placeholder="Customer name"></label><label class="lab">Address<textarea class="field" placeholder="House, street, area"></textarea></label><div class="row"><span style="flex:1">Add delivery charge ₹30</span>${sw(N.fee, 'nbfee', '', 'Delivery charge')}</div>`
        : `<div class="nbbig"><small class="t2">${N.type === 'parcel' ? 'Parcel, token' : 'Next token'}</small><b>${F.token}</b><small class="muted">${N.type === 'parcel' ? 'Packed to take away. ' : ''}Goes to the kitchen once paid.</small></div>${N.type === 'parcel' ? `<label class="lab">Customer phone, if they want the bill on WhatsApp<input class="field" placeholder="[Phone number]" inputmode="tel"></label>` : ''}`;
  const can = N.type !== 'table' || N.t;
  const label =
    N.type === 'table'
      ? sel
        ? busy
          ? `Open ${sel.id}'s bill`
          : `Start bill for ${sel.id}`
        : 'Pick a table'
      : N.type === 'delivery'
        ? 'Start delivery bill'
        : `Start token ${F.token}`;
  return `<div class="scrim nbs" data-a="fscrim"><div class="dialog nbd" role="dialog" aria-label="New bill"><div class="dh"><h2>New bill</h2><button class="iconbtn" data-a="fsclose" aria-label="Close">${ic('close')}</button></div>
  <div class="db"><div class="nbtypes">${nbTypes()
    .map(
      ([k, l, d, i]) =>
        `<button class="nbty ${N.type === k ? 'on' : ''}" data-a="nbtype" data-v="${k}">${ic(i)}<b>${l}</b><small>${d}</small></button>`,
    )
    .join('')}</div><div class="col" style="gap:12px">${det}</div></div>
  <div class="df"><button class="btn" data-a="fsclose">Cancel</button>${blk(label + ' <kbd class="kbd kinv">Enter</kbd>', 'nbstart', '', '', { dis: !can })}</div></div></div>`;
}

/* ---------- design editors ---------- */
const BD = {
  bill: {
    blocks: [
      ['logo', 'Logo', 1],
      ['head', 'Name and address', 1],
      ['ids', 'GSTIN and FSSAI', 1],
      ['info', 'Bill number, date, table', 1],
      ['cust', 'Customer', 0],
      ['items', 'Items', 1],
      ['tax', 'Tax', 1],
      ['total', 'Total', 1],
      ['words', 'Amount in words', 0],
      ['pay', 'Paid by', 1],
      ['qr', 'UPI QR code', 1],
      ['note', 'Thank you note', 1],
    ],
    presets: {
      Simple: {
        on: ['head', 'info', 'items', 'total', 'pay', 'note'],
        paper: '80 mm',
      },
      'Detailed GST': {
        on: [
          'logo',
          'head',
          'ids',
          'info',
          'cust',
          'items',
          'tax',
          'total',
          'words',
          'pay',
          'qr',
          'note',
        ],
        paper: '80 mm',
      },
      'Compact 58 mm': {
        on: ['head', 'ids', 'info', 'items', 'tax', 'total', 'note'],
        paper: '58 mm',
      },
    },
    papers: ['58 mm', '80 mm', 'A4'],
    o: {
      align: 'Centre',
      rate: true,
      hsn: false,
      notes: true,
      taxsplit: true,
      qrpaid: true,
      captain: true,
      note: 'Thank you, visit again',
      logo: 'Small',
    },
  },
  slip: {
    blocks: [
      ['logo', 'Logo and business name', 1],
      ['emp', 'Employee details', 1],
      ['period', 'Pay period and days', 1],
      ['att', 'Attendance summary', 1],
      ['earn', 'Earnings', 1],
      ['ded', 'Deductions', 1],
      ['adv', 'Advance recovered', 1],
      ['net', 'Net pay', 1],
      ['words', 'Net pay in words', 1],
      ['leave', 'Leave balance', 0],
      ['sign', 'Signature lines', 1],
      ['note', 'Footer note', 0],
    ],
    presets: {
      Simple: {
        on: ['logo', 'emp', 'period', 'earn', 'ded', 'net', 'sign'],
        paper: 'A4',
      },
      Detailed: {
        on: [
          'logo',
          'emp',
          'period',
          'att',
          'earn',
          'ded',
          'adv',
          'net',
          'words',
          'leave',
          'sign',
          'note',
        ],
        paper: 'A4',
      },
      'For WhatsApp': {
        on: ['logo', 'emp', 'period', 'earn', 'ded', 'adv', 'net', 'words'],
        paper: 'Phone',
      },
    },
    papers: ['A4', 'A5', 'Phone'],
    o: {
      id: true,
      join: true,
      ot: true,
      netbox: 'Box',
      note: 'This payslip is made by the computer.',
      att: 'Numbers',
    },
  },
};
F.dz = {
  bill: {
    preset: 'Detailed GST',
    paper: '80 mm',
    size: 'Normal',
    blocks: BD.bill.blocks.map((b) => b.slice()),
    sel: 'items',
    o: Object.assign({}, BD.bill.o),
    view: 'edit',
  },
  slip: {
    preset: 'Detailed',
    paper: 'A4',
    size: 'Normal',
    blocks: BD.slip.blocks.map((b) => b.slice()),
    sel: 'earn',
    o: Object.assign({}, BD.slip.o),
    view: 'edit',
  },
};
const pblk = (kind, z, k, html) =>
  `<div class="pblk ${z.sel === k ? 'sel' : ''}" data-a="dzpick" data-v="${kind}|${k}" title="Change this section">${html}</div>`;
const on = (z, k) => (z.blocks.find((b) => b[0] === k) || [])[2];
const swRow = (kind, k, l, sub) =>
  `<div class="row orow2"><span style="flex:1;min-width:0">${l}${sub ? `<small class="muted" style="display:block">${sub}</small>` : ''}</span>${sw(!!F.dz[kind].o[k], 'dzo', `${kind}|${k}`, l)}</div>`;
const segRow = (kind, k, l, opts) =>
  `<div class="col" style="gap:6px"><b style="font-size:13px">${l}</b>${seg(
    'dzs',
    `${kind}|${k}|${F.dz[kind].o[k]}`,
    opts.map((x) => [`${kind}|${k}|${x}`, x]),
  )}</div>`;
const txtRow = (kind, k, l) =>
  `<label class="lab">${l}<input class="field" data-in="dzt" data-v="${kind}|${k}" data-key="dzt-${kind}-${k}" value="${esc(F.dz[kind].o[k])}"></label>`;
function blockOpts(kind, k) {
  const m = {
    bill: {
      head: () => segRow(kind, 'align', 'Line up', ['Left', 'Centre']),
      logo: () => segRow(kind, 'logo', 'Logo size', ['Small', 'Large']),
      info: () => swRow(kind, 'captain', 'Show captain or cashier name'),
      items: () =>
        swRow(kind, 'rate', 'Show rate per item') +
        swRow(kind, 'hsn', 'Show HSN code', 'Some customers ask for it') +
        swRow(kind, 'notes', 'Show item notes', 'Like less spicy'),
      tax: () =>
        swRow(kind, 'taxsplit', 'Show CGST and SGST on separate lines'),
      qr: () =>
        swRow(kind, 'qrpaid', 'Only print the QR when the bill is not paid'),
      note: () => txtRow(kind, 'note', 'Thank you note'),
    },
    slip: {
      emp: () =>
        swRow(kind, 'id', 'Show staff ID') +
        swRow(kind, 'join', 'Show joining date'),
      att: () =>
        segRow(kind, 'att', 'Show attendance as', [
          'Numbers',
          'Calendar strip',
        ]),
      earn: () => swRow(kind, 'ot', 'Show overtime line'),
      net: () => segRow(kind, 'netbox', 'Net pay style', ['Box', 'Plain']),
      note: () => txtRow(kind, 'note', 'Footer note'),
    },
  }[kind][k];
  return m
    ? m()
    : '<small class="muted">This section has no other options.</small>';
}
function billPreview(z) {
  const o = z.o,
    w = z.paper,
    al = o.align === 'Left' ? 'left' : 'center',
    items = [
      ['Chicken Biryani', 'CB', '996331', 1, 220, 'Less spicy'],
      ['Masala Dosa', 'MD', '996331', 2, 90, ''],
      ['Filter Coffee', 'FC', '996331', 2, 30, ''],
    ];
  const sub = 460,
    gst = 23,
    row = (a, b, c = '') =>
      `<div class="rl2 ${c}"><span>${a}</span><span>${b}</span></div>`;
  const B = {
    logo: () =>
      `<div class="rc"><div class="rlogo" style="${o.logo === 'Large' ? 'width:48px;height:48px;font-size:20px' : ''}">R</div></div>`,
    head: () =>
      `<div class="rc" style="text-align:${al};align-items:${al === 'left' ? 'flex-start' : 'center'}"><b>[Restaurant name]</b><div>[Street address], [City]</div><div>Phone [Phone number]</div></div>`,
    ids: () =>
      `<div class="rc"><div>GSTIN [GSTIN]</div><div>FSSAI [FSSAI number]</div><b style="margin-top:4px">TAX INVOICE</b></div>`,
    info: () =>
      `<div class="rdash"></div>${row('Bill A-1050', '19 Dec, 12:41 PM')}${row('Table T4 · 3 guests', o.captain ? 'Divya N' : '')}`,
    cust: () => row('Customer', 'Arjun K'),
    items: () =>
      `<div class="rdash"></div><div class="rl2" style="font-weight:700"><span style="flex:1">Item</span><span style="width:26px;text-align:right">Qty</span>${o.rate ? '<span style="width:48px;text-align:right">Rate</span>' : ''}<span style="width:58px;text-align:right">Amount</span></div>${items.map(([n, c, h, q, r, nt]) => `<div class="rl2"><span style="flex:1">${n}${o.hsn ? `<br><small>HSN ${h}</small>` : ''}${o.notes && nt ? `<br><small>${nt}</small>` : ''}</span><span style="width:26px;text-align:right">${q}</span>${o.rate ? `<span style="width:48px;text-align:right">${r}</span>` : ''}<span style="width:58px;text-align:right">${(q * r).toFixed(2)}</span></div>`).join('')}<div class="rdash"></div>${row('Subtotal', sub.toFixed(2))}`,
    tax: () =>
      o.taxsplit
        ? row('CGST 2.5%', '11.50') + row('SGST 2.5%', '11.50')
        : row('GST 5%', gst.toFixed(2)),
    total: () => row('TOTAL', '₹483.00', 'rbig'),
    words: () => `<div>Rupees four hundred eighty three only</div>`,
    pay: () => row('Paid by', 'UPI'),
    qr: () =>
      `<div class="rc">${typeof qr === 'function' ? qr(z.paper === '58 mm' ? 76 : 92) : ''}<div>${o.qrpaid ? 'Shows only on unpaid bills' : 'Scan to pay by UPI'}</div></div>`,
    note: () => `<div class="rc" style="margin-top:6px">${esc(o.note)}</div>`,
  };
  const fs = { Small: '11px', Normal: '', Large: '14px' }[z.size];
  return `<div class="receipt ${w === '58 mm' ? 'r58' : ''} ${w === 'A4' ? 'ra4' : ''}" style="${fs ? 'font-size:' + fs : ''}">${z.blocks
    .filter((b) => b[2])
    .map((b) => pblk('bill', z, b[0], B[b[0]]()))
    .join('')}</div>`;
}
function slipPreview(z) {
  const o = z.o,
    row = (a, b, c = '') =>
      `<div class="psr ${c}"><span>${a}</span><b>${b}</b></div>`;
  const earn = [
      ['Basic pay', 14000],
      ['Food allowance', 1500],
    ].concat(o.ot ? [['Overtime, 8 hours', 1200]] : []),
    et = earn.reduce((a, x) => a + x[1], 0),
    ded = [['Absent, 2 days', 1040]],
    dt = 1040,
    adv = on(z, 'adv') ? 2000 : 0,
    net = et - dt - adv;
  const B = {
    logo: () =>
      `<div class="psh"><div class="rlogo">R</div><div><b style="font-size:1.15em">[Restaurant name]</b><div class="pmuted">[Street address], [City]</div></div><span style="margin-left:auto;text-align:right"><b>PAYSLIP</b><div class="pmuted">December 2026</div></span></div>`,
    emp: () =>
      `<div class="pgrid">${row('Name', 'Lakshmi P')}${row('Role', 'Cook')}${o.id ? row('Staff ID', 'S105') : ''}${o.join ? row('Joined', '4 Mar 2024') : ''}</div>`,
    period: () =>
      `<div class="pgrid">${row('Pay period', '1 to 31 Dec')}${row('Days worked', '27 of 29')}</div>`,
    att: () =>
      o.att === 'Numbers'
        ? `<div class="pgrid">${row('Present', '27')}${row('Absent', '2')}${row('Late', '3')}${row('Weekly off', '2')}</div>`
        : `<div class="pstrip">${Array.from({ length: 31 }, (_, i) => `<i class="${[6, 13].includes(i) ? 'a' : [3, 20, 27].includes(i) ? 'o' : ''}"></i>`).join('')}</div><div class="pmuted" style="font-size:.85em">Filled: present · Red: absent · Grey: weekly off</div>`,
    earn: () =>
      `<div class="ptbl"><div class="psr ph"><span>Earnings</span><b>₹</b></div>${earn.map(([a, b]) => row(a, b.toLocaleString('en-IN'))).join('')}${row('Total earnings', et.toLocaleString('en-IN'), 'pt')}</div>`,
    ded: () =>
      `<div class="ptbl"><div class="psr ph"><span>Deductions</span><b>₹</b></div>${ded.map(([a, b]) => row(a, b.toLocaleString('en-IN'))).join('')}${row('Total deductions', dt.toLocaleString('en-IN'), 'pt')}</div>`,
    adv: () =>
      `<div class="ptbl">${row('Advance recovered (₹2,000 left to pay)', '2,000')}</div>`,
    net: () =>
      `<div class="pnet ${o.netbox === 'Box' ? 'box' : ''}"><span>Net pay</span><b>₹${net.toLocaleString('en-IN')}</b></div>`,
    words: () =>
      `<div class="pmuted">Rupees ${{ 13660: 'thirteen thousand six hundred sixty', 12460: 'twelve thousand four hundred sixty', 14460: 'fourteen thousand four hundred sixty', 15660: 'fifteen thousand six hundred sixty' }[net] || net} only</div>`,
    leave: () =>
      `<div class="pgrid">${row('Leave left', '6 days')}${row('Advance left', '₹2,000')}</div>`,
    sign: () =>
      `<div class="psign"><span>Employee</span><span>For [Restaurant name]</span></div>`,
    note: () =>
      `<div class="pmuted" style="text-align:center">${esc(o.note)}</div>`,
  };
  const fs = { Small: '11px', Normal: '13px', Large: '15px' }[z.size];
  return `<div class="slip ${z.paper === 'A5' ? 'a5' : z.paper === 'Phone' ? 'phn' : ''}" style="font-size:${fs}">${z.blocks
    .filter((b) => b[2])
    .map((b) => pblk('slip', z, b[0], B[b[0]]()))
    .join('')}</div>`;
}
function designer(kind) {
  const z = F.dz[kind],
    D = BD[kind],
    selB = z.blocks.find((b) => b[0] === z.sel);
  const controls = `${fc(
    `${fh('Start from a ready layout')}<div class="presetrow">${Object.keys(
      D.presets,
    )
      .map(
        (p) =>
          `<button class="pill ${z.preset === p ? 'on' : ''}" data-a="dzp" data-v="${kind}|${p}">${p}</button>`,
      )
      .join('')}</div>
    <div class="g2s"><div class="col" style="gap:6px"><b style="font-size:13px">Paper</b>${seg(
      'dzpaper',
      `${kind}|${z.paper}`,
      D.papers.map((x) => [`${kind}|${x}`, x]),
    )}</div><div class="col" style="gap:6px"><b style="font-size:13px">Text size</b>${seg(
      'dzsize',
      `${kind}|${z.size}`,
      ['Small', 'Normal', 'Large'].map((x) => [`${kind}|${x}`, x]),
    )}</div></div>`,
    'pad col',
  )}
    ${fc(`${fh('Sections', `<small class="muted">${z.blocks.filter((b) => b[2]).length} of ${z.blocks.length} on</small>`, 'Tap a section to change it. Use the arrows to move it.')}<div class="blist">${z.blocks.map(([k, l, o], i) => `<div class="brow ${z.sel === k ? 'on' : ''} ${o ? '' : 'off'}"><button class="bname" data-a="dzsel" data-v="${kind}|${k}"><span class="bnum">${i + 1}</span>${l}</button><button class="iconbtn sm" data-a="dzmv" data-v="${kind}|${k}|-1" ${i ? '' : 'disabled'} aria-label="Move ${l} up">${ic('up')}</button><button class="iconbtn sm" data-a="dzmv" data-v="${kind}|${k}|1" ${i < z.blocks.length - 1 ? '' : 'disabled'} aria-label="Move ${l} down">${ic('down')}</button>${sw(!!o, 'dzon', `${kind}|${k}`, l)}</div>${z.sel === k ? `<div class="bopts">${o ? blockOpts(kind, k) : '<small class="muted">Turn this section on to print it.</small>'}</div>` : ''}`).join('')}</div>`, 'pad col')}`;
  const prev = `<div class="dzprev"><div class="row" style="width:100%"><b style="flex:1">Preview</b><small class="muted">${z.paper} · ${z.size} text</small></div><div class="paperwrap">${kind === 'bill' ? billPreview(z) : slipPreview(z)}</div></div>`;
  const n = NARROW();
  return `<div class="content">${
    n
      ? seg('dzview', `${kind}|${z.view}`, [
          [`${kind}|edit`, 'Edit'],
          [`${kind}|preview`, 'Preview'],
        ])
      : ''
  }<div class="dz">${!n || z.view === 'edit' ? `<div class="col dzc">${controls}</div>` : ''}${!n || z.view === 'preview' ? prev : ''}</div></div>`;
}
fin({
  id: 'f-billdesign',
  mod: 'set',
  title: 'Bill design',
  icon: 'receipt',
  name: 'Bill design',
  head() {
    return {
      extra: ghost(
        'print',
        'Print test bill',
        'toast',
        'Test bill sent to the counter printer',
      ),
      primary: blk(
        'Save',
        'toast',
        'Bill design saved. New bills use it.',
        'check',
      ),
    };
  },
  render() {
    return designer('bill');
  },
});
fin({
  id: 'f-payslipdesign',
  mod: 'set',
  title: 'Payslip design',
  icon: 'doc',
  name: 'Payslip design',
  head() {
    return {
      extra: ghost('print', 'Print sample', 'toast', 'Sample payslip printed'),
      primary: blk(
        'Save',
        'toast',
        'Payslip design saved. Next payroll uses it.',
        'check',
      ),
    };
  },
  render() {
    return designer('slip');
  },
});

/* ---------- flows page ---------- */
const fnode = (n) => {
  const [k] = n;
  if (k === 's') {
    const s = byId(n[1]);
    return `<button class="fn s" data-a="go" data-v="${n[1]}"><span class="fk2">Screen</span><b>${n[2]}</b><small>${n[1]}</small></button>`;
  }
  if (k === 'd')
    return `<div class="fn d"><span class="fk2">Choice</span><b>${n[1]}</b></div><div class="fbr" style="--n:${n[2].length}">${n[2].map(([l, sub]) => `<div class="fcol"><span class="flab">${l}</span>${sub.map(fnode).join('')}</div>`).join('')}</div>`;
  return `<div class="fn ${k}"><span class="fk2">${{ a: 'Person', y: 'App', e: 'Result' }[k]}</span><b>${n[1]}</b></div>`;
};
fin({
  id: 'p-flows',
  mod: 'common',
  title: 'All screens and flows',
  icon: 'flow',
  name: 'Flows',
  render() {
    const cur = FLOWS.find((f) => f.id === (F.flow || 'bill'));
    return `<div class="content">${pbanner()}${ptabs('p-flows')}
    <div class="fsplit"><div class="col flist">${fc(FLOWS.map((f) => `<button class="nitem ${f.id === cur.id ? 'on' : ''}" data-a="flow" data-v="${f.id}"><span>${f.t}</span></button>`).join(''), 'pad col flowsnav')}<button class="btn" data-a="toast" data-v="Every flow is also written out in the BUILD-NOTES file that comes with this prototype">${ic('download')}Build notes for the app</button></div>
    <div class="col fmainc">${fc(
      `<div class="row wrap" style="gap:8px"><h2 style="font-size:20px;margin:0;flex:1">${cur.t}</h2>${chip(cur.who, 'grey')}</div><p class="t2" style="margin:0">${cur.why}</p>
      <div class="legendf"><span><i class="fn s"></i>Screen, tap to open</span><span><i class="fn a"></i>Person does</span><span><i class="fn y"></i>App does</span><span><i class="fn d"></i>Choice</span></div>
      <div class="flowc">${cur.n.map(fnode).join('')}</div>`,
      'pad col',
    )}
      ${fc(`${fh('For building')}${kv('Data', `<span style="font-weight:400">${cur.data}</span>`)}${cur.rules.map((r) => kv('Rule', `<span style="font-weight:400">${r}</span>`)).join('')}`, 'pad col dl')}</div></div></div>`;
  },
});

/* ---------- actions ---------- */
const dzOf = (v) => F.dz[v.split('|')[0]];
Object.assign(ACT, {
  ntog: (v) => {
    S.nopen = S.nopen || {};
    S.nopen[v] = !isOpen(v);
  },
  fnew: () => {
    if (S.scr !== 'f-bill') ACT.go('f-bill');
    F.nb = { type: nbTypes()[0][0], t: null, g: 2, q: '', fee: true };
    F.sheet = false;
  },
  nbtype: (v) => {
    F.nb.type = v;
  },
  nbt: (v) => {
    F.nb.t = v;
    const t = tableOf(v);
    F.nb.g = Math.min(F.nb.g, t.cap);
  },
  nbg: (v) => {
    const t = tableOf(F.nb.t);
    F.nb.g = Math.max(1, Math.min(t ? t.cap : 12, F.nb.g + delta(v)[1]));
  },
  nbfee: () => {
    F.nb.fee = !F.nb.fee;
  },
  nbstart: () => {
    const N = F.nb;
    if (!N) return;
    let msg;
    if (N.type === 'table') {
      if (!N.t) return;
      if (F.bills[N.t]) {
        F.cur = N.t;
        syncCart();
        msg = 'Opened table ' + N.t;
      } else {
        const t = tableOf(N.t);
        t.g = N.g;
        t.st = 'order';
        newBill({ table: N.t });
        msg = `Table ${N.t}, ${N.g} guests. Add dishes.`;
      }
    } else if (N.type === 'delivery') {
      newBill({ delivery: 1, fee: N.fee });
      msg = 'Delivery bill started';
    } else {
      newBill({ parcel: N.type === 'parcel' });
      msg = `Token ${F.token - 1} started`;
    }
    F.nb = null;
    toast(msg);
  },
  flow: (v) => {
    F.flow = v;
  },
  dzp: (v) => {
    const [k, p] = v.split('|'),
      z = F.dz[k],
      pr = BD[k].presets[p];
    z.preset = p;
    z.paper = pr.paper;
    z.blocks.forEach((b) => (b[2] = pr.on.includes(b[0]) ? 1 : 0));
  },
  dzpaper: (v) => {
    const z = dzOf(v);
    z.paper = v.split('|')[1];
    z.preset = '';
  },
  dzsize: (v) => {
    dzOf(v).size = v.split('|')[1];
  },
  dzview: (v) => {
    dzOf(v).view = v.split('|')[1];
  },
  dzsel: (v) => {
    const z = dzOf(v),
      k = v.split('|')[1];
    z.sel = z.sel === k ? '' : k;
  },
  dzon: (v) => {
    const z = dzOf(v),
      b = z.blocks.find((x) => x[0] === v.split('|')[1]);
    b[2] = b[2] ? 0 : 1;
    z.preset = '';
    z.sel = b[0];
  },
  dzmv: (v) => {
    const [kind, k, d] = v.split('|'),
      z = F.dz[kind],
      i = z.blocks.findIndex((b) => b[0] === k),
      j = i + +d;
    if (j < 0 || j >= z.blocks.length) return;
    const t = z.blocks[i];
    z.blocks[i] = z.blocks[j];
    z.blocks[j] = t;
    z.preset = '';
  },
  dzo: (v) => {
    const [kind, k] = v.split('|'),
      z = F.dz[kind];
    z.o[k] = !z.o[k];
  },
  dzs: (v) => {
    const [kind, k, x] = v.split('|');
    F.dz[kind].o[k] = x;
  },
  tq: () => {},
});
const _fsclose = ACT.fsclose;
ACT.fsclose = () => {
  _fsclose();
  F.nb = null;
};
Object.assign(INP, {
  nbq: (el) => {
    F.nb.q = el.value;
  },
  dzt: (el) => {
    const [kind, k] = el.dataset.v.split('|');
    F.dz[kind].o[k] = el.value;
  },
  tq: (el) => {
    F.tq = el.value;
  },
});
CMDS.unshift(
  ['Every day', 'New bill', 'Table, token, parcel or delivery', 'f-bill'],
  ['Settings', 'Bill design', 'Sections, paper, preview', 'f-billdesign'],
  ['Settings', 'Payslip design', 'Sections, paper, preview', 'f-payslipdesign'],
  ['Prototype', 'Flows', 'Every flow for building the app', 'p-flows'],
);
document.addEventListener(
  'keydown',
  (e) => {
    if (!F.nb || S.cmd) return;
    if (e.key === 'Enter' && !(e.target && e.target.tagName === 'TEXTAREA')) {
      const b = root.querySelector('[data-a="nbstart"]');
      if (b && !b.disabled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        ACT.nbstart();
        render();
      }
    }
    if (e.key === 'Escape') {
      F.nb = null;
      render();
    }
  },
  true,
);

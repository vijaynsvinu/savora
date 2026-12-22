/* ---------- generic UI helpers ---------- */
const G = (k, d) => (k in S.g ? S.g[k] : d);
const gsw = (k, d, label) => {
  const on = G(k, d);
  return `<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${!!on}" aria-label="${esc(label || k)}" data-a="gsw" data-v="${k}" data-d="${d ? 1 : 0}"></button>`;
};
const gseg = (k, d, list) => {
  const cur = G(k, d);
  return `<div class="seg" role="radiogroup">${list
    .map((x) => {
      const [v, l] = Array.isArray(x) ? x : [x, x];
      return `<button role="radio" aria-checked="${cur === v}" class="${cur === v ? 'on' : ''}" data-a="gseg" data-v="${esc(k)}|${esc(v)}">${l}</button>`;
    })
    .join('')}</div>`;
};
const btn = (label, o = {}) =>
  `<button class="btn ${o.pri ? 'pri' : ''} ${o.sm ? 'sm' : ''} ${o.soft ? 'soft' : ''} ${o.danger ? 'danger' : ''} ${o.lg ? 'lg' : ''}" ${o.style ? `style="${o.style}"` : ''} data-a="${o.a || 'toast'}" data-v="${esc(o.v || o.toast || label)}" ${o.dis ? 'disabled' : ''}>${o.icon ? ic(o.icon) : ''}${label}</button>`;
const chip = (t, tone = 'grey') => `<span class="chip ${tone}">${t}</span>`;
const card = (title, body, right = '', o = {}) =>
  `<section class="card ${o.flush ? '' : 'pad'} col" ${o.style ? `style="${o.style}"` : ''}>${title ? `<div class="row wrap ${o.flush ? 'pad' : ''}" ${o.flush ? 'style="padding-bottom:0"' : ''}><div style="flex:1;min-width:160px"><h2>${title}</h2>${o.sub ? `<p class="muted" style="margin:2px 0 0;font-size:13px">${o.sub}</p>` : ''}</div>${right}</div>` : ''}${body}</section>`;
const tbl = (heads, rows, o = {}) =>
  `<div class="tblwrap"><table class="tbl ${o.cls || ''}"><thead><tr>${heads.map((h) => (h[0] === '#' ? `<th class="num">${h.slice(1)}</th>` : `<th>${h}</th>`)).join('')}</tr></thead><tbody>${rows
    .map(
      (r) =>
        `<tr ${r.cls ? `class="${r.cls}"` : ''}>${(r.c || r)
          .map((c, i) => {
            const h = (heads[i] || '')
              .replace(/^#/, '')
              .replace(/<[^>]*>/g, '');
            return heads[i] && heads[i][0] === '#'
              ? `<td class="num" data-label="${esc(h)}">${c}</td>`
              : `<td data-label="${esc(h)}">${c}</td>`;
          })
          .join('')}</tr>`,
    )
    .join('')}</tbody></table></div>`;
const field = (label, val = '', o = {}) =>
  `<label class="lab" ${o.style ? `style="${o.style}"` : ''}>${label}${o.area ? `<textarea class="field">${esc(val)}</textarea>` : `<input class="field" value="${esc(val)}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.type ? `type="${o.type}"` : ''}>`}${o.hint ? `<small class="muted" style="font-weight:400">${o.hint}</small>` : ''}</label>`;
const pick = (label, opts, val, o = {}) =>
  `<label class="lab" ${o.style ? `style="${o.style}"` : ''}>${label}<select class="field">${opts.map((x) => `<option ${x === val ? 'selected' : ''}>${x}</option>`).join('')}</select>${o.hint ? `<small class="muted" style="font-weight:400">${o.hint}</small>` : ''}</label>`;
const trow = (title, sub, k, d) =>
  `<div class="row" style="padding:10px 0;border-top:1px solid var(--border)"><div style="flex:1;min-width:0"><b>${title}</b>${sub ? `<div class="muted" style="font-size:13px">${sub}</div>` : ''}</div>${gsw(k, d, title)}</div>`;
const kv = (l, v, o = {}) =>
  `<div class="row" style="padding:${o.pad || 8}px 0;${o.line === false ? '' : 'border-top:1px solid var(--border)'}"><span class="${o.strong ? '' : 't2'}" style="flex:1;${o.strong ? 'font-weight:700' : ''}">${l}</span><b style="${o.big ? 'font-size:20px' : ''}" class="${o.cls || ''}">${v}</b></div>`;
const kpis = (list) =>
  `<div class="kpis">${list.map((x) => kpi(...x)).join('')}</div>`;
const bar = (pct, color = 'var(--btn)') =>
  `<div class="bar"><i style="width:${Math.max(0, Math.min(100, pct))}%;background:${color}"></i></div>`;
const g2 = (a, b, cls = 'g2') =>
  `<div class="${cls}"><div class="col" style="gap:16px;min-width:0">${a}</div><div class="col" style="gap:16px;min-width:0">${b}</div></div>`;
const intro = (text, right = '') =>
  `<div class="row wrap"><p class="t2" style="margin:0;flex:1;min-width:220px">${text}</p>${right}</div>`;
const av = (n, o = {}) =>
  `<span class="avatar" ${o.size ? `style="width:${o.size}px;height:${o.size}px;font-size:${o.size / 2.6}px"` : ''}>${ini(n)}</span>`;
const barChart = (data, h = 220, fmt = money, hl) => {
  const W = 640,
    max = Math.max(...data.map((d) => d[1])),
    bw = W / data.length;
  return `<svg class="chart" viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" role="img" aria-label="Bar chart">${[0.25, 0.5, 0.75, 1].map((g) => `<line x1="0" x2="${W}" y1="${(h - 24) * (1 - g)}" y2="${(h - 24) * (1 - g)}" stroke="var(--border)" stroke-width="1"/>`).join('')}
  ${data
    .map((d, i) => {
      const bh = ((h - 30) * d[1]) / max,
        top = hl ? hl(d, i) : d[1] === max;
      return `<rect x="${i * bw + bw * 0.18}" y="${h - 24 - bh}" width="${bw * 0.64}" height="${bh}" rx="4" fill="${top ? 'var(--btn)' : 'var(--tint)'}"><title>${d[0]}: ${fmt(d[1])}</title></rect><text x="${i * bw + bw / 2}" y="${h - 6}" text-anchor="middle" font-size="12" fill="var(--text3)">${d[0]}</text>`;
    })
    .join('')}</svg>`;
};

/* ---------- screens registry ---------- */
const MODS = [
  ['bill', 'Billing'],
  ['kitchen', 'Kitchen'],
  ['menu', 'Menu'],
  ['inv', 'Inventory'],
  ['staff', 'Staff'],
  ['rep', 'Expenses and reports'],
  ['set', 'Settings'],
  ['common', 'Common screens'],
];
const SCREENS = [];
const scr = (o) => SCREENS.push(o);
const byId = (id) => SCREENS.find((x) => x.id === id);
const modScreens = (m, kind) =>
  SCREENS.filter((x) => x.mod === m && x.kind === kind && !x.hidden);
const realScreens = () => SCREENS.filter((x) => !x.hidden);

/* ---------- state ---------- */
let S = {
  scr: 'f-bill',
  back: 'f-bill',
  g: {},
  ph: {},
  color: 'CLEAN',
  mode: 'light',
  drawer: false,
  notif: false,
  quick: false,
  cmd: false,
  cmdQ: '',
  toast: '',
  dlg: null,
  read: {},
};
try {
  const c = localStorage.getItem('restaurant3.themeColor');
  if (c === 'CLEAN' || /^#[0-9A-F]{6}$/i.test(c || ''))
    S.color = c.toUpperCase();
  const m = localStorage.getItem('restaurant3.mode');
  if (m) S.mode = m;
} catch (e) {}
const save = () => {
  try {
    localStorage.setItem('restaurant3.themeColor', S.color);
    localStorage.setItem('restaurant3.mode', S.mode);
  } catch (e) {}
};

/* ---------- shell ---------- */
const NOTES = [
  [
    'kot',
    'Table 6 order is late',
    'KOT K-112, waiting 22 minutes in the main kitchen',
    '2 min ago',
    'bad',
    'kitchen-display',
    'Kitchen',
    'Open kitchen',
  ],
  [
    'printer',
    'Juice counter printer is offline',
    'Its tickets are going to the kitchen printer',
    '14 min ago',
    'bad',
    'set-printers',
    'System',
    'See printers',
  ],
  [
    'stock',
    'Paneer is running low',
    '2.5 kg left. You usually reorder at 10 kg.',
    '38 min ago',
    'warn',
    'inv-reorder',
    'Stock',
    'Reorder',
  ],
  [
    'backup',
    "USB backup didn't run",
    'No USB drive plugged in for 6 days. Cloud copy is fine.',
    '1 hour ago',
    'warn',
    'set-backups',
    'System',
    'See backups',
  ],
  [
    'leave',
    'Imran K asked for leave',
    'Casual leave on Thu 24 Dec',
    '3 hours ago',
    'info',
    'staff-leave',
    'Staff',
    'Review',
  ],
  [
    'cash',
    'Cash short by ₹420 yesterday',
    'Reason given: change given without a bill',
    'Yesterday',
    'warn',
    'rep-cash',
    'System',
    'See cash book',
  ],
];
const curMod = () => {
  const s = byId(S.scr);
  if (s) return s.mod;
  if (S.scr.endsWith('-phone')) return S.scr.slice(0, -6);
  return 'bill';
};
function sidebar() {
  const cm = S.scr === 'all' ? 'all' : curMod();
  const badges = { kitchen: 5, inv: 3, staff: 3 };
  return `<aside class="side ${S.drawer ? 'open' : ''}" aria-label="Modules">
  <div class="brand"><div class="logo">R</div><div style="min-width:0"><b>[Restaurant name]</b><small>[Branch name] · Counter 1</small></div>${S.drawer ? `<button class="iconbtn" style="margin-left:auto" data-a="drawer" aria-label="Close menu">${ic('close')}</button>` : ''}</div>
  <button class="nav ${cm === 'all' ? 'on' : ''}" data-a="go" data-v="all">${ic('grid')}<span>All screens</span><span class="chip grey" style="margin-left:auto;height:22px">${realScreens().length}</span></button>
  <div class="navgrp">Modules</div>
  ${MODS.slice(0, 7)
    .map(
      ([k, l]) =>
        `<button class="nav ${cm === k ? 'on' : ''}" ${cm === k ? 'aria-current="page"' : ''} data-a="gomod" data-v="${k}">${ic(k)}<span>${l}</span>${badges[k] ? `<span class="badge">${badges[k]}</span>` : ''}</button>`,
    )
    .join('')}
  <div class="navgrp">Every day</div>
  <button class="nav ${cm === 'common' ? 'on' : ''}" data-a="gomod" data-v="common">${ic('day')}<span>Common screens</span></button>
  <div class="foot"><div class="avatar">RK</div><div style="flex:1;min-width:0"><b style="display:block;font-size:13px">Ravi Kumar</b><small class="muted">Cashier · Shift 2</small></div><button class="iconbtn" data-a="go" data-v="common-signin" aria-label="Sign out">${ic('lock')}</button></div>
  </aside>`;
}
function topbar(title, sub) {
  const unread = NOTES.filter((n) => !S.read[n[0]]).length;
  return `<header class="top">
  <button class="iconbtn burger" data-a="drawer" aria-label="Open menu">${ic('burger')}</button>
  <div style="min-width:0"><h1>${title}</h1></div><span class="sub">${sub || ''}</span><div class="grow"></div>
  <button class="search" data-a="cmd" aria-label="Search">${ic('search')}<span style="flex:1;text-align:left">Search items, bills, staff</span><kbd class="kbd">Ctrl K</kbd></button>
  <button class="iconbtn hide-xs" data-a="cmd" aria-label="Search" style="display:none">${ic('search')}</button>
  <button class="iconbtn" data-a="quick" aria-label="Theme colour">${ic('palette')}</button>
  <button class="iconbtn" data-a="dark" aria-label="${isDark() ? 'Switch to light' : 'Switch to dark'}">${ic(isDark() ? 'sun' : 'moon')}</button>
  <button class="iconbtn" data-a="notif" aria-label="Notifications">${ic('bell')}${unread ? '<span class="dot"></span>' : ''}</button>
  </header>`;
}
function modTabs(m) {
  const desk = modScreens(m, 'desk'),
    hasPh = modScreens(m, 'phone').length;
  const cur = S.scr;
  return `<div class="tabs" role="tablist">${desk.map((x) => `<button class="tab ${cur === x.id ? 'on' : ''}" role="tab" aria-selected="${cur === x.id}" data-a="go" data-v="${x.id}">${x.tab || x.name}${x.full ? ' ↗' : ''}</button>`).join('')}${hasPh ? `<button class="tab ${cur === m + '-phone' ? 'on' : ''}" role="tab" data-a="go" data-v="${m}-phone">${ic('phone').replace('<svg', '<svg width="16" height="16" style="vertical-align:-3px;margin-right:4px"')}Phone screens <small class="muted">${hasPh}</small></button>` : ''}</div>`;
}
function bottomnav() {
  const items = [
    ['bill', 'Billing', 'bill-counter'],
    ['kitchen', 'Kitchen', 'kitchen-display'],
    ['menu', 'Menu', 'menu-items'],
    ['rep', 'Reports', 'rep-dash'],
  ];
  const cm = curMod();
  return `<nav class="bottomnav" aria-label="Main">${items.map(([k, l, id]) => `<button class="${cm === k && S.scr !== 'all' ? 'on' : ''}" data-a="go" data-v="${id}">${ic(k)}${l}</button>`).join('')}<button data-a="drawer">${ic('burger')}More</button></nav>`;
}
function phoneView(m) {
  const list = modScreens(m, 'phone');
  const cur = byId(S.ph[m]) || list[0];
  return `<div class="content"><div class="phview"><div class="col phlist" style="gap:10px">
  <p class="t2" style="margin:0">These are the phone app screens for ${MODS.find((x) => x[0] === m)[1].toLowerCase()}. Pick one to see it on the phone.</p>
  ${list.map((x) => `<button class="preset ${x.id === cur.id ? 'on' : ''}" data-a="ph" data-v="${m}|${x.id}"><span class="avatar" style="border-radius:10px">${ic(x.icon || 'phone')}</span><span style="min-width:0"><b style="display:block">${x.name}</b><small class="muted">${x.desc || ''}</small></span></button>`).join('')}
  </div><div class="col" style="gap:0;align-items:center;width:100%"><div class="phchips">${list.map((x) => `<button class="pill ${x.id === cur.id ? 'on' : ''}" data-a="ph" data-v="${m}|${x.id}">${x.name}</button>`).join('')}</div><div class="device" aria-label="${esc(cur.name)} on a phone">${cur.render()}</div></div></div></div>`;
}
function allScreens() {
  return `<div class="content">${typeof finalCard === 'function' ? finalCard() : ''}${intro(`Every screen from the designs, ${realScreens().filter((x) => x.kind === 'desk').length} for the computer and ${realScreens().filter((x) => x.kind === 'phone').length} for the phone. Tap one to open it. Each also works on a phone screen.`)}
  ${MODS.map(([m, l]) => {
    const d = modScreens(m, 'desk'),
      p = modScreens(m, 'phone');
    return card(
      `${l}`,
      `<div class="scrgrid">${d.map((x) => `<button class="scrbtn" data-a="go" data-v="${x.id}">${ic(x.icon || 'grid')}<span><b>${x.name}</b><small class="muted">${x.full ? 'Full screen' : 'Computer'}${x.extra ? ' · extra' : ''}</small></span></button>`).join('')}${p.map((x) => `<button class="scrbtn" data-a="ph" data-v="${m}|${x.id}">${ic('phone')}<span><b>${x.name}</b><small class="muted">Phone</small></span></button>`).join('')}</div>`,
      chip(`${d.length} computer · ${p.length} phone`, 'info'),
    );
  }).join('')}</div>`;
}
function fullWrap(html) {
  return `${html}<div class="fullbar"><button class="btn sm" data-a="go" data-v="${S.back}">${ic('back')}Back to the app</button><button class="btn sm" data-a="go" data-v="all">${ic('grid')}All screens</button><button class="iconbtn" style="width:32px;height:32px" data-a="dark" aria-label="Light or dark">${ic(isDark() ? 'sun' : 'moon')}</button></div>`;
}
function shell() {
  let body, title, sub;
  if (S.scr === 'all') {
    title = 'All screens';
    sub = 'Pick any screen to open it';
    body = allScreens();
  } else if (S.scr.endsWith('-phone') && !byId(S.scr)) {
    const m = S.scr.slice(0, -6);
    title = MODS.find((x) => x[0] === m)[1];
    sub = 'Phone screens';
    body =
      (m === 'set' ? '' : `<div class="tabwrap">${modTabs(m)}</div>`) +
      (m === 'set' ? setFrame(phoneView(m)) : phoneView(m));
  } else {
    const s = byId(S.scr);
    title = MODS.find((x) => x[0] === s.mod)[1];
    sub = s.sub || s.name;
    body =
      (s.noTabs ? '' : `<div class="tabwrap">${modTabs(s.mod)}</div>`) +
      s.render();
  }
  return `<div class="app ${S.scr.endsWith('-phone') ? 'on-ph' : ''}">${sidebar()}${S.drawer ? '<div class="scrim" style="z-index:66" data-a="drawer"></div>' : ''}
  <div class="main ${S.scr === 'bill-counter' ? 'with-mcart' : ''} ${S.scr.endsWith('-phone') ? 'on-ph' : ''}">${topbar(title, sub)}${body}</div></div>${bottomnav()}`;
}
function overlays() {
  return `${S.notif ? notifPanel() : ''}${S.quick ? quickPanel() : ''}${S.cmd ? cmdPanel() : ''}${typeof dialog === 'function' ? dialog() : ''}${S.toast ? `<div class="toast" role="status">${ic('check')}${S.toast}</div>` : ''}`;
}
const toneOf = {
  bad: ['var(--danger-soft)', 'var(--danger)'],
  warn: ['var(--warn-soft)', 'var(--warn)'],
  info: ['var(--p-soft)', 'var(--p-text)'],
};
const notifRow = ([k, t, s, w, tn, go, , act]) =>
  `<div class="notif"><div class="ic" style="background:${toneOf[tn][0]};color:${toneOf[tn][1]}">${ic(k)}</div><div style="flex:1;min-width:0"><b style="font-weight:${S.read[k] ? 500 : 700}">${t}</b>${S.read[k] ? '' : ' <span class="dotu"></span>'}<div class="t2" style="font-size:13px">${s}</div><div class="row" style="margin-top:6px"><small class="muted" style="flex:1">${w}</small><button class="btn sm soft" data-a="notego" data-v="${k}|${go}">${act}</button></div></div></div>`;
function notifPanel() {
  return `<div class="card panel" role="dialog" aria-label="Notifications"><div class="row pad" style="padding:14px 16px;border-bottom:1px solid var(--border)"><b style="flex:1">Notifications</b><button class="btn sm" data-a="readall">Mark all read</button></div>
  ${NOTES.map(notifRow).join('')}<div class="pad" style="padding:12px 16px"><button class="btn sm" data-a="go" data-v="common-notif">See all notifications</button></div></div>`;
}
function quickPanel() {
  return `<div class="card panel pad col" role="dialog" aria-label="Theme colour" style="width:320px"><b>Theme colour</b><div class="presets" style="grid-template-columns:repeat(3,1fr)">${PRESETS.map(([n, c]) => `<button class="preset ${S.color === c ? 'on' : ''}" data-a="color" data-v="${c}" style="flex-direction:column;gap:6px;padding:10px"><span class="sw" style="background:${swBg(c)}"></span><small style="font-weight:600">${n}</small></button>`).join('')}</div>
  ${seg('mode', S.mode, [
    ['light', 'Light'],
    ['dark', 'Dark'],
    ['system', 'Match device'],
  ])}<button class="btn sm soft" data-a="go" data-v="set-theme">More colour options</button></div>`;
}
const CMDS = [
  ['Menu items', 'Paneer butter masala', '₹200 · Curries', 'menu-items'],
  ['Menu items', 'Paneer tikka', '₹240 · Starters', 'menu-items'],
  ['Menu items', 'Chicken biryani', '₹220 · Biryani', 'menu-editor'],
  ['Actions', 'New bill', 'Ctrl N', 'bill-counter'],
  ['Actions', 'Hold this bill', 'Ctrl H', 'bill-dialogs'],
  ['Actions', 'Mark paneer out of stock', '', 'menu-items'],
  ['Actions', 'Close the day', '', 'common-close'],
  ['Bills', 'Bill MN/26-27/18342, Table 6', '₹483 · 8:42 PM', 'common-prints'],
  ['Staff', 'Ravi Kumar', 'Cashier', 'staff-profile'],
  ['Staff', 'Karthik V', 'Captain', 'staff-team'],
  ['Reports and settings', 'Sales report', 'Reports', 'rep-sales'],
  ['Reports and settings', 'Printers', 'Settings', 'set-printers'],
  ['Reports and settings', 'GST report', 'Reports', 'rep-gst'],
];
function cmdList() {
  const q = S.cmdQ.trim().toLowerCase(),
    list = CMDS.filter(
      (c) => !q || (c[1] + c[2] + c[0]).toLowerCase().includes(q),
    );
  if (!list.length)
    return `<div class="empty"><b>Nothing found for “${esc(S.cmdQ)}”</b><div>Try an item name, a bill number like 18342, or a staff name.</div></div>`;
  let last = '';
  return list
    .map((c) => {
      const h = c[0] !== last ? `<div class="cmdgrp">${c[0]}</div>` : '';
      last = c[0];
      return (
        h +
        `<button class="cmditem" data-a="cmdgo" data-v="${c[3]}"><span style="flex:1">${c[1]}</span><small class="muted">${c[2]}</small></button>`
      );
    })
    .join('');
}
function cmdPanel() {
  return `<div class="scrim" data-a="scrim" style="align-items:start;padding-top:10vh"><div class="dialog" role="dialog" aria-label="Search and commands" style="width:min(640px,100%)"><div class="row" style="padding:14px 16px;border-bottom:1px solid var(--border)">${ic('search').replace('<svg', '<svg width="20" height="20"')}<input class="cmdin" data-in="cmdQ" data-key="cmdQ" value="${esc(S.cmdQ)}" placeholder="Search items, bills, staff or actions" aria-label="Search" autofocus><kbd class="kbd">Esc</kbd></div><div class="cmdlist">${cmdList()}</div><div class="row muted" style="padding:10px 16px;border-top:1px solid var(--border);font-size:12px;gap:16px"><span><kbd class="kbd">↑ ↓</kbd> move</span><span><kbd class="kbd">Enter</kbd> open</span><span><kbd class="kbd">Ctrl K</kbd> open this from any screen</span></div></div></div>`;
}

/* ---------- phone screen helpers ---------- */
const phHead = (title, sub, right = '', o = {}) =>
  `<div class="phd">${o.back ? `<button class="iconbtn backbtn" data-a="${o.backA || 'toast'}" data-v="${o.backV || 'Back'}" aria-label="Back">${ic('back')}</button>` : ''}<div style="flex:1;min-width:0"><b style="font-size:18px;display:block">${title}</b>${sub ? `<small class="muted">${sub}</small>` : ''}</div>${right}</div>`;
const phNav = (items, cur) =>
  `<nav class="pnav" aria-label="Phone app">${items.map(([k, l, i, to]) => `<button class="${k === cur ? 'on' : ''}" ${to ? `data-a="phgo" data-v="${to}"` : 'data-a="noop"'}>${ic(i)}${l}</button>`).join('')}</nav>`;
const phone = (head, body, nav = '') =>
  `<div class="pscreen">${head}<div class="pbody">${body}</div>${nav}</div>`;
const NAV5 = (cur) =>
  phNav(
    [
      ['bill', 'Billing', 'bill', 'bill-phone'],
      ['kitchen', 'Kitchen', 'kitchen', 'kitchen-phone'],
      ['menu', 'Menu', 'menu', 'menu-phone'],
      ['rep', 'Reports', 'rep', 'rep-ph-today'],
      ['more', 'More', 'burger', 'set-ph-list'],
    ],
    cur,
  );

/* ---------- actions ---------- */
let toastTimer;
const toast = (m) => {
  S.toast = m;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    S.toast = '';
    render();
  }, 2600);
};
const ACT = {
  go: (v) => {
    const s = byId(v);
    if (s && s.full) {
      if (!byId(S.scr) || !byId(S.scr).full)
        S.back =
          byId(S.scr) || S.scr === 'all' || S.scr.endsWith('-phone')
            ? S.scr
            : 'bill-counter';
    }
    S.scr = v;
    S.drawer = S.notif = S.quick = S.cmd = false;
    S.dlg = null;
    try {
      if (location.hash.slice(1) !== v) history.replaceState(null, '', '#' + v);
    } catch (e) {}
    window.scrollTo(0, 0);
  },
  gomod: (v) => {
    const first = modScreens(v, 'desk')[0];
    ACT.go(first.id);
  },
  ph: (v) => {
    const [m, id] = v.split('|');
    S.ph[m] = id;
    ACT.go(m + '-phone');
  },
  phgo: (v) => {
    const s = byId(v);
    if (s) {
      S.ph[s.mod] = v;
      ACT.go(s.mod + '-phone');
    }
  },
  drawer: () => {
    S.drawer = !S.drawer;
  },
  dark: () => {
    S.mode = isDark() ? 'light' : 'dark';
    save();
  },
  mode: (v) => {
    S.mode = v;
    save();
  },
  notif: () => {
    S.notif = !S.notif;
    S.quick = false;
  },
  quick: () => {
    S.quick = !S.quick;
    S.notif = false;
  },
  cmd: () => {
    S.cmd = true;
    S.cmdQ = '';
    S.notif = S.quick = false;
  },
  cmdgo: (v) => {
    S.cmd = false;
    ACT.go(v);
  },
  readall: () => {
    NOTES.forEach((n) => (S.read[n[0]] = 1));
  },
  notego: (v) => {
    const [k, g] = v.split('|');
    S.read[k] = 1;
    ACT.go(g);
  },
  color: (v) => {
    S.color = v === 'CLEAN' ? v : v.toUpperCase();
    S.g.hexDraft = undefined;
    save();
  },
  gsw: (v, el) => {
    S.g[v] = !G(v, el.dataset.d === '1');
  },
  gseg: (v) => {
    const i = v.indexOf('|');
    S.g[v.slice(0, i)] = v.slice(i + 1);
  },
  dlg: (v) => {
    S.dlg = v;
  },
  dlgclose: () => {
    S.dlg = null;
  },
  scrim: (v, el, e) => {
    if (e.target === el) {
      S.dlg = null;
      S.drawer = false;
      S.cmd = false;
    }
  },
  savedlg: (v) => {
    S.dlg = null;
    toast(v);
  },
  noop: () => {},
  toast: (v) => toast(v),
};
const INP = {
  cmdQ: (el) => {
    S.cmdQ = el.value;
  },
  gin: (el) => {
    S.g[el.dataset.v] = el.value;
  },
};

/* ---------- render ---------- */
const root = document.getElementById('root');
function render() {
  const a = document.activeElement,
    key = a && a.dataset && a.dataset.key,
    pos = a && a.selectionStart;
  applyTheme();
  const s = byId(S.scr);
  root.innerHTML = (s && s.full ? fullWrap(s.render()) : shell()) + overlays();
  if (key) {
    const n = root.querySelector(`[data-key="${key}"]`);
    if (n) {
      n.focus();
      try {
        n.setSelectionRange(pos, pos);
      } catch (e) {}
    }
  } else if (S.cmd) {
    const n = root.querySelector('.cmdin');
    if (n) n.focus();
  }
  if (typeof afterRender === 'function') afterRender();
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el) {
    if ((S.notif || S.quick) && !e.target.closest('.panel')) {
      S.notif = S.quick = false;
      render();
    }
    return;
  }
  if (el.disabled) return;
  if (
    (el.dataset.a === 'scrim' || el.dataset.a === 'fscrim') &&
    e.target !== el
  )
    return;
  const f = ACT[el.dataset.a];
  if (!f) return;
  if (
    !['notif', 'quick', 'color', 'mode', 'dark', 'readall'].includes(
      el.dataset.a,
    ) &&
    !el.closest('.panel')
  ) {
    S.notif = false;
    S.quick = false;
  }
  f(el.dataset.v, el, e);
  render();
});
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-in]');
  if (!el || !INP[el.dataset.in]) return;
  const quiet = INP[el.dataset.in](el);
  if (!quiet) render();
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-in]');
  if (
    el &&
    (el.tagName === 'SELECT' || el.type === 'checkbox') &&
    INP[el.dataset.in]
  ) {
    INP[el.dataset.in](el);
    render();
  }
});
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    ACT.cmd();
    render();
    return;
  }
  if (e.key === 'Escape') {
    S.dlg = null;
    S.drawer = S.notif = S.quick = S.cmd = false;
    if (typeof onEsc === 'function') onEsc();
    render();
  }
  if (e.key === 'Enter' && S.cmd) {
    const b = root.querySelector('.cmditem');
    if (b) {
      ACT.cmdgo(b.dataset.v);
      render();
    }
  }
});
if (window.matchMedia) {
  const mq = matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener
    ? mq.addEventListener('change', () => {
        if (S.mode === 'system') render();
      })
    : 0;
}
window.addEventListener('storage', (e) => {
  if (e.key === 'restaurant3.themeColor' && e.newValue) {
    S.color = e.newValue;
    render();
  }
});
window.addEventListener('hashchange', () => {
  const h = location.hash.slice(1);
  if (h && h !== S.scr && (byId(h) || h === 'all' || h.endsWith('-phone'))) {
    ACT.go(h);
    render();
  }
});

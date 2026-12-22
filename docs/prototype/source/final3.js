/* ---------- round 3: header search, tabs, backups, live updates ---------- */
Object.assign(P, {
  drive: 'M3 14h18v5H3zM5 14l2-9h10l2 9M7 17h0',
  usb: 'M9 3h6v6H9zM7 9h10v8a5 5 0 0 1-10 0zM12 13v3',
  live: 'M5 12a7 7 0 0 1 14 0M8.5 12a3.5 3.5 0 0 1 7 0M12 12h0',
});
const FIND = {
  'f-tables': 'Find table, guest or captain',
  'f-kitchen': 'Find table, token or dish',
  'staff-team': 'Find staff by name or role',
  'staff-roles': 'Find a role',
  'staff-attendance': 'Find staff',
  'staff-payroll': 'Find staff',
  'staff-leave': 'Find staff or request',
  'staff-roster': 'Find staff',
  'inv-stock': 'Find material',
  'inv-purchases': 'Find bill or supplier',
  'inv-suppliers': 'Find supplier',
  'inv-count': 'Find material',
  'inv-reorder': 'Find material',
  'menu-items': 'Find dish by name or code',
  'menu-combos': 'Find combo',
  'rep-exp': 'Find expense',
  'rep-cash': 'Find entry',
  'rep-sales': 'Find dish or bill',
  'bill-today': 'Find bill, table or amount',
  'set-printers': 'Find printer',
  'set-devices': 'Find device',
  'set-backups': 'Find backup by date',
  all: 'Find a screen',
};
const FSEL =
  '.content .tbl tbody tr, .content .tli, .content .tk, .content .scrbtn, .content .suprow, .content .combos > .card, .content .bkrow, .content .drow';
function afterRender() {
  const q = (S.hq || '').trim().toLowerCase();
  if (S.hopen && S.hfocus) {
    const n = root.querySelector('[data-key="hq"]');
    if (n) {
      n.focus();
    }
    S.hfocus = false;
  }
  if (!FIND[S.scr]) return;
  let n = 0;
  root.querySelectorAll(FSEL).forEach((e) => {
    const ok = !q || e.textContent.toLowerCase().includes(q);
    e.style.display = ok ? '' : 'none';
    if (ok) n++;
  });
  const c = root.querySelector('.hfcount');
  if (c) c.textContent = q ? (n ? n + ' found' : 'No match') : '';
}
function topbar(title, sub, head) {
  head = head || {};
  const unread = NOTES.filter((n) => !S.read[n[0]]).length,
    [cm, ci] = navOf(S.scr),
    mod = NAVT.find((x) => x[0] === cm),
    par = PARENT[S.scr],
    fp = FIND[S.scr];
  const parL =
    par && mod ? (navItems(cm).find((i) => i[0] === par) || [])[1] : '';
  const crumb =
    cm === 'proto'
      ? 'Prototype only'
      : mod
        ? mod[1] + (parL && ci !== S.scr ? ` › ${parL}` : '')
        : '';
  const back = par && ci !== S.scr;
  return `<header class="top ftop ${S.hopen && fp ? 'searching' : ''} ${back ? 'hasback' : ''}">
  <button class="iconbtn burger" data-a="drawer" aria-label="Open menu">${ic('burger')}</button>
  ${back ? `<button class="iconbtn backbtn" data-a="go" data-v="${par}" aria-label="Back to ${esc(parL || 'previous page')}" title="Back to ${esc(parL || 'previous page')}">${ic('back', 2.2)}</button>` : ''}
  <div class="ttl">${crumb ? `<small class="crumb">${crumb}</small>` : ''}<h1>${title}</h1></div>
  ${head.search || ''}
  <div class="grow"></div><div class="row hide-s hx" style="gap:4px">${head.extra || ''}</div>
  ${fp ? `<button class="iconbtn ${S.hq ? 'hasq' : ''}" data-a="hfind" aria-label="Search">${ic('search')}${S.hq ? '<span class="dot" style="background:var(--btn)"></span>' : ''}</button>` : ''}
  ${head.primary ? `<span class="hp">${head.primary}</span>` : ''}
  <button class="live" data-a="livep" aria-label="Live updates, ${LIVE.devices.length} devices connected"><i></i><span>Live</span></button>
  <button class="iconbtn hide-xs" data-a="dark" aria-label="${isDark() ? 'Switch to light' : 'Switch to dark'}">${ic(isDark() ? 'sun' : 'moon')}</button>
  <button class="iconbtn" data-a="notif" aria-label="Notifications">${ic('bell')}${unread ? '<span class="dot"></span>' : ''}</button>
  ${S.hopen && fp ? `<div class="hfind">${ic('search')}<input data-in="hq" data-key="hq" value="${esc(S.hq || '')}" placeholder="${fp}" aria-label="${fp}" autocomplete="off" enterkeyhint="search"><span class="hfcount"></span>${S.hq ? `<button class="linkbtn" data-a="hclear">Clear</button>` : ''}<button class="iconbtn" data-a="hfclose" aria-label="Close search">${ic('close')}</button></div>` : ''}
  </header>`;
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
  const ph = S.scr.endsWith('-phone') || (s && s.stage),
    items = NAVT.find((x) => x[0] === cm) ? navItems(cm) : [];
  const badge = {
    'f-bill': vBills().length,
    'f-kitchen': F.kds.filter((t) => t.lane === 'new' && visTk(t)).length,
  };
  const tabs =
    items.length > 1 && !NARROW()
      ? `<nav class="ptabs ${items.length > 8 ? 'many' : ''}" aria-label="${NAVT.find((x) => x[0] === cm)[1]}">${items.map(([id, l]) => `<button class="${ci === id ? 'on' : ''}" ${ci === id ? 'aria-current="page"' : ''} data-a="go" data-v="${id}">${l}${badge[id] ? `<span class="nbadge ${id === 'f-kitchen' ? 'k' : ''}">${badge[id]}</span>` : ''}</button>`).join('')}</nav>`
      : '';
  return `<div class="app ${ph ? 'on-ph' : ''}">${sidebar()}${S.drawer ? '<div class="scrim" style="z-index:66" data-a="drawer"></div>' : ''}
  <div class="main ${S.scr === 'bill-counter' || (s && s.mcart && NARROW()) ? 'with-mcart' : ''} ${ph ? 'on-ph' : ''} ${FIND[S.scr] ? 'hasfind' : ''}">${topbar(title, '', head)}${tabs}${body}</div></div>${bottomnav()}${S.live ? livePanel() : ''}`;
}

/* ---------- live updates ---------- */
const LIVE = {
  on: true,
  pop: true,
  step: 0,
  devices: [
    ['Counter 1', 'Ravi K, this device', 'bill'],
    ['Counter 2', 'Anand T', 'bill'],
    ['Kitchen screen', 'Murugan S', 'kitchen'],
    ['Captain phone', 'Imran K', 'phone'],
    ['Captain phone', 'Karthik V', 'phone'],
    ['Owner phone', 'Owner', 'phone'],
  ],
  feed: [
    ['12:40 PM', 'Karthik V', 'sent KOT 116 for table T11', 'kitchen'],
    ['12:38 PM', 'Murugan S', 'marked table T2 ready', 'kitchen'],
    ['12:35 PM', 'Owner', 'turned Fresh Lime Soda off for 1 hour', 'menu'],
  ],
};
const EVENTS = [
  () => {
    const t = tableOf('T10');
    if (!t || t.st !== 'free') return null;
    t.g = 2;
    t.st = 'order';
    SINCE.T10 = 0;
    return ['Karthik V', 'seated 2 guests at table T10', 'grid'];
  },
  () => {
    const k = F.kds.find((x) => x.lane === 'new' && x.kind === 'table');
    if (!k) return null;
    k.lane = 'cook';
    return ['Murugan S', `started cooking ${tkLabel(k)}`, 'kitchen'];
  },
  () => {
    const t = tableOf('T6');
    if (!t) return null;
    if (!F.bills.T6) {
      const keep = F.cur;
      newBill({ table: 'T6' });
      F.cur = keep;
      syncCart();
    }
    const b = F.bills.T6;
    b.cart.push(mkLine('FC', 2));
    sendKot(b, 1);
    t.st = 'eat';
    return [
      'Imran K',
      `sent KOT ${F.kot - 1} for table T6, 2 Filter Coffee`,
      'cart',
    ];
  },
  () => {
    const k = F.kds.find((x) => x.lane === 'cook');
    if (!k) return null;
    k.lane = 'ready';
    const tb = tableOf(k.at);
    if (tb && k.kind === 'table') tb.st = 'ready';
    if (k.kind === 'token') F.called = +k.at.slice(1);
    return ['Murugan S', `marked ${tkLabel(k)} ready`, 'kitchen'];
  },
  () => {
    if (offOf('C65')) return null;
    S.g.off_C65 = 'For 1 hour';
    return ['Owner', 'turned Chicken 65 off for 1 hour', 'menu'];
  },
  () => {
    const t = tableOf('T11');
    if (!t || t.st === 'bill' || !F.bills.T11) return null;
    t.st = 'bill';
    F.bills.T11.printed = true;
    return ['Divya N', 'printed the bill for table T11', 'print'];
  },
  () => {
    const p = F.staff.find((x) => x.id === 'S108');
    if (!p || p.in) return null;
    p.in = NOW;
    return ['Anitha R', 'checked in at the kiosk', 'user'];
  },
  () => {
    F.sales += 640;
    F.billsToday++;
    return ['Anand T', 'took ₹640 by UPI on Counter 2', 'cash'];
  },
];
function liveTick() {
  if (
    !LIVE.on ||
    document.hidden ||
    F.nb ||
    S.cmd ||
    S.dlg ||
    S.hopen ||
    F.sheet ||
    drag
  )
    return;
  const a = document.activeElement;
  if (a && /^(input|textarea|select)$/i.test(a.tagName)) return;
  for (let i = 0; i < EVENTS.length; i++) {
    const ev = EVENTS[LIVE.step % EVENTS.length];
    LIVE.step++;
    const r = ev();
    if (r) {
      LIVE.feed.unshift([NOW, r[0], r[1], r[2]]);
      LIVE.feed = LIVE.feed.slice(0, 12);
      if (LIVE.pop) {
        S.toast = `<span class="ltag">Live</span>${esc(r[0])} ${esc(r[1])}`;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          S.toast = '';
          render();
        }, 3200);
      }
      render();
      return;
    }
  }
}
setInterval(liveTick, 25000);
function livePanel() {
  return `<div class="scrim fsc lscrim" data-a="fscrim"><div class="dialog lpanel" role="dialog" aria-label="Live updates"><div class="dh"><span class="live on"><i></i></span><h2>Live updates</h2><button class="iconbtn" data-a="livep" aria-label="Close">${ic('close')}</button></div>
  <div class="db"><p class="t2" style="margin:0">Every device sees a change the moment it happens, like a chat app. Nobody needs to refresh.</p>
  <div><b style="font-size:13px">Connected now · ${LIVE.devices.length} devices</b><div class="ldev">${LIVE.devices.map(([d, w, i]) => `<div class="lrow">${ic(i)}<span style="flex:1;min-width:0"><b>${d}</b><small class="muted">${w}</small></span><span class="chip ok">Online</span></div>`).join('')}</div></div>
  <div><b style="font-size:13px">Just now</b><div class="lfeed">${LIVE.feed.map(([t, who, what, i]) => `<div class="lrow">${ic(i)}<span style="flex:1;min-width:0"><b>${who}</b> ${what}</span><small class="muted">${t}</small></div>`).join('')}</div></div>
  <div class="row orow2"><span style="flex:1">Show changes from others as a pop-up</span>${sw(LIVE.pop, 'livepop', '', 'Show pop-ups')}</div>
  <div class="row orow2"><span style="flex:1">Prototype only: play sample changes every 25 seconds</span>${sw(LIVE.on, 'liveon', '', 'Play sample changes')}</div></div></div></div>`;
}

/* ---------- backups ---------- */
F.bk = { state: '', ask: '', keep: '30 days', time: '11:30 PM', setup: false };
const BKS = [
  ['Today, 12:39 PM', 'Cloud copy', '46 MB', 'cloud'],
  ['Today, 12:34 PM', 'Cloud copy', '46 MB', 'cloud'],
  ['Yesterday, 11:30 PM', 'This computer, D: drive', '45 MB', 'drive'],
  ['17 Dec, 11:30 PM', 'This computer, D: drive', '45 MB', 'drive'],
  ['14 Dec, 9:10 PM', 'USB drive', '44 MB', 'usb'],
];
const dlr = (icon, t, s, right) =>
  `<div class="dlr">${icon ? `<span class="dli">${ic(icon)}</span>` : ''}<span class="dlt"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span>${right || ''}</div>`;
byId('set-backups').render = () => {
  const B = F.bk;
  return `<div class="content bkwrap">
  ${sage(`<span class="okc sm">${ic('check', 2.6)}</span><div class="col" style="gap:2px;flex:1;min-width:180px"><b style="font-size:18px">${B.state === 'run' ? 'Backing up now…' : 'Everything is backed up'}</b><span class="t2" style="font-size:13px">${B.state === 'done' ? 'Last copy just now' : 'Last copy 2 minutes ago'}, in 2 places. One failed disk can't lose your data.</span></div><div class="row" style="gap:8px">${blk(B.state === 'run' ? 'Backing up…' : 'Back up now', 'bknow', '', 'cloud', { dis: B.state === 'run' })}<button class="btn" data-a="bkask" data-v="file">${ic('upload')}Restore</button></div>`, 'bkband')}
  <div class="bkgrid"><div class="col" style="gap:16px">
  ${fc(`${fh('Where copies are kept')}${dlr('drive', 'This computer, D: drive', `Every day at ${B.time} · kept ${B.keep} · 212 GB free`, chip('Working', 'ok'))}${dlr('cloud', 'Cloud copy', 'Every 5 minutes, to [Cloud storage]', chip('Working', 'ok'))}${dlr('usb', 'USB drive', 'Copies when plugged in · last on 14 Dec', chip('Plug in this week', 'warn'))}`, 'pad col dlist2')}
  ${fc(
    `${fh('When to back up')}<div class="col" style="gap:6px"><b style="font-size:13px">Daily copy on this computer</b>${seg(
      'bktime',
      B.time,
      [
        ['10:30 PM', '10:30 PM'],
        ['11:30 PM', '11:30 PM'],
        ['12:30 AM', '12:30 AM'],
      ],
    )}<small class="muted">After the day close is a good time.</small></div><div class="col" style="gap:6px"><b style="font-size:13px">Keep copies for</b>${seg(
      'bkkeep',
      B.keep,
      [
        ['7 days', '7 days'],
        ['30 days', '30 days'],
        ['90 days', '90 days'],
      ],
    )}</div>${trow('Lock backups with a password', 'You need it to restore. Keep it somewhere safe.', 'lockb', false)}${trow('Tell the owner if a backup fails', 'A message on the owner phone', 'tellb', true)}`,
    'pad col',
  )}
  </div><div class="col" style="gap:16px">
  ${fc(`${fh('Recent copies', '<small class="muted">Each one is checked after saving</small>')}${BKS.map(([d, w, s, i]) => `<div class="bkrow"><span class="dli">${ic(i)}</span><span class="dlt"><b>${d}</b><small>${w} · ${s} · <span class="okt">Opens fine</span></small></span><button class="btn sm" data-a="bkask" data-v="${d}">Restore</button></div>`).join('')}`, 'pad col dlist2')}
  ${fc(
    `${fh('Owner phone from outside', chip('Connected', 'ok'), 'The owner app works away from the restaurant')}${dlr('phone', 'Outside address', 'https://[your-address] · up since 6:02 AM')}${dlr('shield', 'Owner phone', 'Last used 1 hour ago · 1.2 GB this month')}<div class="row wrap" style="gap:8px">${btn('Test from outside', { sm: 1, toast: 'Reached the restaurant from outside in 0.4 seconds' })}${btn('Restart connection', { sm: 1, toast: 'Connection restarted' })}<button class="linkbtn" data-a="bksetup">${B.setup ? 'Hide setup steps' : 'Show setup steps'}</button></div>${
      B.setup
        ? `<div class="steps">${[
            ['Sign in to Cloudflare', 'Signed in as [Cloudflare account]'],
            ['Pick your domain', '[your-domain]'],
            ['Name the address', 'https://[your-address]'],
            [
              'Connect this computer',
              'Runs in the background, starts with the computer',
            ],
          ]
            .map(
              ([a, b]) =>
                `<div class="step"><span class="stepn done">✓</span><div style="flex:1"><b>${a}</b><div class="muted" style="font-size:13px">${b}</div></div></div>`,
            )
            .join('')}</div>`
        : ''
    }`,
    'pad col dlist2',
  )}
  </div></div>
  ${B.ask ? fsc(`<div class="col" style="gap:12px"><b style="font-size:18px">${B.ask === 'file' ? 'Restore from a file?' : `Restore the copy from ${B.ask}?`}</b><span class="t2">Bills, stock and staff records after that time will be replaced. The app first saves a copy of right now, so you can undo this. All devices pause for about a minute.</span>${B.ask === 'file' ? `<div class="photo" style="height:84px">${ic('upload')}Pick a backup file</div>` : ''}<div class="row" style="gap:8px"><button class="btn" style="flex:1" data-a="fsclose">Cancel</button><button class="btn danger" style="flex:1" data-a="bkdo">Restore</button></div></div>`) : ''}</div>`;
};
byId('set-backups').noTabs = true;

/* ---------- actions ---------- */
const _go2 = ACT.go;
ACT.go = (v, el, e) => {
  if (v !== S.scr) {
    S.hopen = false;
    S.hq = '';
    F.tq = '';
    S.live = false;
  }
  _go2(v, el, e);
};
const _fsclose2 = ACT.fsclose;
ACT.fsclose = () => {
  _fsclose2();
  F.bk.ask = '';
  S.live = false;
};
Object.assign(ACT, {
  nhead: (v) => {
    if (NARROW()) {
      ACT.ntog(v);
      return;
    }
    if (navOf(S.scr)[0] !== v) ACT.go(navItems(v)[0][0]);
  },
  hfind: () => {
    S.hopen = true;
    S.hfocus = true;
  },
  hfclose: () => {
    S.hopen = false;
    S.hq = '';
    F.tq = '';
  },
  hclear: () => {
    S.hq = '';
    F.tq = '';
    S.hfocus = true;
  },
  livep: () => {
    S.live = !S.live;
  },
  livepop: () => {
    LIVE.pop = !LIVE.pop;
  },
  liveon: () => {
    LIVE.on = !LIVE.on;
  },
  bknow: () => {
    F.bk.state = 'run';
    setTimeout(() => {
      F.bk.state = 'done';
      toast('Backed up to this computer and the cloud');
      render();
    }, 1600);
  },
  bkask: (v) => {
    F.bk.ask = v;
  },
  bkdo: () => {
    F.bk.ask = '';
    toast('Restore started. Devices pause for about a minute.');
  },
  bksetup: () => {
    F.bk.setup = !F.bk.setup;
  },
  bktime: (v) => {
    F.bk.time = v;
  },
  bkkeep: (v) => {
    F.bk.keep = v;
  },
});
INP.hq = (el) => {
  S.hq = el.value;
  F.tq = S.scr === 'f-tables' ? el.value : '';
};
document.addEventListener(
  'keydown',
  (e) => {
    if (!S.hopen) return;
    if (e.key === 'Escape') {
      e.stopImmediatePropagation();
      ACT.hfclose();
      render();
    } else if (
      e.key === 'Enter' &&
      e.target &&
      e.target.dataset &&
      e.target.dataset.key === 'hq'
    ) {
      e.preventDefault();
      if (S.scr === 'f-tables') {
        const t = F.tables.find(tMatch);
        if (t) {
          ACT.tsel(t.id);
          render();
        }
      } else {
        const f = [...root.querySelectorAll(FSEL)].find(
          (x) => x.style.display !== 'none',
        );
        if (f) {
          const b = f.querySelector('[data-a]') || (f.dataset.a ? f : null);
          if (b) b.click();
        }
      }
    }
  },
  true,
);
document.addEventListener('keydown', (e) => {
  if (
    e.key === '/' &&
    FIND[S.scr] &&
    !S.hopen &&
    !(e.target && /^(input|textarea|select)$/i.test(e.target.tagName)) &&
    S.scr !== 'f-bill'
  ) {
    e.preventDefault();
    ACT.hfind();
    render();
  }
});

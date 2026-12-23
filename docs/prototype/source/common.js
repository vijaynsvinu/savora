/* ---------- common screens ---------- */
Object.assign(S, {
  who: 'Ravi',
  pin: '',
  setupStep: 0,
  counts: {
    500: '30',
    200: '15',
    100: '20',
    50: '12',
    20: '10',
    10: '5',
    coins: '10',
  },
  reason: '',
  closed: false,
  shiftOk: null,
  pairStep: 0,
  float: 'Nothing',
});
const PEOPLE = [
  ['Ravi', 'Ravi Kumar', 'Cashier'],
  ['Karthik', 'Karthik V', 'Captain'],
  ['Anand', 'Anand T', 'Manager'],
  ['Prakash', 'Prakash J', 'Juice counter'],
  ['Imran', 'Imran K', 'Waiter'],
  ['Divya', 'Divya N', 'Waiter'],
];
const pinPad = (a = 'key') =>
  `<div class="dots" aria-label="${S.pin.length} of 4 digits entered">${[0, 1, 2, 3].map((i) => `<i class="${i < S.pin.length ? 'f' : ''}"></i>`).join('')}</div><div class="pin">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) => (k ? `<button data-a="${a}" data-v="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>` : '<span></span>')).join('')}</div>`;
scr({
  id: 'common-signin',
  mod: 'common',
  kind: 'desk',
  full: true,
  name: 'Sign in at the counter',
  tab: 'Sign in',
  icon: 'lock',
  render() {
    const owner = G('owner', 0) === 1,
      who = PEOPLE.find((p) => p[0] === S.who);
    return `<div class="signin"><div class="art"><div class="row"><div class="logo" style="background:var(--on-btn);color:var(--btn)">R</div><b style="font-size:18px">[Restaurant name]</b></div>
  <div class="big"><h1>Good evening.<br>Who is at the counter?</h1><p style="opacity:.85;max-width:420px">Pick your name and enter your PIN. Bills you make are saved under your name.</p></div>
  <div class="col" style="gap:4px;opacity:.85;font-size:13px"><span>Counter 1 · [Branch name]</span><span>● Main computer connected</span><span>Sat 19 Dec, 9:41 PM</span></div></div>
  <div class="form"><div class="card pad col" style="width:min(460px,100%);gap:16px"><div class="seg" role="radiogroup"><button role="radio" aria-checked="${!owner}" class="${owner ? '' : 'on'}" data-a="gset" data-v="owner|0">Staff PIN</button><button role="radio" aria-checked="${owner}" class="${owner ? 'on' : ''}" data-a="gset" data-v="owner|1">Owner</button></div>
  ${
    owner
      ? `<h2 style="font-size:20px">Sign in as owner</h2>${field('Phone number', '[Phone number]')}<label class="lab">Password<div class="row"><input class="field" type="password" value="password" aria-label="Password"><button class="btn sm">Show</button></div></label>${btn('Sign in as owner', { pri: 1, lg: 1, a: 'signed' })}<small class="muted">The owner signs in with a password. Staff use their 4 digit PIN.</small>`
      : `<div class="row"><h2 style="font-size:20px;flex:1">On shift now</h2>${btn('Show everyone', { sm: 1 })}</div><div class="who">${PEOPLE.map(([k, n, r]) => `<button class="${S.who === k ? 'on' : ''}" data-a="who" data-v="${k}"><span class="avatar">${ini(n)}</span>${k}<small class="muted" style="font-weight:500">${r}</small></button>`).join('')}</div><b style="text-align:center">PIN for ${who[1]}</b>${G('wrongpin', false) ? '<div class="warnbox" style="background:var(--danger-soft);color:var(--danger)">Wrong PIN. 2 tries left before it locks for 5 minutes.</div>' : ''}${pinPad()}<small class="muted" style="text-align:center">This is a preview. Any 4 digits sign you in, except 0000 which shows the wrong PIN message.</small>`
  }</div></div></div>`;
  },
});
const SETUP = [
  'Your restaurant',
  'Tax and bills',
  'Printers',
  'Owner and staff',
  'Your menu',
  'Ready',
];
scr({
  id: 'common-setup',
  mod: 'common',
  kind: 'desk',
  full: true,
  name: 'First-run setup',
  tab: 'First-run setup',
  icon: 'set',
  render() {
    const st = S.setupStep;
    const body = [
      () =>
        `<h2>Your restaurant</h2><p class="t2">These print on every bill. You can change them later in Settings.</p><div class="g2e">${field('Restaurant name', '[Restaurant name]')}${field('Phone', '[Phone number]')}${field('Address', '[Street address], [City]')}${field('PIN code', '[PIN code]')}${field('GSTIN', '', { ph: 'Leave empty if not registered' })}${field('FSSAI licence number', '[FSSAI number]')}</div>`,
      () =>
        `<h2>Tax and bills</h2><p class="t2">How GST works for you. Ask your accountant if you are not sure.</p><div class="col" style="gap:10px">${[
          [
            'reg',
            'Registered for GST, 5% on food',
            'Most restaurants. GST is shown on every bill.',
          ],
          [
            'comp',
            'Composition scheme',
            'You pay a fixed rate yourself. No GST on bills.',
          ],
          ['none', 'Not registered for GST', 'Bills show no GST at all.'],
        ]
          .map(
            ([k, a, b]) =>
              `<button class="preset ${G('gstk', 'reg') === k ? 'on' : ''}" data-a="gset" data-v="gstk|${k}"><span class="pickmark r ${G('gstk', 'reg') === k ? 'on' : ''}"></span><span><b style="display:block">${a}</b><small class="muted">${b}</small></span></button>`,
          )
          .join(
            '',
          )}</div><div class="col" style="gap:6px"><span class="lab">Bill paper width</span>${gseg('spw', '80 mm', ['80 mm', '58 mm'])}</div>`,
      () =>
        `<h2>Printers</h2><p class="t2">We looked for printers on this computer and your Wi-Fi.</p>${[
          ['Counter printer', 'USB, 80 mm'],
          ['Kitchen printer', 'Network, 192.168.1.51'],
        ]
          .map(
            ([a, b]) =>
              `<div class="card row" style="padding:12px 14px"><span class="avatar" style="border-radius:10px">${ic('print')}</span><div style="flex:1"><b>${a}</b><small class="muted" style="display:block">${b}</small></div>${chip('Found', 'ok')}${btn('Test print', { sm: 1 })}</div>`,
          )
          .join(
            '',
          )}${btn('Search again', { sm: 1, icon: 'refresh', style: 'align-self:flex-start' })}<small class="muted">You can skip this and add printers later. Bills can also be shared on WhatsApp.</small>`,
      () =>
        `<h2>Owner and staff</h2><p class="t2">The owner signs in with a password. Staff get a 4 digit PIN.</p><div class="g2e">${field('Owner phone', '[Phone number]')}${field('Owner password', '', { type: 'password', hint: 'At least 8 letters or numbers' })}</div><b>Staff who use the counter</b>${[
          ['Ravi Kumar', 'Cashier'],
          ['Anand T', 'Manager'],
        ]
          .map(
            ([a, b]) =>
              `<div class="row" style="border-top:1px solid var(--border);padding-top:10px">${av(a)}<span style="flex:1"><b>${a}</b><small class="muted" style="display:block">${b}</small></span>${chip('PIN set', 'ok')}</div>`,
          )
          .join(
            '',
          )}${btn('+ Add staff', { sm: 1, soft: 1, style: 'align-self:flex-start' })}`,
      () =>
        `<h2>Your menu</h2><p class="t2">Start with a sample, bring your own list, or begin empty.</p><div class="col" style="gap:10px">${[
          [
            'sample',
            'Start with a sample South Indian menu',
            '48 common items with prices to edit',
          ],
          [
            'excel',
            'Import from Excel',
            'Use our template, or your own sheet with name, category and price',
          ],
          ['empty', 'Start empty', 'Add items one by one in Menu'],
        ]
          .map(
            ([k, a, b]) =>
              `<button class="preset ${G('smenu', 'sample') === k ? 'on' : ''}" data-a="gset" data-v="smenu|${k}"><span class="pickmark r ${G('smenu', 'sample') === k ? 'on' : ''}"></span><span><b style="display:block">${a}</b><small class="muted">${b}</small></span></button>`,
          )
          .join('')}</div>`,
      () =>
        `<div class="col" style="align-items:center;text-align:center;gap:10px"><div class="avatar" style="width:64px;height:64px;background:var(--ok-soft);color:var(--ok)">${ic('check', 2.4)}</div><h2>You are ready to bill</h2><p class="t2" style="margin:0">Everything below can be changed later in Settings.</p></div>${['[Restaurant name], GST 5%, 80 mm bills', '2 printers found and tested', 'Owner and 2 staff can sign in', 'Sample menu with 48 items, ready to edit'].map((x) => `<div class="row" style="border-top:1px solid var(--border);padding-top:10px"><span style="color:var(--ok)">${ic('check', 2.4).replace('<svg', '<svg width="18" height="18"')}</span>${x}</div>`).join('')}`,
    ][st]();
    return `<div class="setup"><aside class="setupside"><div class="row"><div class="logo">R</div><b>Set up your restaurant</b></div><small class="muted">About 10 minutes</small><div class="col" style="gap:4px;margin-top:12px">${SETUP.map((n, i) => `<button class="nav ${i === st ? 'on' : ''}" data-a="setupgo" data-v="${i}"><span class="stepn ${i < st ? 'done' : ''}">${i < st ? '✓' : i + 1}</span>${n}</button>`).join('')}</div><small class="muted" style="margin-top:auto">Your answers save as you go. You can close this and come back.</small></aside>
  <main class="setupmain"><div class="card pad col" style="gap:14px;max-width:680px;width:100%">${body}<div class="row" style="border-top:1px solid var(--border);padding-top:14px">${st ? btn('Back', { a: 'setupgo', v: String(st - 1) }) : ''}<span class="grow"></span>${st < 5 ? btn('Continue', { pri: 1, a: 'setupgo', v: String(st + 1) }) : btn('Start billing', { pri: 1, a: 'go', v: 'f-bill' })}</div></div></main></div>`;
  },
});
scr({
  id: 'common-shift',
  mod: 'common',
  kind: 'desk',
  full: true,
  name: 'Start of shift',
  tab: 'Start of shift',
  icon: 'cash',
  render() {
    const ok = S.shiftOk;
    return `<div class="kiosk"><div class="kioskbody"><div class="card pad col" style="width:min(520px,100%);gap:16px"><div class="row">${av('Ravi Kumar', { size: 48 })}<div><h2 style="font-size:22px">Start your shift, Ravi</h2><small class="muted">Counter 1 · Sat 19 Dec, 6:56 AM</small></div></div>
  <div><b style="font-size:17px">How much cash is in the drawer?</b><p class="t2" style="margin:4px 0 0">You counted ₹4,530 at last night's day close.</p></div>
  <button class="preset ${ok === true ? 'on' : ''}" data-a="shiftok" data-v="1"><span class="pickmark r ${ok === true ? 'on' : ''}"></span><span><b style="display:block">Yes, ₹4,530 is there</b><small class="muted">Most days. One tap and you are billing.</small></span></button>
  <button class="preset ${ok === false ? 'on' : ''}" data-a="shiftok" data-v="0"><span class="pickmark r ${ok === false ? 'on' : ''}"></span><span><b style="display:block">No, the amount is different</b><small class="muted">Enter what you count and say why</small></span></button>
  ${ok === false ? `${field('Cash in the drawer now', '₹4,480')}${field('What happened?', 'Gave ₹50 change to the milk man', { area: 1 })}<div class="warnbox">₹50 less than last night. The owner will see this note.</div>` : ''}
  ${btn('Start shift', { pri: 1, lg: 1, a: 'go', v: 'f-bill', dis: ok === null })}<button class="linkbtn" data-a="go" data-v="common-signin">Not Ravi? Sign out</button></div></div></div>`;
  },
});
const DEN = [
  [500, 500],
  [200, 200],
  [100, 100],
  [50, 50],
  [20, 20],
  [10, 10],
  ['coins', 1],
];
scr({
  id: 'common-close',
  mod: 'common',
  kind: 'desk',
  name: 'Day close and cash count',
  tab: 'Day close',
  icon: 'day',
  sub: 'Counter 1 · Sat 19 Dec · Ravi Kumar counting, Anand T checking',
  render() {
    const counted = DEN.reduce(
        (a, [k, v]) => a + (parseFloat(S.counts[k]) || 0) * v,
        0,
      ),
      expected = 20910,
      diff = counted - expected;
    if (S.closed)
      return `<div class="content" style="align-items:center"><div class="card pad col" style="max-width:520px;width:100%;align-items:center;text-align:center;gap:14px"><div class="avatar" style="width:64px;height:64px;background:var(--ok-soft);color:var(--ok)">${ic('check', 2.4)}</div><h2 style="font-size:20px">The day is closed</h2><p class="t2" style="margin:0">Sales ₹86,450 · 212 bills · Cash counted ${money(counted)}. The summary went to the owner.</p><div class="row">${btn('Print summary', { icon: 'print' })}${btn('Back to the counter', { pri: 1, a: 'reopen' })}</div></div></div>`;
    return `<div class="content"><div class="row wrap"><span class="t2" style="flex:1">Counter 1 · Sat 19 Dec · Ravi Kumar counting, Anand T checking</span>${btn('Cancel', { a: 'go', v: 'f-bill' })}</div><div class="g2">${card('Count the cash in the drawer', `${DEN.map(([k, v]) => `<div class="denom"><b>${k === 'coins' ? 'Coins' : '₹' + k}</b>${k === 'coins' ? `<input class="field" inputmode="numeric" data-in="count" data-v="${k}" data-key="c${k}" value="${esc(S.counts[k])}" aria-label="Coins total in rupees" placeholder="Total ₹">` : `<div class="qty"><button data-a="den" data-v="${k}|-1" aria-label="One less ₹${k}">−</button><input class="field" style="width:60px;height:32px;border:0;text-align:center" inputmode="numeric" data-in="count" data-v="${k}" data-key="c${k}" value="${esc(S.counts[k])}" aria-label="Number of ₹${k} notes"><button data-a="den" data-v="${k}|1" aria-label="One more ₹${k}">+</button></div>`}<span class="num" style="text-align:right">${money((parseFloat(S.counts[k]) || 0) * v)}</span></div>`).join('')}${kv('Counted', money(counted), { strong: 1, big: 1 })}`, '', { sub: 'Count each kind of note and tap + or −. Coins go in as one amount.' })}
  <div class="col" style="gap:16px">${card(
    'Cash check',
    `${kv('Opening cash <small class="muted">Counted at 6:56 AM</small>', '₹4,530', { line: false })}${kv('Cash sales', '+ ₹28,620', { cls: 'up' })}${kv('Cash spent <small class="muted">5 entries</small>', '− ₹12,240', { cls: 'down' })}${kv('Cash there should be', '₹20,910', { strong: 1 })}<div class="row" style="border-top:1px solid var(--border);padding-top:10px"><span style="flex:1">Counted ${money(counted)} against ₹20,910</span>${chip(diff === 0 ? 'Matches' : (diff < 0 ? 'Short by ' : 'Extra ') + money(Math.abs(diff)), diff === 0 ? 'ok' : Math.abs(diff) <= 100 ? 'warn' : 'bad')}</div>
  ${diff !== 0 ? `<label class="lab">Reason for the difference, needed to close<textarea class="field" data-in="reason" data-key="reason" placeholder="For example, change given without a bill">${esc(S.reason)}</textarea></label>` : ''}<div class="col" style="gap:6px"><span class="lab">Leave in the drawer for tomorrow</span>${seg(
    'float',
    S.float,
    [
      ['₹5,000', '₹5,000'],
      ['₹3,000', '₹3,000'],
      ['Nothing', 'Nothing'],
    ],
  )}</div>${kv('Take to the bank <small class="muted">Anand T deposits it in the morning</small>', money(Math.max(0, counted - (S.float === 'Nothing' ? 0 : parseInt(S.float.replace(/\D/g, ''))))))}`,
  )}
  ${card('', `${kv('Sales', '₹86,450', { line: false })}${kv('UPI and card', '₹57,830')}${kv('Bills', '212')}<div class="row">${btn('Print summary', { icon: 'print' })}<button class="btn pri" style="flex:1" data-a="closeday" ${diff !== 0 && !S.reason.trim() ? 'disabled style="flex:1;opacity:.55"' : ''}>Close the day</button></div>${diff !== 0 && !S.reason.trim() ? '<small class="muted">Add a reason for the difference to close the day.</small>' : ''}`)}</div></div></div>`;
  },
});
const kotPaper = (w) =>
  `<div class="receipt ${w === '58 mm' ? 'r58' : ''}"><div class="rl2 rbig"><span>KOT K-118</span><span>8:42 PM</span></div><div class="rc" style="font-size:22px;font-weight:800;margin:6px 0">TABLE 6</div><div class="rl2"><span>Dine in, 3 guests</span><span>Karthik</span></div><div class="rl2"><span>Main kitchen</span><span>New order</span></div><div class="rdash"></div>${[
    [2, 'Masala dosa', 'Less oil'],
    [1, 'Chicken biryani', ''],
    [2, 'Filter coffee', '1 without sugar'],
  ]
    .map(
      ([q, n, note]) =>
        `<div class="rl2" style="font-size:1.25em;font-weight:700"><span style="width:28px">${q}</span><span style="flex:1">${n}</span></div>${note ? `<div style="padding-left:28px">» ${note}</div>` : ''}`,
    )
    .join('')}<div class="rdash"></div><div class="rc">5 items</div></div>`;
scr({
  id: 'common-prints',
  mod: 'common',
  kind: 'desk',
  name: 'Printed bill and KOT',
  tab: 'Printed bill and KOT',
  icon: 'print',
  render() {
    return `<div class="content">${intro('Actual size at 58 mm and 80 mm. The kitchen ticket uses big type for the table and quantity, and no prices.')}<div class="prints">${[
      [
        'Bill, 80 mm',
        'About 48 letters a line',
        receipt('80 mm', { lang: 'English' }),
      ],
      [
        'Bill, 58 mm',
        'About 32 letters a line',
        receipt('58 mm', { lang: 'English' }),
      ],
      [
        'Kitchen ticket, 80 mm',
        'Notes print under each item',
        kotPaper('80 mm'),
      ],
      ['Kitchen ticket, 58 mm', 'Same order, narrow roll', kotPaper('58 mm')],
    ]
      .map(
        ([a, b, c]) =>
          `<div class="col" style="gap:8px;align-items:center"><div style="text-align:center"><b>${a}</b><div class="muted" style="font-size:12px">${b}</div></div>${c}</div>`,
      )
      .join('')}</div></div>`;
  },
});
scr({
  id: 'common-notif',
  mod: 'common',
  kind: 'desk',
  name: 'Notifications',
  icon: 'bell',
  render() {
    const f = G('nf', 'All'),
      list = NOTES.filter(
        (n) => f === 'All' || (f === 'Unread' ? !S.read[n[0]] : n[6] === f),
      );
    const unread = NOTES.filter((n) => !S.read[n[0]]).length;
    return `<div class="content"><div class="row wrap"><span class="t2" style="flex:1">${unread ? unread + ' need a look' : 'All read'}</span>${btn('Mark all read', { a: 'readall' })}</div>${gseg('nf', 'All', ['All', 'Unread', 'Kitchen', 'Stock', 'System', 'Staff'])}
  ${card('', list.length ? list.map(notifRow).join('') : `<div class="empty"><b>All caught up</b><div>Nothing here needs you right now.</div></div>`, '', { flush: 1 })}<button class="linkbtn" style="align-self:flex-start" data-a="go" data-v="set-rules">Choose what you get told about</button></div>`;
  },
});
scr({
  id: 'common-search',
  mod: 'common',
  kind: 'desk',
  name: 'Search and commands',
  tab: 'Search',
  icon: 'search',
  render() {
    return `<div class="content">${intro('Press Ctrl K on any screen, or tap the search bar at the top. Try typing paneer, 18342 or Ravi.', btn('Open search', { pri: 1, a: 'cmd' }))}<div class="card" style="max-width:640px;width:100%;align-self:center;overflow:hidden"><div class="row" style="padding:14px 16px;border-bottom:1px solid var(--border)">${ic('search').replace('<svg', '<svg width="20" height="20"')}<input class="cmdin" data-in="cmdQ" data-key="cmdQ2" value="${esc(S.cmdQ)}" placeholder="Search items, bills, staff or actions" aria-label="Search"><kbd class="kbd">Esc</kbd></div><div class="cmdlist">${cmdList()}</div><div class="row muted" style="padding:10px 16px;border-top:1px solid var(--border);font-size:12px;gap:16px;flex-wrap:wrap"><span><kbd class="kbd">↑ ↓</kbd> move</span><span><kbd class="kbd">Enter</kbd> open</span><span><kbd class="kbd">Ctrl K</kbd> open this from any screen</span></div></div></div>`;
  },
});
scr({
  id: 'common-token',
  mod: 'common',
  kind: 'desk',
  full: true,
  name: 'Customer token screen',
  tab: 'Token screen',
  icon: 'tv',
  render() {
    const ready = [124, 121, 118, 117, 115, 112],
      prep = [
        [125, 'About 5 min'],
        [126, 'About 8 min'],
        [127, 'About 10 min'],
        [128, 'About 12 min'],
        [129, 'About 15 min'],
      ];
    return `<div class="tokens"><div class="row" style="padding:20px 32px"><div class="logo">R</div><b style="flex:1;font-size:22px">[Restaurant name]</b><b style="font-size:26px">8:42 PM</b></div><div class="tokgrid"><section class="tokready"><h2>Ready, please collect</h2><div class="tokbig">${ready[0]}<small>Just ready</small></div><div class="toklist">${ready
      .slice(1)
      .map((n) => `<span>${n}</span>`)
      .join(
        '',
      )}</div></section><section class="tokprep"><h2>Being prepared</h2>${prep.map(([n, t]) => `<div class="row tokrow"><b>${n}</b><span class="muted">${t}</span></div>`).join('')}</section></div><p class="muted" style="text-align:center;padding:16px">Your token number is on your bill. Tokens leave the screen 10 minutes after they are ready.</p></div>`;
  },
});
scr({
  id: 'common-states',
  mod: 'common',
  kind: 'desk',
  name: 'Empty, loading and error states',
  tab: 'States',
  icon: 'grid',
  render() {
    return `<div class="content">${intro('Every screen uses these same six patterns, so staff learn them once.')}<div class="g2e">
  ${card('Empty', `<div class="empty" style="border:1px dashed var(--border);border-radius:12px"><b>No bills on hold</b><div>Hold a bill to keep it here while the table decides.</div><div style="margin-top:10px">${btn('Start a new bill', { pri: 1, a: 'go', v: 'f-bill' })}</div></div>`, '', { sub: 'When there is nothing yet. Say why, and offer the next step.' })}
  ${card('Loading', `<div class="col" style="gap:10px"><small class="muted">Loading today's sales…</small><div class="skel" style="width:60%"></div><div class="skel"></div><div class="skel" style="height:80px"></div></div>`, '', { sub: 'Show the shape of what is coming. Never a blank screen.' })}
  ${card('Error', `<div class="warnbox" style="background:var(--danger-soft);color:var(--danger);flex-direction:column;align-items:flex-start"><b>Couldn't load the sales report</b><span>The main computer did not answer. Your bills are safe.</span><div class="row">${btn('Try again', { sm: 1 })}${btn('Details', { sm: 1 })}</div></div>`, '', { sub: 'Say what failed in plain words, and what to do.' })}
  ${card('Main computer not reachable', `<div class="warnbox" style="width:100%"><b style="flex:1">Not connected to the main computer. Bills are saved here and will send when it is back.</b>${chip('3 waiting', 'warn')}</div>`, '', { sub: 'A bar across the top of every screen while it lasts.' })}
  ${card('Saved', `<div class="toast" style="position:static;transform:none;align-self:flex-start">${ic('check')}Bill 18342 sent to the printer <button class="linkbtn" style="color:inherit;text-decoration:underline">Undo</button></div>`, '', { sub: 'A short message at the bottom. It goes away on its own.' })}
  ${card('Needs a manager', `<div class="card pad col" style="background:var(--surface2)"><b>Cancelling a bill needs a manager</b><span class="t2">Ask Anand or the owner to enter their PIN here.</span>${btn('Enter manager PIN', { pri: 1, style: 'align-self:flex-start' })}</div>`, '', { sub: 'When a role is not allowed. Offer the way through, not just a no.' })}</div>
  ${card(
    'Rules for every screen',
    [
      [
        'Touch size',
        'Anything tapped at the counter or on a phone is at least 44 px tall.',
      ],
      [
        'One main button',
        'Each screen has one filled button in the theme colour for its main step. Others are outlined.',
      ],
      [
        'Words, not codes',
        'Messages say what happened and what to do. No error numbers on screen.',
      ],
    ]
      .map(([a, b]) =>
        kv(a, `<span class="t2" style="font-weight:400">${b}</span>`),
      )
      .join(''),
  )}</div>`;
  },
});
/* common phone */
scr({
  id: 'common-ph-signin',
  mod: 'common',
  kind: 'phone',
  name: 'Sign in with PIN',
  desc: 'Pick your name, then your PIN',
  icon: 'lock',
  render() {
    const who = PEOPLE.find((p) => p[0] === S.who) || PEOPLE[1];
    return phone(
      phHead('[Restaurant name]', 'Captain app · Wi-Fi connected'),
      `<div class="col" style="gap:14px;align-items:center"><b>Pick your name, then your PIN</b><div class="who" style="width:100%">${PEOPLE.filter(
        (p) =>
          ['Karthik', 'Anand', 'Imran', 'Divya', 'Ravi', 'Prakash'].includes(
            p[0],
          ),
      )
        .map(
          ([k, n, r]) =>
            `<button class="${S.who === k ? 'on' : ''}" data-a="who" data-v="${k}"><span class="avatar">${ini(n)}</span>${k}</button>`,
        )
        .join('')}</div><b>PIN for ${who[1]}</b>${pinPad('phkey')}</div>`,
    );
  },
});
scr({
  id: 'common-ph-pair',
  mod: 'common',
  kind: 'phone',
  name: 'Pair this phone',
  desc: 'Scan, confirm, then wait for approval',
  icon: 'wifi',
  render() {
    const st = S.pairStep;
    const body =
      st === 0
        ? `<small class="muted">Step 1 of 3, scan</small><div class="scanbox">${qr(150)}<span class="scanline"></span></div><p class="t2" style="text-align:center;margin:0">Point at the code on the main computer, in Settings, Devices</p>${chip('Code found, continue', 'ok')}${btn('Continue', { pri: 1, a: 'pair', v: '1' })}<button class="linkbtn" data-a="pair" data-v="1">Type the address instead</button>`
        : st === 1
          ? `<small class="muted">Step 2 of 3, confirm</small>${card('Joining', `<b>[Restaurant name], [Branch name]</b><span class="mono" style="font-size:12px">http://192.168.1.10:8080</span><small class="muted">Outside the restaurant: https://[your-address]</small>`)}${field('Name for this phone', 'Karthik phone')}<div class="col" style="gap:6px"><span class="lab">Use it for</span>${gseg('puse', 'Taking orders', ['Taking orders', 'Kitchen', 'Owner'])}</div>${btn('Ask to join', { pri: 1, a: 'pair', v: '2' })}`
          : `<small class="muted">Step 3 of 3, approval</small><div class="col" style="align-items:center;text-align:center;gap:10px;padding:20px 0"><div class="spinner"></div><b>Waiting for approval</b><p class="t2" style="margin:0">Ask the owner or manager to approve "Karthik phone" on the main computer, in Settings, Devices.</p></div>${btn('Approved? Check again', { pri: 1, a: 'go', v: 'set-devices' })}${btn('Start again', { a: 'pair', v: '0' })}`;
    return phone(
      phHead(
        'Pair this phone',
        '',
        '',
        st ? { back: 1, backA: 'pair', backV: String(st - 1) } : {},
      ),
      `<div class="col" style="gap:12px;align-items:stretch">${body}</div>`,
    );
  },
});
scr({
  id: 'common-ph-offline',
  mod: 'common',
  kind: 'phone',
  name: 'Offline',
  desc: 'Keep taking orders when the Wi-Fi drops',
  icon: 'wifi',
  render() {
    return phone(
      phHead('My tables', 'Karthik V · Captain'),
      `<div class="col" style="gap:12px"><div class="warnbox" style="flex-direction:column;align-items:flex-start;gap:4px"><b>Not connected to the main computer</b><span>Keep taking orders. They are saved on this phone and will go to the kitchen when the connection is back.</span><small>${G('tried', false) ? 'Still not connected' : 'Trying again every 10 seconds'}</small>${btn('Try now', { sm: 1, a: 'gsw', v: 'tried', d: 0 })}</div>
  <b>Waiting to send</b>${[
    ['T6', '2 Masala dosa, 2 Filter coffee', 'Saved 8:42 PM'],
    ['T9', '1 Chicken biryani', 'Saved 8:44 PM'],
  ]
    .map(
      ([t, a, b]) =>
        `<div class="card row" style="padding:12px"><span class="chip info" style="width:40px;justify-content:center">${t}</span><span style="flex:1"><b>${a}</b><small class="muted" style="display:block">${b}</small></span>${chip('Not sent', 'warn')}</div>`,
    )
    .join('')}
  <b>Your tables</b>${[
    ['T2', 'Eating', 'Bill printed 8:20 PM'],
    ['T4', 'Ordered 8:31 PM', '5 items'],
  ]
    .map(
      ([t, a, b]) =>
        `<div class="card row" style="padding:12px"><span class="chip grey" style="width:40px;justify-content:center">${t}</span><span style="flex:1"><b>${a}</b><small class="muted" style="display:block">${b}</small></span>${chip('Sent', 'ok')}</div>`,
    )
    .join('')}</div>`,
      phNav(
        [
          ['t', 'Tables', 'grid', 'common-ph-offline'],
          ['n', 'Alerts', 'bell', 'common-ph-notif'],
          ['p', 'Pair', 'wifi', 'common-ph-pair'],
        ],
        't',
      ),
    );
  },
});
scr({
  id: 'common-ph-notif',
  mod: 'common',
  kind: 'phone',
  name: 'Notifications, phone',
  desc: "The same alerts on the owner's phone",
  icon: 'bell',
  render() {
    const f = G('pnf', 'All'),
      list = NOTES.filter(
        (n) => f === 'All' || (f === 'Unread' ? !S.read[n[0]] : n[6] === f),
      );
    return phone(
      phHead(
        'Notifications',
        'Owner phone',
        btn('Mark all read', { sm: 1, a: 'readall' }),
      ),
      `<div class="col" style="gap:12px">${gseg('pnf', 'All', ['All', 'Unread', 'Kitchen', 'Stock', 'System', 'Staff'])}<div class="card" style="overflow:hidden">${list.length ? list.map(notifRow).join('') : `<div class="empty"><b>All caught up</b><div>Nothing here needs you right now.</div></div>`}</div></div>`,
      phNav(
        [
          ['t', 'Tables', 'grid', 'common-ph-offline'],
          ['n', 'Alerts', 'bell', 'common-ph-notif'],
          ['p', 'Pair', 'wifi', 'common-ph-pair'],
        ],
        'n',
      ),
    );
  },
});
Object.assign(ACT, {
  who: (v) => {
    S.who = v;
    S.pin = '';
    S.g.wrongpin = false;
  },
  key: (v) => {
    if (v === '⌫') S.pin = S.pin.slice(0, -1);
    else if (S.pin.length < 4) S.pin += v;
    if (S.pin.length === 4) {
      if (S.pin === '0000') {
        S.g.wrongpin = true;
        S.pin = '';
        return;
      }
      S.pin = '';
      S.g.wrongpin = false;
      ACT.go(S.who === 'Prakash' ? 'kitchen-display' : 'common-shift');
    }
  },
  phkey: (v) => {
    if (v === '⌫') S.pin = S.pin.slice(0, -1);
    else if (S.pin.length < 4) S.pin += v;
    if (S.pin.length === 4) {
      S.pin = '';
      ACT.phgo('common-ph-offline');
      toast('Signed in');
    }
  },
  signed: () => {
    ACT.go('rep-dash');
  },
  setupgo: (v) => {
    S.setupStep = +v;
  },
  shiftok: (v) => {
    S.shiftOk = v === '1';
  },
  den: (v) => {
    const [k, d] = v.split('|');
    S.counts[k] = String(Math.max(0, (parseInt(S.counts[k]) || 0) + +d));
  },
  float: (v) => {
    S.float = v;
  },
  closeday: () => {
    S.closed = true;
    window.scrollTo(0, 0);
  },
  reopen: () => {
    S.closed = false;
    ACT.go('f-bill');
  },
  pair: (v) => {
    S.pairStep = +v;
  },
});
Object.assign(INP, {
  count: (el) => {
    S.counts[el.dataset.v] = el.value.replace(/[^0-9.]/g, '');
  },
  reason: (el) => {
    const had = !!S.reason.trim();
    S.reason = el.value;
    return had === !!S.reason.trim();
  },
});

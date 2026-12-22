/* ---------- staff ---------- */
const TEAM = [
  ['Anand T', 'Manager', 'Front', 'General 10 to 7', '9:52 AM', 'here'],
  ['Ravi Kumar', 'Cashier', 'Front', 'Morning 7 to 3', '6:56 AM', 'here'],
  ['Selvi M', 'Head cook', 'Kitchen', 'Morning 7 to 3', '6:48 AM', 'here'],
  ['Arun P', 'Cook', 'Kitchen', 'Morning 7 to 3', '7:24 AM', 'late'],
  ['Murugan S', 'Tandoor cook', 'Kitchen', 'Evening 3 to 11', '3:00 PM', 'not'],
  [
    'Lakshmi R',
    'Kitchen helper',
    'Kitchen',
    'Morning 7 to 3',
    '6:59 AM',
    'here',
  ],
  [
    'Karthik V',
    'Captain',
    'Front',
    'Split 7 to 11, 5 to 10',
    '6:58 AM',
    'here',
  ],
  ['Divya N', 'Waiter', 'Front', 'Sick leave', '', 'off'],
  ['Imran K', 'Waiter', 'Front', 'Morning 7 to 3', '', 'not'],
  ['Prakash J', 'Juice counter', 'Front', 'Morning 7 to 3', '7:18 AM', 'late'],
  ['Meena A', 'Cleaner', 'Kitchen', 'Week off', '', 'off'],
  ['Suresh B', 'Store keeper', 'Office', 'General 10 to 7', '9:58 AM', 'here'],
];
const tState = {
  here: ['ok', 'Here'],
  late: ['warn', 'Came late'],
  not: ['grey', 'Not in yet'],
  off: ['info', 'Away'],
};
Object.assign(S, {
  leaves: [
    [
      'Imran K',
      'Casual leave',
      'Thu 24 Dec, 1 day',
      'Family function in Vellore',
      '6 of 8 casual leave days left',
      '',
    ],
    [
      'Murugan S',
      'Earned leave',
      'Mon 28 Dec to Sat 2 Jan, 6 days',
      'Going to my native place',
      '11 earned leave days left',
      '',
    ],
    [
      'Lakshmi R',
      'Half day',
      'Tue 22 Dec, afternoon',
      'Hospital visit with my mother',
      '3 of 8 casual leave days left',
      '',
    ],
    [
      'Divya N',
      'Sick leave',
      'Fri 18 to Sat 19 Dec, 2 days',
      "Fever, will send the doctor's note",
      '4 of 6 sick leave days left',
      'ok',
    ],
  ],
  appr: {},
  kpin: '',
  kdone: false,
  attSel: 19,
  perms: {},
});
scr({
  id: 'staff-team',
  mod: 'staff',
  kind: 'desk',
  name: 'Team',
  icon: 'staff',
  sub: '12 staff · Saturday, 19 December',
  render() {
    const f = G('tf', 'Everyone'),
      t = G('tt', 'Any'),
      q = G('tq', '').toLowerCase();
    const list = TEAM.filter(
      (r) =>
        (f === 'Everyone' || r[2] === f) &&
        (t === 'Any' ||
          (t === 'Here'
            ? r[5] === 'here' || r[5] === 'late'
            : t === 'Not in yet'
              ? r[5] === 'not'
              : r[5] === 'off')) &&
        (!q || r[0].toLowerCase().includes(q)),
    );
    const c = (k) => TEAM.filter((r) => r[5] === k).length;
    return `<div class="content"><div class="row wrap"><span class="t2" style="flex:1">12 staff · Saturday, 19 December</span><select class="field" style="width:160px"><option>[Branch name]</option></select>${btn('+ Add staff', { pri: 1, a: 'go', v: 'staff-profile' })}</div>
  ${kpis([
    ['Here today', c('here') + c('late'), 'Checked in at the counter', 'up'],
    ['Came late', c('late'), 'After shift start plus 10 minutes'],
    ['Not in yet', c('not'), 'Shift has started'],
    ['On leave or week off', c('off'), 'Approved'],
  ])}
  <div class="row wrap"><label class="search" style="display:flex;flex:1 1 200px;max-width:300px">${ic('search')}<input placeholder="Search staff" data-in="gin" data-v="tq" data-key="tq" value="${esc(G('tq', ''))}" aria-label="Search staff"></label>${gseg('tf', 'Everyone', ['Everyone', 'Kitchen', 'Front', 'Office'])}${gseg('tt', 'Any', ['Any', 'Here', 'Not in yet', 'Away'])}</div>
  ${card(
    '',
    list.length
      ? tbl(
          ['Name', 'Role', 'Branch', 'Shift today', 'Today', ''],
          list.map((r) => [
            `<div class="row">${av(r[0])}<b>${r[0]}</b></div>`,
            r[1],
            '<span class="t2">[Branch name]</span>',
            r[3],
            `${chip(tState[r[5]][1], tState[r[5]][0])}${r[4] ? ` <small class="muted">${r[4]}</small>` : ''}`,
            btn('Open', { sm: 1, a: 'go', v: 'staff-profile' }),
          ]),
        )
      : '<div class="empty">Nobody matches these filters.</div>',
    '',
    { flush: 1 },
  )}</div>`;
  },
});
scr({
  id: 'staff-profile',
  mod: 'staff',
  kind: 'desk',
  name: 'Staff profile',
  tab: 'Profile',
  icon: 'user',
  sub: 'Ravi Kumar',
  render() {
    return `<div class="content"><div class="row wrap"><div class="row" style="flex:1;min-width:220px">${av('Ravi Kumar', { size: 56 })}<div><h2 style="font-size:22px;margin:0">Ravi Kumar</h2><span class="t2">Cashier · [Branch name]</span> ${chip('Active', 'ok')} <small class="muted">Since 12 Jun 2023</small></div></div>${btn('Deactivate', { danger: 1 })}${btn('Save changes', { pri: 1 })}</div>
  ${g2(
    card(
      'Details',
      `<div class="g2e">${field('Phone', '[Phone number]')}${pick('Role', ['Cashier', 'Manager', 'Captain', 'Waiter', 'Cook'], 'Cashier')}${pick('Week off', ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], 'Tuesday')}<div class="col" style="gap:6px"><span class="lab">Check-in PIN</span><div class="row"><span class="dots" style="justify-content:flex-start">${'<i class="f"></i>'.repeat(4)}</span>${btn('Reset PIN', { sm: 1 })}</div></div>${field('Emergency contact', '[Name] · [Phone number]')}</div>`,
    ) +
      card(
        'ID proof',
        `<div class="row wrap"><div class="photo" style="width:180px;height:110px">${ic('user')}<span>Aadhaar</span></div><div class="col" style="flex:1;min-width:200px">${field('Aadhaar number', 'XXXX XXXX 4821', { hint: 'Only the last 4 digits are kept.' })}${btn('Replace photo', { sm: 1, style: 'align-self:flex-start' })}</div></div>`,
      ) +
      card(
        'Salary',
        `<div class="row"><b style="font-size:26px">₹18,000</b><span class="t2">a month</span></div>${tbl(
          ['From', '#Monthly salary', '#Change', 'Note'],
          [
            [
              '1 Apr 2026',
              '₹18,000',
              '<span class="up">+ ₹1,500</span>',
              'Yearly raise',
            ],
            [
              '1 Apr 2025',
              '₹16,500',
              '<span class="up">+ ₹1,500</span>',
              'Yearly raise',
            ],
            ['12 Jun 2023', '₹15,000', '', 'Joined as cashier'],
          ],
        )}<small class="muted">Paid by bank transfer to the account ending 0921.</small>`,
        btn('Change salary', { sm: 1 }),
      ),
    card(
      'Leave left this year',
      [
        ['Casual leave', 4, 8],
        ['Sick leave', 5, 6],
        ['Earned leave', 9, 12],
      ]
        .map(
          ([l, a, b]) =>
            `<div class="col" style="gap:6px"><div class="row"><span style="flex:1">${l}</span><small class="muted">${a} of ${b} days left</small></div>${bar((a / b) * 100)}</div>`,
        )
        .join(''),
    ) +
      card(
        'Advances',
        `<div class="card pad col" style="background:var(--surface2);gap:4px"><div class="row"><b style="flex:1">Festival advance</b><b>₹6,000</b></div><small class="muted">Given 2 Nov · ₹1,500 taken back each month</small>${bar(50)}<small>₹3,000 still to recover, 2 more months</small></div>${btn('+ Give an advance', { sm: 1, soft: 1, a: 'go', v: 'staff-leave', style: 'align-self:flex-start' })}`,
        btn('All advances', { sm: 1, a: 'go', v: 'staff-leave' }),
      ) +
      card(
        'Payslips',
        [
          ['November 2026', '₹15,750'],
          ['October 2026', '₹16,500'],
        ]
          .map(([a, b]) => kv(a, b))
          .join('') +
          btn('Open payslips', {
            sm: 1,
            a: 'go',
            v: 'staff-payslip',
            style: 'align-self:flex-start',
          }),
      ),
  )}</div>`;
  },
});
const PERMS = [
  [
    'Billing',
    [
      ['bill.create', 'Make bills'],
      ['bill.reprint', 'Reprint a bill'],
      ['bill.cancel', 'Cancel a bill'],
      ['discount.give', 'Give a discount'],
    ],
  ],
  [
    'Kitchen',
    [
      ['kitchen.view', 'See the kitchen screen'],
      ['kot.cancel', 'Cancel a KOT'],
    ],
  ],
  [
    'Menu',
    [
      ['menu.stock', 'Switch items off'],
      ['menu.edit', 'Change items and prices'],
    ],
  ],
  [
    'Inventory',
    [
      ['purchase.create', 'Enter purchases'],
      ['stock.adjust', 'Post stock counts and wastage'],
    ],
  ],
  [
    'Staff',
    [
      ['staff.view', 'See staff details'],
      ['attendance.edit', 'Fix attendance'],
      ['leave.approve', 'Approve leave and advances'],
      ['payroll.run', 'Run payroll'],
    ],
  ],
  [
    'Reports and settings',
    [
      ['reports.view', 'See sales reports'],
      ['expenses.add', 'Add expenses'],
      ['settings.edit', 'Change settings'],
    ],
  ],
];
const ROLES = [
  ['Owner', '1 person', 99],
  ['Manager', '1 person', 15],
  ['Cashier', '2 people', 6],
  ['Captain and waiter', '3 people', 3],
  ['Cook', '3 people', 2],
  ['Store keeper', '1 person', 4],
  ['Helper and cleaner', '2 people', 1],
];
scr({
  id: 'staff-roles',
  mod: 'staff',
  kind: 'desk',
  name: 'Roles and permissions',
  tab: 'Roles',
  icon: 'shield',
  render() {
    const cur = G('role', 2),
      all = PERMS.flatMap((p) => p[1]),
      base = ROLES[cur][2],
      locked = cur === 0;
    const on = (k, i) =>
      locked
        ? true
        : S.perms[k + cur] !== undefined
          ? S.perms[k + cur]
          : i < base;
    let idx = 0;
    const cnt = all.filter((p, i) => on(p[0], i)).length;
    return `<div class="content">${intro('Choose what each role is allowed to do.', btn('+ New role', { pri: 1 }))}<div class="supgrid">
  ${card('Roles', ROLES.map(([n, c], i) => `<button class="suprow ${cur === i ? 'on' : ''}" data-a="gset" data-v="role|${i}"><span style="flex:1"><b>${n}</b><small class="muted" style="display:block">${c}</small></span>${i === 0 ? chip('Everything', 'info') : ''}</button>`).join(''))}
  ${card(
    ROLES[cur][0],
    `${locked ? '<div class="warnbox" style="background:var(--p-soft);color:var(--p-text)">The owner can always do everything. This can\'t be changed.</div>' : ''}${PERMS.map(
      ([g, ps]) =>
        `<div class="col" style="gap:0"><small class="muted" style="font-weight:700;text-transform:uppercase;letter-spacing:.05em;margin-top:8px">${g}</small>${ps
          .map(([k, l]) => {
            const i = idx++,
              o = on(k, i);
            return `<div class="row" style="padding:8px 0;border-top:1px solid var(--border)"><span style="flex:1">${l} <small class="muted mono">${k}</small></span><button class="switch ${o ? 'on' : ''}" role="switch" aria-checked="${o}" ${locked ? 'disabled style="opacity:.6"' : ''} data-a="perm" data-v="${k}|${cur}|${o ? 0 : 1}" aria-label="${l}"></button></div>`;
          })
          .join('')}</div>`,
    ).join('')}`,
    chip(`${cnt} of ${all.length} allowed`, 'info'),
  )}</div></div>`;
  },
});
const SHIFT = {
  M: ['Morning', 'sh m'],
  E: ['Evening', 'sh e'],
  G: ['General', 'sh g'],
  S: ['Split', 'sh s'],
  O: ['Week off', 'sh o'],
  L: ['Leave', 'sh l'],
};
const RPAT = [
  'GGGGGOG',
  'MOMMMMM',
  'MMMOMMM',
  'MMMMOMM',
  'EEEEEEO',
  'MLMMMOM',
  'SSSSSSO',
  'LMMMMOM',
  'EEELEEO',
  'MMMMMMO',
  'OMMMMMM',
];
scr({
  id: 'staff-roster',
  mod: 'staff',
  kind: 'desk',
  name: 'Shifts and roster',
  tab: 'Shifts and roster',
  icon: 'clock',
  sub: 'Week of 21 to 27 December',
  render() {
    const days = [
        'Mon 21',
        'Tue 22',
        'Wed 23',
        'Thu 24',
        'Fri 25',
        'Sat 26',
        'Sun 27',
      ],
      names = TEAM.slice(0, 11);
    const cell = (i, d) => S.g['rs' + i + d] || RPAT[i][d];
    return `<div class="content">${intro('Plan who works which shift each day.', `<div class="row wrap">${btn('Copy last week', { icon: 'copy' })}${btn('Share roster', { icon: 'share' })}${btn('Publish roster', { pri: 1, toast: 'Roster published. Staff see it on their phones.' })}</div>`)}
  ${card(
    'Shift templates',
    `<div class="shgrid">${[
      ['Morning', '7:00 AM to 3:00 PM', '8 h', 'm'],
      ['Evening', '3:00 PM to 11:00 PM', '8 h', 'e'],
      ['General', '10:00 AM to 7:00 PM', '9 h, 1 h break', 'g'],
      ['Split', '7 to 11 AM and 5 to 10 PM', '9 h', 's'],
    ]
      .map(
        ([a, b, c, k]) =>
          `<div class="card pad col" style="gap:4px;padding:14px"><span class="sh ${k}" style="align-self:flex-start">${a}</span><b>${b}</b><small class="muted">${c}</small></div>`,
      )
      .join('')}</div>`,
    btn('+ New shift', { sm: 1, soft: 1 }),
  )}
  ${card(
    'Week of 21 to 27 December',
    tbl(
      ['Staff', ...days],
      names
        .map((r, i) => [
          `<b>${r[0]}</b><div class="muted" style="font-size:12px">${r[1]}</div>`,
          ...days.map((_, d) => {
            const k = cell(i, d);
            return `<button class="${SHIFT[k][1]}" data-a="rcycle" data-v="${i}|${d}" aria-label="${r[0]}, ${days[d]}: ${SHIFT[k][0]}">${SHIFT[k][0]}</button>`;
          }),
        ])
        .concat([
          {
            c: [
              '<b>On duty</b>',
              ...days.map(
                (_, d) =>
                  `<b>${names.filter((_, i) => !'OL'.includes(cell(i, d))).length}</b>`,
              ),
            ],
          },
        ]),
      { cls: 'roster' },
    ),
    `<div class="row">${btn('‹ Last week', { sm: 1 })}${btn('Next week ›', { sm: 1 })}</div>`,
    { flush: 1, sub: 'Tap a cell to change the shift' },
  )}</div>`;
  },
});
const ATT = [
  [
    'Ravi Kumar',
    'Morning',
    '6:56 AM',
    '3:05 PM',
    '8 h 9 m',
    'Present',
    'PIN',
    'ok',
  ],
  [
    'Selvi M',
    'Morning',
    '6:48 AM',
    '4:52 PM',
    '10 h 4 m',
    'Overtime 2 h',
    'Selfie',
    'info',
  ],
  [
    'Arun P',
    'Morning',
    '7:24 AM',
    '3:02 PM',
    '7 h 38 m',
    'Late 24 min',
    'Selfie',
    'warn',
  ],
  [
    'Lakshmi R',
    'Morning',
    '6:59 AM',
    '11:02 AM',
    '4 h 3 m',
    'Half day',
    'PIN',
    'warn',
  ],
  ['Karthik V', 'Split', '6:58 AM', '—', 'In now', 'Present', 'PIN', 'ok'],
  ['Imran K', 'Morning', '—', '—', '—', 'Absent', '', 'bad'],
  ['Divya N', 'Morning', '—', '—', '—', 'Sick leave', '', 'info'],
  [
    'Prakash J',
    'Morning',
    '7:18 AM',
    '3:00 PM',
    '7 h 42 m',
    'Late 18 min',
    'Manual',
    'warn',
  ],
];
const MCODE = {
  P: ['ok', 'P'],
  H: ['warn', 'H'],
  A: ['bad', 'A'],
  L: ['info', 'L'],
  W: ['grey', 'W'],
  LT: ['warn', 'LT'],
  OT: ['info', 'OT'],
};
const MDAYS = [
  'P',
  'W',
  'P',
  'P',
  'P',
  'LT',
  'P',
  'P',
  'W',
  'P',
  'P',
  'H',
  'P',
  'P',
  'A',
  'L',
  'W',
  'P',
  'OT',
];
scr({
  id: 'staff-attendance',
  mod: 'staff',
  kind: 'desk',
  name: 'Attendance',
  icon: 'check',
  sub: 'Check-ins from the counter and phones',
  render() {
    const sel = S.attSel,
      code = MDAYS[sel - 1];
    return `<div class="content">${intro('Check-ins from the counter and phones, with every change recorded.', `<div class="row">${field('', '19 Dec 2026', { style: 'width:150px' })}${btn('Export month', { icon: 'download' })}</div>`)}
  ${card(
    'Saturday, 19 December',
    tbl(
      ['Staff', '#In', '#Out', '#Worked', 'Status', 'How'],
      ATT.map((r) => [
        `<div class="row">${av(r[0])}<div><b>${r[0]}</b><div class="muted" style="font-size:12px">${r[1]}</div>${r[0] === 'Prakash J' ? '<div style="font-size:12px" class="t2">Edited by Anand T, 3:10 PM: phone was not working</div>' : ''}</div></div>`,
        r[2],
        r[3],
        r[4],
        chip(r[5], r[7]),
        r[6] ? chip(r[6], 'grey') : '',
      ]),
    ),
    `<div class="row wrap">${chip('9 present', 'ok')}${chip('2 late', 'warn')}${chip('1 absent', 'bad')}</div>`,
    { flush: 1 },
  )}
  ${g2(
    card(
      'Ravi Kumar · December 2026',
      `<div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<small class="muted" style="text-align:center">${d}</small>`).join('')}${'<span></span>'.repeat(1)}${MDAYS.map((c, i) => `<button class="calday ${sel === i + 1 ? 'on' : ''}" data-a="attsel" data-v="${i + 1}"><small>${i + 1}</small><span class="chip ${MCODE[c][0]}" style="height:20px;padding:0 6px">${c}</span></button>`).join('')}</div><div class="legend">${['P present', 'H half day', 'A absent', 'L leave', 'W week off', 'LT late', 'OT overtime'].map((x) => `<span>${x}</span>`).join('')}</div>`,
      btn('Change', { sm: 1 }),
    ),
    card(
      `Fix ${sel} December`,
      `<div class="row wrap">${chip('Present 14', 'ok')}${chip('Half days 1', 'warn')}${chip('Absent 1', 'bad')}${chip('Overtime 2 h', 'info')}</div><div class="g2e">${field('In', code === 'A' || code === 'L' || code === 'W' ? '' : '6:56 AM', { ph: '—' })}${field('Out', code === 'A' || code === 'L' || code === 'W' ? '' : '3:02 PM', { ph: '—' })}</div>${pick('Mark as', ['Present', 'Half day', 'Absent', 'Leave', 'Week off', 'Late', 'Overtime'], { P: 'Present', H: 'Half day', A: 'Absent', L: 'Leave', W: 'Week off', LT: 'Late', OT: 'Overtime' }[code])}${field('Reason for change', '', { ph: 'Why is this being changed?' })}<small class="muted">Every change keeps who made it and when.</small>${btn('Save change', { pri: 1, style: 'align-self:flex-start', toast: 'Attendance updated' })}`,
    ),
  )}</div>`;
  },
});
scr({
  id: 'staff-kiosk',
  mod: 'staff',
  kind: 'desk',
  full: true,
  name: 'Counter check-in',
  tab: 'Counter check-in',
  icon: 'key',
  render() {
    const mode = G('kmode', 'PIN');
    return `<div class="kiosk"><div class="row" style="padding:20px 28px"><div class="logo">R</div><div style="flex:1"><b>[Restaurant name]</b><div class="muted" style="font-size:13px">Counter check-in · [Branch name]</div></div><div style="text-align:right"><b style="font-size:22px">6:56 AM</b><div class="muted" style="font-size:13px">Saturday, 19 December</div></div></div>
  <div class="kioskbody">${
    S.kdone
      ? `<div class="card pad col" style="align-items:center;text-align:center;max-width:460px;gap:14px">${av('Ravi Kumar', { size: 72 })}<h2 style="font-size:26px">Good morning, Ravi</h2><p class="t2" style="margin:0">Checked in at 6:56 AM for the Morning shift, 7 AM to 3 PM.</p>${btn('Done', { pri: 1, a: 'kreset' })}</div>`
      : `<div class="card pad col" style="align-items:center;gap:16px;width:min(460px,100%)">${gseg('kmode', 'PIN', ['PIN', 'Selfie'])}${
          mode === 'PIN'
            ? `<p class="t2" style="margin:0;text-align:center">Enter your 4-digit PIN to check in or out. Your first tap of the day checks you in, the next one checks you out.</p><div class="dots">${[0, 1, 2, 3].map((i) => `<i class="${i < S.kpin.length ? 'f' : ''}"></i>`).join('')}</div><div class="pin">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) => (k ? `<button data-a="kkey" data-v="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>` : '<span></span>')).join('')}</div><small class="muted">Forgot your PIN? Ask the manager to reset it.</small>`
            : `<div class="selfie">${ic('user')}</div><p class="t2" style="margin:0;text-align:center">Fit your face in the circle. The photo is kept with today's check-in.</p>${btn('Take photo and check in', { pri: 1, lg: 1, a: 'kok' })}`
        }</div>`
  }</div></div>`;
  },
});
scr({
  id: 'staff-leave',
  mod: 'staff',
  kind: 'desk',
  name: 'Leave and advances',
  icon: 'leave',
  render() {
    const adv = [
      ['Ravi Kumar', 'Given 2 Nov', 6000, 1500, 3000],
      ['Arun P', 'Given 5 Oct', 10000, 2000, 6000],
      ['Meena A', 'Given 12 Dec', 2000, 1000, 2000],
    ];
    return `<div class="content">${intro('Approve leave and track advances taken back from salary.', btn('Leave rules', { a: 'go', v: 'set-rules' }))}${g2e2(
      card(
        'Leave requests',
        S.leaves
          .map(
            ([n, k, w, why, left, st], i) =>
              `<div class="row wrap" style="border-top:1px solid var(--border);padding-top:12px;align-items:flex-start">${av(n)}<div style="flex:1;min-width:200px"><b>${n}</b> <span class="muted">· ${k}</span><div class="t2">${w}</div><div style="font-size:13px">“${why}”</div><small class="muted">${left}</small></div>${st ? chip(st === 'ok' ? 'Approved' : 'Declined', st === 'ok' ? 'ok' : 'bad') : `<div class="row">${btn('Decline', { sm: 1, a: 'leave', v: i + '|no' })}${btn('Approve', { sm: 1, pri: 1, a: 'leave', v: i + '|ok' })}</div>`}</div>`,
          )
          .join(''),
      ),
      card(
        'Advances',
        tbl(
          ['Staff', '#Amount', '#Each month', '#Left'],
          adv.map((a) => [
            `<b>${a[0]}</b><div class="muted" style="font-size:12px">${a[1]}</div>`,
            money(a[2]),
            money(a[3]),
            `<b>${money(a[4])}</b>`,
          ]),
        ),
        chip('₹11,000 still to recover', 'warn'),
      ) +
        card(
          'Give an advance',
          `<div class="g2e">${pick(
            'Staff',
            TEAM.map((t) => t[0]),
            'Karthik V',
          )}${field('Amount', '₹4,000')}${field('Take back each month', '₹1,000')}${pick('Start taking back from', ['January 2027', 'February 2027'], 'January 2027')}</div><div class="col" style="gap:6px"><span class="lab">Paid by</span>${gseg('advp', 'Cash', ['Cash', 'UPI', 'Bank'])}</div><div class="warnbox" style="background:var(--p-soft);color:var(--p-text)">That's 4 months. Payroll takes it out of salary each month until it's paid back.</div>${btn('Save advance', { pri: 1, style: 'align-self:flex-start', toast: 'Advance saved' })}`,
        ),
    )}</div>`;
  },
});
const g2e2 = (a, b) => g2(a, b, 'g2e');
const PAY = [
  ['Anand T', 'Manager', 28000, 0, 0, 0],
  ['Ravi Kumar', 'Cashier', 18000, 1.5, 150, 1500],
  ['Selvi M', 'Head cook', 24000, 0, 400, 0],
  ['Arun P', 'Cook', 17000, 0.5, 0, 2000],
  ['Murugan S', 'Tandoor cook', 18000, 0, 0, 0],
  ['Lakshmi R', 'Kitchen helper', 12000, 0, 0, 0],
  ['Karthik V', 'Captain', 16000, 0, 0, 0],
  ['Divya N', 'Waiter', 13000, 1, 0, 0],
  ['Imran K', 'Waiter', 13000, 1, 0, 0],
  ['Prakash J', 'Juice counter', 13000, 0, 233, 0],
  ['Meena A', 'Cleaner', 11000, 0, 0, 1000],
  ['Suresh B', 'Store keeper', 14000, 0, 0, 0],
];
scr({
  id: 'staff-payroll',
  mod: 'staff',
  kind: 'desk',
  name: 'Payroll',
  icon: 'cash',
  sub: 'December 2026',
  render() {
    const basis = G('pbasis', 'A fixed 30 days'),
      dd = basis === 'A fixed 30 days' ? 30 : 31;
    const rows = PAY.map((p) => {
      const unpaid = Math.round((p[2] / dd) * p[3]),
        gross = p[2] - unpaid + p[4];
      return { p, unpaid, gross, net: gross - p[5] };
    });
    const tot = (k) => rows.reduce((a, r) => a + r[k], 0),
      st = G('pst', 'Draft');
    return `<div class="content">${intro('Monthly salaries, with unpaid days, overtime and advances.', `<div class="row">${btn('Export to Excel', { icon: 'excel' })}${chip(st, st === 'Paid' ? 'ok' : st === 'Final' ? 'info' : 'grey')}</div>`)}
  <div class="row wrap"><b>December 2026</b><span class="grow"></span><span class="t2">Pay per day is worked out from</span>${gseg('pbasis', 'A fixed 30 days', ['A fixed 30 days', 'Days in the month'])}</div>
  ${kpis([
    ['Gross pay', money(tot('gross')), '12 staff'],
    [
      'Advances taken back',
      money(PAY.reduce((a, p) => a + p[5], 0)),
      '3 staff',
    ],
    ['To pay out', money(tot('net')), 'On 1 January', 'up'],
    ['Unpaid days', '4', 'Across all staff'],
  ])}
  ${card(
    '',
    tbl(
      [
        'Staff',
        '#Monthly salary',
        '#Unpaid days',
        '#Overtime',
        '#Gross',
        '#Advance',
        '#Net pay',
      ],
      rows.map(({ p, unpaid, gross, net }) => [
        `<b>${p[0]}</b><div class="muted" style="font-size:12px">${p[1]}</div>`,
        money(p[2]),
        p[3]
          ? `<span class="down">${p[3]} day${p[3] > 1 ? 's' : ''} · − ${money(unpaid)}</span>`
          : '<span class="muted">₹0</span>',
        p[4]
          ? `<span class="up">+ ${money(p[4])}</span>`
          : '<span class="muted">₹0</span>',
        money(gross),
        p[5]
          ? `<span class="down">− ${money(p[5])}</span>`
          : '<span class="muted">₹0</span>',
        `<b>${money(net)}</b>`,
      ]),
    ),
    '',
    { flush: 1 },
  )}
  <small class="muted">One day of Ravi Kumar's salary is ${money(Math.round(18000 / dd))}. Overtime is paid at the same rate per hour, for an 8-hour day.</small>
  <div class="row"><div class="grow"></div>${btn('Open a payslip', { a: 'go', v: 'staff-payslip' })}${st === 'Draft' ? btn('Finalise payroll', { pri: 1, a: 'gset', v: 'pst|Final' }) : st === 'Final' ? btn('Mark as paid', { pri: 1, a: 'gset', v: 'pst|Paid' }) : ''}</div></div>`;
  },
});
const payslipDoc =
  () => `<div class="paper"><div class="row"><div class="logo" style="background:#111;color:#fff">R</div><div style="flex:1"><b>[Restaurant name]</b><div style="font-size:12px">[Branch name] · [Restaurant address]</div></div><div style="text-align:right"><b>Payslip</b><div style="font-size:12px">November 2026</div></div></div><hr>
  <div class="g2e" style="font-size:13px;gap:4px 16px">${[
    ['Name', 'Ravi Kumar'],
    ['Role', 'Cashier'],
    ['Staff ID', 'ST-0007'],
    ['Paid on', '1 Dec 2026, bank transfer'],
  ]
    .map(([a, b]) => `<span>${a}: <b>${b}</b></span>`)
    .join('')}</div><hr>
  <div class="row wrap" style="font-size:13px;gap:14px">${[
    ['Days in month', 30],
    ['Present', 23],
    ['Half days', 1],
    ['Absent', 1],
    ['Leave, week off', '1, 4'],
  ]
    .map(([a, b]) => `<span>${a} <b>${b}</b></span>`)
    .join('')}</div><hr>
  <b>Earnings</b>${[
    ['Monthly salary', '₹18,000.00'],
    ['Overtime, 2 h', '₹150.00'],
    ['Unpaid days, 1.5 × ₹600', '− ₹900.00'],
    ['Gross pay', '₹17,250.00'],
  ]
    .map(
      ([a, b]) =>
        `<div class="row"><span style="flex:1">${a}</span><span>${b}</span></div>`,
    )
    .join('')}<hr>
  <b>Deductions</b>${[
    ['Festival advance, 1 of 4', '₹1,500.00'],
    ['Other deductions', '₹0.00'],
    ['Total deductions', '₹1,500.00'],
  ]
    .map(
      ([a, b]) =>
        `<div class="row"><span style="flex:1">${a}</span><span>${b}</span></div>`,
    )
    .join('')}<hr>
  <div class="row"><b style="flex:1;font-size:16px">Net pay</b><b style="font-size:22px">₹15,750</b></div><small>Fifteen thousand seven hundred and fifty rupees only</small><hr><small style="opacity:.75">Pay per day is worked out on a fixed 30 days. ₹4,500 of the festival advance is still to be taken back. This payslip was made by the restaurant's billing app.</small></div>`;
const SLIPS = [
  ['November 2026', 'Paid 1 Dec', '₹15,750'],
  ['October 2026', 'Paid 1 Nov', '₹16,500'],
  ['September 2026', 'Paid 1 Oct', '₹18,000'],
  ['August 2026', 'Paid 1 Sep', '₹17,400'],
];
scr({
  id: 'staff-payslip',
  mod: 'staff',
  kind: 'desk',
  name: 'Payslip',
  icon: 'receipt',
  sub: 'Ravi Kumar · November 2026',
  render() {
    return `<div class="content"><div class="row wrap"><span class="t2" style="flex:1">Ravi Kumar · November 2026</span>${btn('Print', { icon: 'print' })}${btn('Download PDF', { icon: 'download' })}${btn('Share on WhatsApp', { pri: 1, icon: 'share', toast: 'Payslip PDF ready to share' })}</div><div class="g2" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)">
  ${card("Ravi's payslips", SLIPS.map(([m, p, a], i) => `<button class="suprow ${i === 0 ? 'on' : ''}" data-a="noop"><span style="flex:1"><b>${m}</b><small class="muted" style="display:block">${p}</small></span><b>${a}</b></button>`).join('') + '<small class="muted">Sharing sends a PDF of the payslip to the staff member\'s own WhatsApp number.</small>')}
  <div>${payslipDoc()}</div></div></div>`;
  },
});
/* staff phone */
const stNav = (cur) =>
  phNav(
    [
      ['in', 'Check in', 'key', 'staff-ph-checkin'],
      ['att', 'Attendance', 'check', 'staff-ph-mine'],
      ['leave', 'Leave', 'leave', 'staff-ph-leave'],
      ['slips', 'Payslips', 'receipt', 'staff-ph-slips'],
    ],
    cur,
  );
scr({
  id: 'staff-ph-checkin',
  mod: 'staff',
  kind: 'phone',
  name: 'Check in',
  desc: 'Staff check in from their own phone',
  icon: 'key',
  render() {
    const done = G('phin', false);
    return phone(
      phHead('Ravi Kumar · Cashier', '[Branch name]', av('Ravi Kumar')),
      `<div class="col" style="gap:14px">${card('', `${kv("Today's shift", 'Morning, 7 AM to 3 PM', { line: false })}${kv('Where', 'At [Branch name]')}`)}
  <div class="selfie" style="width:200px;height:200px;align-self:center">${ic('user')}</div><p class="t2" style="text-align:center;margin:0">${done ? 'Checked in at 6:56 AM. Tap again when you leave.' : 'Take a selfie at the restaurant to check in.'}</p>
  <button class="btn ${done ? '' : 'pri'} lg" data-a="gsw" data-v="phin" data-d="0">${done ? 'Check out' : 'Check in now'}</button>
  ${card('This week', `<div class="row" style="justify-content:space-between">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => `<div class="col" style="align-items:center;gap:4px"><small class="muted">${d}</small><span class="chip ${['ok', 'grey', 'ok', 'warn', 'ok', 'ok', 'grey'][i]}" style="width:28px;height:28px;padding:0;justify-content:center">${['P', 'W', 'P', 'LT', 'P', 'P', '–'][i]}</span></div>`).join('')}</div>`)}</div>`,
      stNav('in'),
    );
  },
});
scr({
  id: 'staff-ph-mine',
  mod: 'staff',
  kind: 'phone',
  name: 'My attendance',
  desc: 'December so far, and ask to fix a day',
  icon: 'check',
  render() {
    const days = [
      ['Sat 19', '6:56 AM to now', 'P'],
      ['Fri 18', '6:55 AM to 3:01 PM', 'P'],
      ['Thu 17', '6:57 AM to 5:04 PM', 'OT'],
      ['Wed 16', '6:58 AM to 3:00 PM', 'P'],
      ['Tue 15', 'Week off', 'W'],
      ['Mon 14', '7:21 AM to 3:00 PM', 'LT'],
    ];
    return phone(
      phHead('My attendance', 'December so far'),
      `<div class="col" style="gap:12px"><div class="kpis" style="grid-template-columns:repeat(2,1fr);gap:10px">${kpi('Present', '14', 'days')}${kpi('Late', '1', 'day')}${kpi('Half days', '1', '')}${kpi('Overtime', '2 h', '')}</div>
  ${days.map(([d, t, c]) => `<div class="row card" style="padding:10px 12px"><b style="width:56px">${d}</b><span class="t2" style="flex:1;font-size:13px">${t}</span>${chip(c, MCODE[c][0])}</div>`).join('')}
  ${card('Ask to fix a day', `${pick('Day', ['Mon 14 Dec', 'Fri 18 Dec'], 'Mon 14 Dec')}${field('What should it be?', 'Came at 6:58 AM, phone was off')}${btn('Send to manager', { pri: 1, toast: 'Sent to Anand T' })}`)}</div>`,
      stNav('att'),
    );
  },
});
scr({
  id: 'staff-ph-leave',
  mod: 'staff',
  kind: 'phone',
  name: 'Apply for leave',
  desc: '4 casual, 5 sick, 9 earned days left',
  icon: 'leave',
  render() {
    return phone(
      phHead('Apply for leave', '4 casual, 5 sick, 9 earned days left'),
      `<div class="col" style="gap:12px"><div class="presets" style="grid-template-columns:1fr 1fr">${[
        ['Casual', '4 days left'],
        ['Sick', '5 days left'],
        ['Earned', '9 days left'],
        ['Half day', 'Uses casual'],
      ]
        .map(
          ([a, b]) =>
            `<button class="preset ${G('lt', 'Casual') === a ? 'on' : ''}" data-a="gset" data-v="lt|${a}"><span><b style="display:block">${a}</b><small class="muted">${b}</small></span></button>`,
        )
        .join('')}</div>
  <div class="g2e" style="grid-template-columns:1fr 1fr">${field('From', 'Thu 24 Dec')}${field('To', 'Thu 24 Dec')}</div>${field('Reason', 'Family function in Vellore', { area: 1 })}${btn('Send to manager', { pri: 1, lg: 1, toast: 'Leave request sent' })}
  ${card('', `<div class="row"><div style="flex:1"><b>Casual leave · 24 Dec</b><div class="muted" style="font-size:12px">Sent yesterday</div></div>${chip('Waiting', 'warn')}</div>`)}</div>`,
      stNav('leave'),
    );
  },
});
scr({
  id: 'staff-ph-slips',
  mod: 'staff',
  kind: 'phone',
  name: 'My payslips',
  desc: 'Paid monthly by bank transfer',
  icon: 'receipt',
  render() {
    return phone(
      phHead('My payslips', 'Paid monthly by bank transfer'),
      `<div class="col" style="gap:12px">${card('November 2026', `${kv('Salary', '₹18,000', { line: false })}${kv('Overtime', '+ ₹150', { cls: 'up' })}${kv('Unpaid days', '− ₹900', { cls: 'down' })}${kv('Advance', '− ₹1,500', { cls: 'down' })}${kv('Net pay', '₹15,750', { strong: 1, big: 1 })}<div class="row">${btn('Download', { icon: 'download', style: 'flex:1' })}${btn('Share', { icon: 'share', style: 'flex:1' })}</div>`, chip('Paid 1 Dec', 'ok'))}
  ${SLIPS.slice(1)
    .map(
      ([m, p, a]) =>
        `<div class="row card" style="padding:12px"><div style="flex:1"><b>${m}</b><div class="muted" style="font-size:12px">${p}</div></div><b>${a}</b></div>`,
    )
    .join('')}</div>`,
      stNav('slips'),
    );
  },
});
scr({
  id: 'staff-ph-approvals',
  mod: 'staff',
  kind: 'phone',
  name: 'Approvals',
  desc: 'For the manager: leave, fixes and advances',
  icon: 'check',
  render() {
    const AP = [
      ['Imran K', 'Casual leave · Thu 24 Dec', '6 casual days left'],
      [
        'Murugan S',
        'Earned leave · 28 Dec to 2 Jan',
        'He is the only tandoor cook that week',
      ],
      [
        'Prakash J',
        'Fix 18 Dec: forgot to check out',
        'Says he left at 3:00 PM',
      ],
      ['Karthik V', 'Advance of ₹4,000', 'Wants ₹1,000 taken back each month'],
    ];
    return phone(
      phHead('Approvals', 'Anand T · Manager'),
      `<div class="col" style="gap:12px">${AP.map(([n, w, s], i) => {
        const st = S.appr[i];
        return `<div class="card pad col" style="gap:8px;padding:14px"><div class="row">${av(n)}<div style="flex:1"><b>${n}</b><div class="t2" style="font-size:13px">${w}</div></div></div><small class="${i === 1 ? 'down' : 'muted'}">${s}</small>${st ? chip(st === 'ok' ? 'Approved' : 'Declined', st === 'ok' ? 'ok' : 'bad') : `<div class="row">${btn('Decline', { a: 'appr', v: i + '|no', style: 'flex:1' })}${btn('Approve', { pri: 1, a: 'appr', v: i + '|ok', style: 'flex:1' })}</div>`}</div>`;
      }).join('')}</div>`,
      phNav(
        [
          ['ap', 'Approvals', 'check', 'staff-ph-approvals'],
          ['team', 'Team', 'staff', 'staff-ph-approvals'],
          ['in', 'Check in', 'key', 'staff-ph-checkin'],
        ],
        'ap',
      ),
    );
  },
});
Object.assign(ACT, {
  leave: (v) => {
    const [i, a] = v.split('|');
    S.leaves[i][5] = a;
    toast(
      a === 'ok'
        ? 'Leave approved. ' + S.leaves[i][0] + ' will get a message.'
        : 'Leave declined',
    );
  },
  appr: (v) => {
    const [i, a] = v.split('|');
    S.appr[i] = a;
  },
  perm: (v) => {
    const [k, r, val] = v.split('|');
    S.perms[k + r] = val === '1';
  },
  rcycle: (v) => {
    const [i, d] = v.split('|'),
      order = 'MEGSOL',
      cur = S.g['rs' + i + d] || RPAT[i][d];
    S.g['rs' + i + d] = order[(order.indexOf(cur) + 1) % order.length];
  },
  attsel: (v) => {
    S.attSel = +v;
  },
  kkey: (v) => {
    if (v === '⌫') S.kpin = S.kpin.slice(0, -1);
    else if (S.kpin.length < 4) S.kpin += v;
    if (S.kpin.length === 4) {
      S.kdone = true;
      S.kpin = '';
    }
  },
  kok: () => {
    S.kdone = true;
  },
  kreset: () => {
    S.kdone = false;
  },
});

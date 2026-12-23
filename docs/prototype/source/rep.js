/* ---------- expenses and reports ---------- */
const HOURS = [
  ['7a', 2100],
  ['8a', 5400],
  ['9a', 6200],
  ['10a', 3100],
  ['11a', 2400],
  ['12p', 7800],
  ['1p', 11200],
  ['2p', 8600],
  ['3p', 2900],
  ['4p', 2600],
  ['5p', 3400],
  ['6p', 4100],
  ['7p', 7900],
  ['8p', 9400],
  ['9p', 6100],
];
const DAYS14 = [
  ['6', 71200],
  ['7', 64800],
  ['8', 58300],
  ['9', 61900],
  ['10', 66400],
  ['11', 79800],
  ['12', 92100],
  ['13', 74600],
  ['14', 60200],
  ['15', 57800],
  ['16', 63500],
  ['17', 69900],
  ['18', 82400],
  ['19', 86450],
];
const EXPCATS = [
  'Gas',
  'Vegetables',
  'Milk',
  'Meat and fish',
  'Repairs',
  'Cleaning',
  'Rent',
  'Electricity',
  'Other',
];
Object.assign(S, {
  exp: [
    [
      '19 Dec',
      'Gas',
      'Indane gas agency, 2 cylinders',
      'Cash',
      2300,
      'By hand',
      'Missing',
    ],
    [
      '19 Dec',
      'Vegetables',
      'Koyambedu market, morning buy',
      'Cash',
      6840,
      'By hand',
      'Photo added',
    ],
    [
      '19 Dec',
      'Repairs',
      'Mixer grinder service',
      'UPI',
      1800,
      'By hand',
      'Photo added',
    ],
    [
      '18 Dec',
      'Supplier payment',
      'Sri Murugan Traders, rice and dal',
      'Bank',
      38500,
      'Added for you',
      'Not needed',
    ],
    ['18 Dec', 'Milk', 'Aavin, 40 litres', 'Cash', 2240, 'By hand', 'Missing'],
    [
      '17 Dec',
      'Electricity',
      'November electricity bill',
      'Bank',
      21760,
      'By hand',
      'Photo added',
    ],
    [
      '16 Dec',
      'Cleaning',
      'Cleaning supplies',
      'Cash',
      1450,
      'By hand',
      'Missing',
    ],
    [
      '10 Dec',
      'Rent',
      'December rent',
      'Bank',
      45000,
      'Recurring',
      'Photo added',
    ],
    [
      '5 Dec',
      'Supplier payment',
      'Fresh Chicken Centre',
      'UPI',
      24600,
      'Added for you',
      'Not needed',
    ],
    [
      '1 Dec',
      'Salaries',
      'November payroll, 12 staff',
      'Bank',
      186400,
      'Added for you',
      'Not needed',
    ],
  ],
  newExp: { cat: 'Gas', amt: '', note: '', pay: 'Cash' },
  recPaid: {},
  recSel: 0,
});
const payDonut = () => {
  const P = [
      ['UPI', 49310, 'var(--btn)'],
      ['Cash', 28620, 'var(--tint)'],
      ['Card', 8520, 'var(--p-border)'],
    ],
    tot = P.reduce((a, p) => a + p[1], 0);
  let off = 0;
  return `<div class="row wrap" style="gap:20px"><svg width="140" height="140" viewBox="0 0 42 42" role="img" aria-label="How people paid">${P.map(
    ([l, v, c]) => {
      const pc = (v / tot) * 100,
        s = `<circle cx="21" cy="21" r="15.9" fill="none" stroke="${c}" stroke-width="6" stroke-dasharray="${pc} ${100 - pc}" stroke-dashoffset="${25 - off}"/>`;
      off += pc;
      return s;
    },
  ).join(
    '',
  )}<text x="21" y="22.5" text-anchor="middle" font-size="5" font-weight="700" fill="var(--text)">57% UPI</text></svg><div class="col" style="gap:8px;flex:1;min-width:140px">${P.map(([l, v, c]) => `<div class="row"><i style="width:12px;height:12px;border-radius:3px;background:${c}"></i><span style="flex:1">${l}</span><b>${money(v)}</b></div>`).join('')}</div></div>`;
};
const NEEDS = [
  ['Cash short by ₹420', "Yesterday's day close, counter 1", 'bad', 'rep-cash'],
  [
    'Rent ₹45,000 due 1 Jan',
    'Recurring expense, reminder set',
    'warn',
    'rep-recurring',
  ],
  ['Bill photo missing', 'Gas cylinders, ₹2,300, today', 'warn', 'rep-exp'],
  [
    '3 staff requests waiting',
    'Leave, a day fix and an advance',
    'info',
    'staff-leave',
  ],
];
const BEST = [
  ['CB', 'Chicken biryani', 64, 14080],
  ['MD', 'Masala dosa', 88, 7920],
  ['PBM', 'Paneer butter masala', 38, 7600],
  ['PR', 'Parotta set', 71, 7100],
  ['FC', 'Filter coffee', 142, 4260],
];
const LOWS = [
  ['Basmati rice', 'Reorder at 25 kg', '6 kg left'],
  ['Paneer', 'Reorder at 10 kg', '2.5 kg left'],
  ['Cooking oil', 'Reorder at 20 L', '8 L left'],
  ['Chicken', 'Reorder at 15 kg', '4 kg left'],
];
scr({
  id: 'rep-dash',
  mod: 'rep',
  kind: 'desk',
  name: 'Owner dashboard',
  tab: 'Dashboard',
  icon: 'rep',
  sub: 'Today at a glance · updated 9:40 PM',
  render() {
    return `<div class="content"><div class="row wrap"><span class="t2" style="flex:1">Saturday 19 December, updated 9:40 PM</span>${pick('', ['Today, Sat 19 Dec', 'Yesterday', 'This week'], 'Today, Sat 19 Dec', { style: 'width:180px' })}${pick('', ['[Branch name]', 'All branches'], '[Branch name]', { style: 'width:160px' })}${btn('+ Add expense', { pri: 1, a: 'dlg', v: 'exp' })}</div>
  ${kpis([
    ['Sales today', '₹86,450', '8% more than last Saturday', 'up'],
    ['Bills', '212', 'Average bill ₹408'],
    ['Cancelled', '2 bills', '₹640'],
    ['Spent today', '₹14,040', '6 entries'],
  ])}
  ${g2(
    card('Sales by hour, today', barChart(HOURS), '', {
      sub: 'Busiest hour: 1 PM, ₹11,200. Point at a bar for its total.',
    }) +
      card(
        'Sales, last 14 days',
        barChart(DAYS14, 200, money, (d, i) => i === 13),
        btn('Open report', { sm: 1, a: 'go', v: 'rep-sales' }),
        { sub: '14 days total ₹9,89,350. Point at a day for its total.' },
      ),
    card(
      'Cash in hand',
      `<b style="font-size:28px">₹20,910</b><small class="t2">Opening ₹4,530, plus cash sales ₹28,620, less cash spent ₹12,240</small>`,
      btn('Open cash book', { sm: 1, a: 'go', v: 'rep-cash' }),
    ) +
      card('How people paid', payDonut()) +
      card(
        'Needs a look',
        NEEDS.map(
          ([a, b, t, go]) =>
            `<button class="needrow" data-a="go" data-v="${go}"><span class="kdot" style="background:${toneOf[t] ? toneOf[t][1] : 'var(--danger)'}"></span><span style="flex:1;text-align:left"><b>${a}</b><small class="muted" style="display:block">${b}</small></span>${ic('next')}</button>`,
        ).join(''),
        chip('4', 'bad'),
      ),
  )}
  ${g2(card('Best sellers today', BEST.map(([c, n, q, v]) => `<div class="row" style="border-top:1px solid var(--border);padding-top:10px"><img src="${imgSrc(c)}" alt="" class="thumb"><span style="flex:1">${n}<div class="muted" style="font-size:12px">${q} sold</div></span><b>${money(v)}</b></div>`).join('')), card('Low stock', LOWS.map(([a, b, c]) => kv(`${a} <small class="muted">${b}</small>`, `<span class="down">${c}</span>`)).join(''), btn('Open reorder list', { sm: 1, a: 'go', v: 'inv-reorder' })))}</div>`;
  },
});
scr({
  id: 'rep-exp',
  mod: 'rep',
  kind: 'desk',
  name: 'Expenses',
  icon: 'cash',
  sub: 'Everything spent, including payroll and supplier payments',
  render() {
    const m = G('em', 'all'),
      src = G('es', 'all'),
      q = G('eq', '').toLowerCase();
    const list = S.exp.filter(
      (e) =>
        (m === 'all' || e[3] === m) &&
        (src === 'all' ||
          (src === 'hand' ? e[5] === 'By hand' : e[5] !== 'By hand')) &&
        (!q || (e[1] + e[2]).toLowerCase().includes(q)),
    );
    const where = [
      ['Salaries', 186400],
      ['Supplier payments', 98700],
      ['Rent', 45000],
      ['Electricity', 21760],
      ['Vegetables and milk', 19860],
      ['Gas', 8900],
      ['Other', 4000],
    ];
    return `<div class="content"><div class="row wrap"><span class="t2" style="flex:1">Everything spent, including payroll and supplier payments</span>${pick('', ['December 2026', 'November 2026'], 'December 2026', { style: 'width:170px' })}${btn('Export', { icon: 'download' })}</div>
  ${kpis([
    ['Spent this month', '₹3,84,620', '1 to 19 December'],
    ['Paid in cash', '₹48,300', 'From the counter cash'],
    ['Added for you', '₹3,24,900', 'By payroll and supplier payments'],
    ['No bill photo', '3 entries', '₹4,890 in all', 'down'],
  ])}
  <div class="g2" style="grid-template-columns:minmax(0,2fr) minmax(300px,1fr)"><div class="col" style="gap:16px;min-width:0"><div class="row wrap"><label class="search" style="display:flex;flex:1 1 180px;max-width:280px">${ic('search')}<input placeholder="Search expenses" data-in="gin" data-v="eq" data-key="eq" value="${esc(G('eq', ''))}" aria-label="Search expenses"></label>${gseg(
    'em',
    'all',
    [
      ['all', 'All'],
      ['Cash', 'Cash'],
      ['UPI', 'UPI'],
      ['Bank', 'Bank'],
    ],
  )}${gseg('es', 'all', [
    ['all', 'All'],
    ['hand', 'By hand'],
    ['auto', 'Added for you'],
  ])}</div>
  ${card(
    '',
    list.length
      ? tbl(
          [
            'Date',
            'Category',
            'Paid to and note',
            'Paid by',
            '#Amount',
            'Bill',
          ],
          list.map((e) => [
            e[0],
            chip(e[1], 'grey'),
            `${e[2]}${e[5] !== 'By hand' ? `<div class="muted" style="font-size:12px">${e[5]}</div>` : ''}`,
            e[3],
            `<b>${money(e[4])}</b>`,
            e[6] === 'Missing'
              ? chip('Missing', 'warn')
              : `<small class="muted">${e[6]}</small>`,
          ]),
        )
      : '<div class="empty">No expenses match these filters.</div>',
    '',
    { flush: 1 },
  )}
  ${card('Where the money went in December', where.map(([l, v]) => `<div class="col" style="gap:4px"><div class="row"><span style="flex:1">${l}</span><b>${money(v)}</b></div>${bar(v / 1864)}</div>`).join(''))}</div>
  <div class="col">${card('New expense', expForm())}</div></div></div>`;
  },
});
const expForm = (ph) => {
  const e = S.newExp;
  return `<div class="col" style="gap:6px"><span class="lab">Category</span><div class="row wrap" style="gap:6px">${EXPCATS.map((c) => `<button class="pill ${e.cat === c ? 'on' : ''}" style="height:32px" data-a="expcat" data-v="${c}">${c}</button>`).join('')}</div></div>
  <label class="lab">Amount<input class="field" inputmode="numeric" data-in="exp" data-v="amt" data-key="eamt${ph ? 'p' : ''}" value="${esc(e.amt)}" placeholder="₹"></label>${ph ? '' : field('Date', '19 Dec 2026')}<div class="col" style="gap:6px"><span class="lab">Paid by</span>${seg(
    'exppay',
    e.pay,
    [
      ['Cash', 'Cash'],
      ['UPI', 'UPI'],
      ['Card', 'Card'],
      ['Bank', 'Bank'],
    ],
  )}</div>
  <label class="lab">Paid to<input class="field" data-in="exp" data-v="note" data-key="enote${ph ? 'p' : ''}" value="${esc(e.note)}" placeholder="Who was it paid to?"></label>${ph ? '' : field('Notes', '', { ph: 'Optional' }) + pick('Branch', ['[Branch name]'], '[Branch name]')}
  <div class="photo" style="height:${ph ? 90 : 110}px">${ic('camera')}<span>${ph ? 'Take bill photo' : 'Take a photo or drop a file'}</span>${btn('Add', { sm: 1 })}</div>${S.g.expSaved ? `<div class="warnbox" style="background:var(--ok-soft);color:var(--ok)">${S.g.expSaved}</div>` : ''}${btn('Save expense', { pri: 1, a: 'saveexp' })}`;
};
const RECUR = [
  ['Rent', 'Building owner', 'Rent', 'Monthly on the 1st', 45000, '1 Jan'],
  [
    'Staff salaries',
    'Added by payroll',
    'Salaries',
    'Monthly on the 1st',
    186400,
    '1 Jan',
  ],
  [
    'Billing software',
    'Yearly plan paid monthly',
    'Software',
    'Monthly on the 22nd',
    1299,
    '22 Dec',
  ],
  [
    'Gas cylinders',
    'Indane gas agency',
    'Gas',
    'Weekly on Monday',
    2300,
    '21 Dec',
  ],
  [
    'Drinking water cans',
    'Local supplier',
    'Water',
    'Weekly on Saturday',
    1000,
    '19 Dec',
  ],
  [
    'Internet',
    'Fibre broadband',
    'Internet',
    'Monthly on the 3rd',
    999,
    '3 Jan',
  ],
  [
    'Electricity',
    'Changes each bill',
    'Electricity',
    'Every 2 months',
    21760,
    '17 Feb',
  ],
  [
    'Pest control',
    'Service contract',
    'Cleaning',
    'Every 3 months',
    3500,
    '15 Jan',
  ],
  [
    'Trade licence',
    'City corporation',
    'Licences',
    'Yearly on 31 March',
    4800,
    '31 Mar',
  ],
];
scr({
  id: 'rep-recurring',
  mod: 'rep',
  kind: 'desk',
  name: 'Recurring expenses',
  tab: 'Recurring',
  icon: 'refresh',
  sub: 'Bills that come back, with reminders before they are due',
  render() {
    const r = RECUR[S.recSel];
    return `<div class="content">${intro('Bills that come back, with reminders before they are due.', btn('+ New recurring expense', { pri: 1 }))}
  ${kpis([
    ['Due in the next 7 days', '₹4,599', 'Gas and POS software'],
    ['Due by 31 January', '₹2,72,278', 'Includes January salaries'],
    ['Repeats every month', 'About ₹2,72,000', 'Average of all of these'],
    ['Reminders', '3 days before', 'Owner and manager'],
  ])}
  <div class="g2" style="grid-template-columns:minmax(0,2fr) minmax(300px,1fr)">${card(
    '',
    tbl(
      ['Expense', 'Repeats', '#Amount', 'Next due', 'Mark paid'],
      RECUR.map(([n, w, c, rep, a, d], i) => ({
        cls: S.recSel === i ? 'selrow' : '',
        c: [
          `<button class="linkbtn" style="color:var(--text);text-align:left" data-a="recsel" data-v="${i}"><b>${n}</b><div class="muted" style="font-size:12px">${w}</div></button>`,
          rep,
          money(a),
          S.recPaid[i]
            ? chip('Paid', 'ok')
            : d === '19 Dec'
              ? chip('Due today', 'bad')
              : d === '21 Dec' || d === '22 Dec'
                ? chip(
                    d + ' · in ' + (d === '21 Dec' ? 2 : 3) + ' days',
                    'warn',
                  )
                : d,
          c === 'Salaries'
            ? '<small class="muted">By payroll</small>'
            : S.recPaid[i]
              ? ''
              : btn('Mark paid', { sm: 1, a: 'recpaid', v: String(i) }),
        ],
      })),
    ) +
      `<small class="muted" style="padding:0 16px 14px">Marking one paid adds it to Expenses with today's date. Salaries are added by payroll, so they have no button here.</small>`,
    '',
    { flush: 1 },
  )}
  ${card(r[0], `${field('Name', r[0])}${pick('Category', [r[2], 'Other'], r[2])}${field('Amount', money(r[4]))}<label class="row"><input type="checkbox" ${r[0] === 'Electricity' ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--btn)">Amount changes each time, ask me when paying</label>${gseg('rrep', 'Monthly', ['Weekly', 'Monthly', 'Yearly'])}${pick('On', ['Day 1 of the month', 'Day 22 of the month'], 'Day 1 of the month')}${pick('Paid by', ['Bank transfer', 'Cash', 'UPI'], 'Bank transfer')}<b>Remind</b>${trow('3 days before', '', 'rm1', true)}${trow('On the day', '', 'rm2', true)}${trow('If still unpaid a day later', '', 'rm3', false)}${pick('Send reminder to', ['Owner and manager', 'Owner only'], 'Owner and manager')}<div class="row">${btn('Stop repeating', { danger: 1 })}${btn('Save changes', { pri: 1 })}</div>`)}</div></div>`;
  },
});
const CB7 = [
  ['Sat 19', 4530, 28620, 12240, 0, null],
  ['Fri 18', 5570, 31240, 9860, 22000, 4530],
  ['Thu 17', 5280, 22410, 4120, 18000, 5570],
  ['Wed 16', 5760, 19870, 6350, 14000, 5280],
  ['Tue 15', 4990, 18960, 3240, 15000, 5760],
  ['Mon 14', 5470, 21130, 5610, 16000, 4990],
  ['Sun 13', 5000, 27450, 7980, 19000, 5470],
];
scr({
  id: 'rep-cash',
  mod: 'rep',
  kind: 'desk',
  name: 'Daily cash book',
  tab: 'Cash book',
  icon: 'cash',
  sub: 'Cash in and out each day, checked against the day close',
  render() {
    const sel = G('cbd', 0),
      d = CB7[sel],
      should = d[1] + d[2] - d[3] - d[4];
    return `<div class="content">${intro('Cash in and out each day, checked against the counter day close.', `<div class="row">${pick('', ['[Branch name]'], '[Branch name]', { style: 'width:160px' })}${btn('Export', { icon: 'download' })}</div>`)}<div class="g2e">
  ${card(d[0] + ' December', `${kv('Opening cash <small class="muted">Counted at the end of the day before</small>', money(d[1]), { line: false })}${kv('Cash sales <small class="muted">From the billing counter</small>', '+ ' + money(d[2]), { cls: 'up' })}${kv('Cash spent', '− ' + money(d[3]), { cls: 'down' })}${kv('Taken to the bank', '− ' + money(d[4]), { cls: 'down' })}${kv('Cash there should be', money(should), { strong: 1, big: 1 })}${d[5] === null ? `<div class="warnbox">Day not closed yet. Count the drawer at day close.</div>${btn('Go to day close', { pri: 1, a: 'go', v: 'common-close', style: 'align-self:flex-start' })}` : kv('Counted', money(d[5] === 4530 && sel === 1 ? should - 420 : should), {}) + (sel === 1 ? `${kv('Difference', chip('Short ₹420', 'bad'))}${field('Reason for the difference', 'Change given without a bill')}` : kv('Difference', chip('Matches', 'ok')))}`)}
  ${card('Sales that day, by how people paid', payDonut() + '<small class="muted">Only cash changes the cash book. UPI and card go straight to the bank.</small>')}</div>
  ${card(
    'Last 7 days',
    tbl(
      [
        'Day',
        '#Opening',
        '#Cash sales',
        '#Spent and banked',
        '#Should be',
        '#Counted',
        'Difference',
      ],
      CB7.map((r, i) => {
        const sb = r[1] + r[2] - r[3] - r[4];
        return {
          cls: sel === i ? 'selrow' : '',
          c: [
            `<button class="linkbtn" style="color:var(--text)" data-a="gset" data-v="cbd|${i}"><b>${r[0]}</b></button>`,
            money(r[1]),
            money(r[2]),
            money(r[3] + r[4]),
            money(sb),
            r[5] === null
              ? '—'
              : money(i === 1 ? sb - 420 : i === 4 ? sb + 50 : sb),
            r[5] === null
              ? chip('Not closed', 'grey')
              : i === 1
                ? chip('Short ₹420', 'bad')
                : i === 4
                  ? chip('Extra ₹50', 'warn')
                  : chip('Matches', 'ok'),
          ],
        };
      }),
    ),
    '',
    { flush: 1 },
  )}
  ${card(
    'Cash spent that day',
    [
      ['Vegetables', 6840],
      ['Gas', 2300],
      ['Repairs', 1800],
      ['Tea and snacks for staff', 650],
      ['Milk', 650],
    ]
      .map(([a, b]) => kv(a, money(b)))
      .join(''),
    btn('Open in Expenses', { sm: 1, a: 'go', v: 'rep-exp' }),
  )}</div>`;
  },
});
const repBar = (cur) =>
  `<div class="row wrap">${gseg('rr', 'This month', ['Today', 'This week', 'This month', 'Last month', 'This year'])}${pick('', ['All branches', '[Branch name]'], 'All branches', { style: 'width:150px' })}<span class="grow"></span>${btn('+ Schedule a report', { sm: 1 })}${btn('Export PDF', { sm: 1, a: 'dlg', v: 'export|PDF|' + cur })}${btn('Export Excel', { sm: 1, a: 'dlg', v: 'export|Excel|' + cur })}</div>`;
scr({
  id: 'rep-sales',
  mod: 'rep',
  kind: 'desk',
  name: 'Sales report',
  icon: 'rep',
  sub: 'Pick a report, a date range and a branch',
  render() {
    const v = G('sv', 'By day');
    const items = [
      ['Chicken biryani', 985, 216700],
      ['Masala dosa', 1340, 120600],
      ['Paneer butter masala', 552, 110400],
      ['Parotta set', 1086, 108600],
      ['Mutton biryani', 287, 86100],
      ['Chicken 65', 469, 75040],
      ['Ghee roast dosa', 1218, 73080],
      ['South Indian meals', 577, 69240],
      ['Filter coffee', 2175, 65250],
    ];
    const body =
      v === 'By day'
        ? barChart(DAYS14, 240, money) +
          '<small class="muted">Best day: Sat 12 Dec, ₹92,100. Weekends run about 30% higher. Point at a day for its total.</small>'
        : v === 'By hour'
          ? barChart(HOURS) +
            '<small class="muted">Average sales in each hour. Lunch peaks at 1 PM and dinner at 8 PM.</small>'
          : v === 'By item'
            ? tbl(
                ['Item', '#Sold', '#Sales', 'Share of sales'],
                items.map(([n, q, s]) => [
                  `<b>${n}</b>`,
                  q.toLocaleString('en-IN'),
                  money(s),
                  `<div class="row" style="gap:8px"><div style="flex:1">${bar(s / 2167)}</div><small>${(s / 13184.5).toFixed(1)}%</small></div>`,
                ]),
              )
            : v === 'By category'
              ? tbl(
                  ['Category', '#Sales', 'Share'],
                  [
                    ['Biryani', 318200],
                    ['Tiffin and dosa', 267000],
                    ['Curries', 217900],
                    ['Starters', 150150],
                    ['Breads', 143300],
                    ['Beverages', 126000],
                  ].map(([n, s]) => [`<b>${n}</b>`, money(s), bar(s / 3182)]),
                )
              : v === 'Order type'
                ? tbl(
                    ['Order type', '#Bills', '#Sales', '#Average bill'],
                    [
                      ['Dine-in', 1702, 778200],
                      ['Takeaway and parcel', 948, 316400],
                      ['Delivery apps', 606, 223850],
                    ].map(([n, b, s]) => [
                      `<b>${n}</b>`,
                      b,
                      money(s),
                      money(Math.round(s / b)),
                    ]),
                  ) +
                  '<small class="muted">Delivery app sales are before the app\'s commission. The commission shows in Profit and loss.</small>'
                : v === 'Payment mode'
                  ? tbl(
                      ['Paid by', '#Sales', 'Share'],
                      [
                        ['UPI', 744920],
                        ['Cash', 435180],
                        ['Card', 138350],
                      ].map(([n, s]) => [
                        `<b>${n}</b>`,
                        money(s),
                        bar(s / 7449),
                      ]),
                    ) +
                    '<small class="muted">UPI is now more than half of all sales. Cash sales match the cash book for each day.</small>'
                  : tbl(
                      [
                        'Cashier',
                        '#Bills',
                        '#Sales',
                        '#Discounts given',
                        '#Cancelled',
                      ],
                      [
                        ['Ravi Kumar', 1742, 705300, 6120, 6],
                        ['Karthik V', 1104, 447050, 8940, 13],
                        ['Anand T', 410, 166100, 1420, 2],
                      ].map(([n, b, s, d, c]) => [
                        `<b>${n}</b>`,
                        b.toLocaleString('en-IN'),
                        money(s),
                        money(d),
                        c > 10
                          ? `<span class="down">${c} bills</span>`
                          : c + ' bills',
                      ]),
                    ) +
                    '<div class="warnbox">Karthik cancelled 13 bills, more than twice anyone else. Each cancel has a reason in Staff reports.</div>';
    return `<div class="content">${repBar('the sales report')}${kpis([
      ['Sales', '₹13,18,450', 'After discounts, before GST'],
      ['Bills', '3,256', 'Average ₹405 a bill'],
      ['Discounts given', '₹16,480', '1.2% of sales'],
      ['Cancelled', '21 bills', '₹7,320 in all', 'down'],
    ])}
  ${card('', `${gseg('sv', 'By day', ['By day', 'By hour', 'By item', 'By category', 'Order type', 'Payment mode', 'Cashier'])}${body}`)}</div>`;
  },
});
const GSTM = [
  ['April', 812400],
  ['May', 845100],
  ['June', 790600],
  ['July', 902300],
  ['August', 938800],
  ['September', 884700],
  ['October', 1877600],
  ['November', 1016800],
  ['December, to 19th', 1094600],
];
scr({
  id: 'rep-gst',
  mod: 'rep',
  kind: 'desk',
  name: 'GST report',
  tab: 'GST',
  icon: 'receipt',
  sub: 'GST for each month, ready for your accountant',
  render() {
    return `<div class="content">${repBar('the GST report')}${kpis([
      [
        'GST to pay, December so far',
        '₹54,730',
        'CGST ₹27,365 and SGST ₹27,365',
      ],
      ['Taxable sales, December', '₹10,94,600', 'Food and drinks at 5%'],
      ['Delivery app sales', '₹2,23,850', 'The apps collect and pay this GST'],
      ['Next return', 'GSTR-3B by 20 Jan', 'GSTR-1 by 11 Jan'],
    ])}
  ${card(
    'GST to pay each month, this financial year',
    barChart(
      GSTM.map(([m, s]) => [m.slice(0, 3), Math.round(s * 0.05)]),
      220,
      money,
    ),
    '',
    {
      sub: 'Highest: October, ₹93,880. December covers 1 to 19 Dec only. Point at a month for its total.',
    },
  )}
  ${card(
    'By month, April to December 2026',
    tbl(
      [
        'Month',
        '#Food sales at 5%',
        '#CGST 2.5%',
        '#SGST 2.5%',
        '#GST to pay',
        '#Delivery apps',
      ],
      GSTM.map(([m, s]) => [
        `<b>${m}</b>`,
        money(s),
        money(Math.round(s * 0.025)),
        money(Math.round(s * 0.025)),
        `<b>${money(Math.round(s * 0.05))}</b>`,
        money(Math.round(s * 0.2)),
      ]),
    ) +
      `<small class="muted" style="padding:0 16px 14px">Food and drinks are restaurant service, SAC 996331, at 5% with no input tax credit. Delivery app orders are listed but not added, because the app pays that GST.</small>`,
    btn('Send to accountant', { sm: 1, pri: 1 }),
    { flush: 1 },
  )}</div>`;
  },
});
scr({
  id: 'rep-inv',
  mod: 'rep',
  kind: 'desk',
  name: 'Inventory reports',
  tab: 'Inventory',
  icon: 'inv',
  sub: 'Stock, what was used and wasted, purchases and what you owe',
  render() {
    const v = G('iv', 'Stock value');
    const body =
      v === 'Stock value'
        ? tbl(
            ['Group', '#Items', '#Value', 'Share'],
            [
              ['Grains and dal', 9, 62400],
              ['Meat and fish', 5, 38900],
              ['Oils and ghee', 4, 31200],
              ['Spices and masala', 22, 24750],
              ['Packaging', 8, 12300],
              ['Dairy', 4, 9860],
              ['Vegetables', 18, 7420],
            ]
              .map(([g, n, val]) => [
                `<b>${g}</b>`,
                n,
                money(val),
                bar(val / 624),
              ])
              .concat([['<b>Total</b>', '<b>70</b>', '<b>₹1,86,830</b>', '']]),
          ) +
          '<small class="muted">Value uses each item\'s average cost, the same figure the stock ledger keeps.</small>'
        : v === 'Used vs recipes'
          ? tbl(
              [
                'Material',
                '#Opening',
                '#Bought',
                '#Used',
                '#Closing',
                '#Recipes say',
                '#Gap',
              ],
              [
                [
                  'Basmati rice',
                  '42 kg',
                  '150 kg',
                  '186 kg',
                  '6 kg',
                  '178 kg',
                  '8 kg more',
                ],
                [
                  'Chicken',
                  '12 kg',
                  '210 kg',
                  '218 kg',
                  '4 kg',
                  '214 kg',
                  '4 kg more',
                ],
                [
                  'Paneer',
                  '6 kg',
                  '64 kg',
                  '67.5 kg',
                  '2.5 kg',
                  '66 kg',
                  '1.5 kg more',
                ],
                [
                  'Cooking oil',
                  '35 L',
                  '120 L',
                  '147 L',
                  '8 L',
                  '128 L',
                  '19 L more',
                ],
                ['Milk', '0 L', '760 L', '760 L', '0 L', '752 L', '8 L more'],
                [
                  'Onion',
                  '40 kg',
                  '300 kg',
                  '318 kg',
                  '22 kg',
                  '311 kg',
                  '7 kg more',
                ],
              ].map((r) => [
                `<b>${r[0]}</b>`,
                ...r.slice(1, 6),
                `<span class="${r[0] === 'Cooking oil' ? 'down' : ''}">${r[6]}</span>`,
              ]),
            ) +
            '<div class="warnbox">Recipes say is what the menu recipes should have used for the dishes sold. A big gap can mean a recipe is out of date, or stock is going missing. Cooking oil is 19 litres over this month.</div>'
          : v === 'Wastage'
            ? barChart(
                [
                  ['Wk 1', 1420],
                  ['Wk 2', 1980],
                  ['Wk 3', 1260],
                  ['Wk 4', 1540],
                ],
                160,
              ) +
              tbl(
                ['Day', 'Material', 'Amount', '#Value', 'Reason', 'Entered by'],
                [
                  [
                    '18 Dec',
                    'Cooked rice',
                    '6 kg',
                    540,
                    'Made too much',
                    'Selvi M',
                  ],
                  ['17 Dec', 'Milk', '5 L', 280, 'Turned sour', 'Lakshmi R'],
                  [
                    '16 Dec',
                    'Chicken gravy',
                    '3 kg',
                    720,
                    'Left over at close',
                    'Selvi M',
                  ],
                  ['14 Dec', 'Tomato', '8 kg', 320, 'Went bad', 'Arun P'],
                  [
                    '12 Dec',
                    'Parotta dough',
                    '4 kg',
                    260,
                    'Left over at close',
                    'Murugan S',
                  ],
                ].map((r) => [
                  r[0],
                  `<b>${r[1]}</b>`,
                  r[2],
                  money(r[3]),
                  r[4],
                  r[5],
                ]),
              )
            : v === 'Purchases by supplier'
              ? tbl(
                  ['Supplier', '#Bills', '#Amount', 'Share'],
                  [
                    ['Sri Murugan Traders', 6, 98400],
                    ['Fresh Farm Poultry', 8, 72600],
                    ['Aavin dealer', 19, 42560],
                    ['Ganesh Masala Mart', 3, 18900],
                    ['Koyambedu market', 17, 46200],
                  ].map(([s, b, a]) => [
                    `<b>${s}</b>`,
                    b,
                    money(a),
                    bar(a / 984),
                  ]),
                )
              : tbl(
                  ['Supplier', '#Owed', 'When'],
                  [
                    ['Fresh Farm Poultry', 12400, '3 days late'],
                    ['Sri Murugan Traders', 6855, 'Due 2 Jan'],
                    ['Packaging House', 18400, '12 days late'],
                    ['Ganesh Masala Mart', 2150, 'Due 24 Dec'],
                    ['Others', 6995, 'Not due yet'],
                  ].map(([s, o, w]) => [
                    `<b>${s}</b>`,
                    money(o),
                    chip(w, w.includes('late') ? 'bad' : 'grey'),
                  ]),
                );
    return `<div class="content">${repBar('the inventory report')}${kpis([
      ['Stock value now', '₹1,86,830', 'At average cost'],
      ['Used this month', '₹3,12,450', '23.7% of sales'],
      ['Wasted this month', '₹4,860', '0.4% of sales', 'down'],
      ['Owed to suppliers', '₹46,800', '₹18,400 is late', 'down'],
    ])}${card('', `${gseg('iv', 'Stock value', ['Stock value', 'Used vs recipes', 'Wastage', 'Purchases by supplier', 'Owed to suppliers'])}${body}`)}</div>`;
  },
});
scr({
  id: 'rep-staff',
  mod: 'rep',
  kind: 'desk',
  name: 'Staff reports',
  tab: 'Staff',
  icon: 'staff',
  sub: 'Attendance, salaries, advances, discounts and cancels by person',
  render() {
    const v = G('stv', 'Attendance');
    const att = [
      ['Anand T', 'Manager', 16, 0, 0, 0, 0, 3, '0 h'],
      ['Ravi Kumar', 'Cashier', 14, 1, 1, 1, 1, 2, '2 h'],
      ['Selvi M', 'Head cook', 16, 0, 0, 0, 0, 3, '5 h'],
      ['Arun P', 'Cook', 14, 4, 1, 0, 1, 3, '0 h'],
      ['Murugan S', 'Tandoor cook', 16, 0, 0, 0, 0, 3, '3 h'],
      ['Lakshmi R', 'Kitchen helper', 15, 0, 0, 1, 0, 3, '0 h'],
      ['Karthik V', 'Captain', 16, 2, 0, 0, 0, 3, '1 h'],
      ['Divya N', 'Waiter', 13, 0, 0, 0, 3, 3, '0 h'],
      ['Imran K', 'Waiter', 15, 3, 0, 1, 0, 3, '0 h'],
      ['Prakash J', 'Juice counter', 15, 2, 0, 1, 0, 3, '2 h'],
      ['Meena S', 'Cleaner', 14, 0, 1, 1, 0, 3, '0 h'],
      ['Babu R', 'Dishwasher', 13, 1, 0, 3, 0, 3, '0 h'],
    ];
    const sal = [
      ['Anand T', 28000, 30, '–', '–', '–', 28000],
      ['Ravi Kumar', 18000, 28.5, '+ ₹150', '− ₹900', '− ₹1,500', 15750],
      ['Selvi M', 24000, 30, '+ ₹400', '–', '–', 24400],
      ['Arun P', 17000, 29.5, '–', '− ₹283', '–', 16717],
      ['Murugan S', 18000, 30, '–', '–', '–', 18000],
      ['Karthik V', 16000, 30, '–', '–', '− ₹1,000', 15000],
      ['Divya N', 13000, 29, '–', '− ₹433', '–', 12567],
    ];
    const body =
      v === 'Attendance'
        ? tbl(
            [
              'Name',
              '#Present',
              '#Late',
              '#Half day',
              '#Absent',
              '#Leave',
              '#Week off',
              '#Overtime',
            ],
            att.map((r) => [
              `<b>${r[0]}</b><div class="muted" style="font-size:12px">${r[1]}</div>`,
              r[2],
              r[3] > 2 ? `<span class="down">${r[3]}</span>` : r[3],
              r[4],
              r[5],
              r[6],
              r[7],
              r[8],
            ]),
          ) +
          '<small class="muted">1 to 19 December. Late means 10 minutes after the shift starts. Overtime is paid at the normal hourly rate.</small>'
        : v === 'Salary sheet'
          ? tbl(
              [
                'Name',
                '#Monthly salary',
                '#Days paid',
                '#Overtime',
                '#Unpaid days',
                '#Advance',
                '#Paid',
              ],
              sal.map((r) => [
                `<b>${r[0]}</b>`,
                money(r[1]),
                r[2],
                r[3],
                r[4],
                r[5],
                `<b>${money(r[6])}</b>`,
              ]),
            )
          : v === 'Advances left'
            ? tbl(
                ['Name', '#Given', '#Taken back', '#Left'],
                [
                  ['Ravi Kumar', 6000, 3000, 3000],
                  ['Arun P', 10000, 4000, 6000],
                  ['Meena A', 2000, 1000, 1000],
                ].map((r) => [
                  `<b>${r[0]}</b>`,
                  money(r[1]),
                  money(r[2]),
                  `<b>${money(r[3])}</b>`,
                ]),
              )
            : tbl(
                [
                  'Name',
                  '#Discounts',
                  '#Discount value',
                  '#Cancels',
                  'Main reason',
                ],
                [
                  ['Karthik V', 42, 8940, 13, 'Guest changed the order'],
                  ['Ravi Kumar', 31, 6120, 6, 'Wrong item tapped'],
                  ['Anand T', 8, 1420, 2, 'Guest complaint'],
                ].map((r) => [
                  `<b>${r[0]}</b>`,
                  r[1],
                  money(r[2]),
                  r[3] > 10 ? `<span class="down">${r[3]}</span>` : r[3],
                  r[4],
                ]),
              );
    return `<div class="content">${repBar('the staff report')}${kpis([
      ['Came on time', '92%', 'Of shifts this month', 'up'],
      ['Paid in November', '₹1,86,400', '12 staff, paid 1 Dec'],
      ['Advances to recover', '₹10,000', '3 staff'],
      ['Cancels this month', '21 bills', '₹7,320, 13 by Karthik', 'down'],
    ])}${card('', `${gseg('stv', 'Attendance', ['Attendance', 'Salary sheet', 'Advances left', 'Discounts and cancels'])}${body}`, '', { sub: 'The file follows the tab you have open.' })}</div>`;
  },
});
scr({
  id: 'rep-pnl',
  mod: 'rep',
  kind: 'desk',
  name: 'Profit and loss',
  icon: 'rep',
  sub: 'Profit and loss for any dates, with the way costs are counted shown',
  render() {
    const days = G('pb', 'By days in the range') === 'By days in the range';
    const inc = [
        ['Sales before GST', 1094600],
        ['Delivery app sales', 223850],
      ],
      food = 312450 + 149010;
    const run = [
      ['Salaries', days ? 117065 : 186400],
      ['Rent', days ? 27581 : 45000],
      ['Electricity', days ? 6852 : 21760],
      ['Delivery app commission', 49247],
      ['Gas', 24600],
      ['Repairs and cleaning', 18900],
      ['Software and internet', 8260],
      ['Packaging', 4140],
      ['Other', 2767],
    ];
    const income = 1318450,
      runT = run.reduce((a, r) => a + r[1], 0),
      gross = income - food,
      net = gross - runT;
    return `<div class="content">${repBar('profit and loss')}<div class="row wrap"><span class="t2">Count salaries, rent and bills</span>${gseg('pb', 'By days in the range', ['By days in the range', 'When paid'])}<small class="muted">${days ? 'Salaries and rent for the days in range' : 'Salaries and rent as paid'}</small></div>
  ${kpis([
    ['Income', money(income), 'Sales before GST, after discounts'],
    [
      'Food cost',
      Math.round((food / income) * 1000) / 10 + '%',
      'Of income. Aim for under 35%.',
    ],
    ['Running costs', money(runT), ''],
    [
      'Net profit',
      money(net),
      Math.round((net / income) * 1000) / 10 + '% of income',
      'up',
    ],
  ])}
  ${g2(
    card(
      'Money in',
      `${inc.map(([a, b]) => kv(a, money(b))).join('')}${kv('Total income', money(income), { strong: 1 })}${kv('Cost of food', '− ' + money(food), { cls: 'down' })}${kv('Gross profit', money(gross), { strong: 1 })}<b style="margin-top:8px">Running costs</b>${run.map(([a, b]) => kv(a, '− ' + money(b))).join('')}${kv('Net profit', money(net), { strong: 1, big: 1, cls: 'up' })}`,
    ),
    card(
      'Net profit by month',
      barChart(
        [
          ['Aug', 684200 * 0.38],
          ['Sep', 712900 * 0.38],
          ['Oct', 658400 * 0.38],
          ['Nov', 801300 * 0.38],
          ['Dec', net],
        ].map(([a, b]) => [a, Math.round(b)]),
        200,
        money,
      ),
      '',
      {
        sub: 'December covers 1 to 19 Dec only. Point at a month for its total.',
      },
    ) +
      card(
        'Where each ₹100 of income went',
        [
          ['Food', food],
          ['Salaries and rent', run[0][1] + run[1][1]],
          ['Other running costs', runT - run[0][1] - run[1][1]],
          ['Profit', net],
        ]
          .map(
            ([l, v]) =>
              `<div class="col" style="gap:4px"><div class="row"><span style="flex:1">${l}</span><b>₹${Math.round((v / income) * 100)}</b></div>${bar((v / income) * 100, l === 'Profit' ? 'var(--ok)' : 'var(--btn)')}</div>`,
          )
          .join(''),
      ),
  )}</div>`;
  },
});
/* reports phone */
const repNav = (cur) =>
  phNav(
    [
      ['today', 'Today', 'rep', 'rep-ph-today'],
      ['add', 'Add', 'plus', 'rep-ph-add'],
      ['cash', 'Cash', 'cash', 'rep-ph-cash'],
      ['reports', 'Reports', 'receipt', 'rep-ph-reports'],
    ],
    cur,
  );
scr({
  id: 'rep-ph-today',
  mod: 'rep',
  kind: 'phone',
  name: 'Today',
  desc: "The owner's day at a glance",
  icon: 'rep',
  render() {
    return phone(
      phHead(
        'Today',
        'Sat 19 Dec, updated 9:40 PM',
        pick('', ['All branches'], 'All branches', { style: 'width:130px' }),
      ),
      `<div class="col" style="gap:12px">${card('', `<small class="muted">Sales today</small><b style="font-size:30px">₹86,450</b><small class="up">8% more than last Saturday</small><small class="t2">212 bills, average ₹408</small>`)}
  <div class="kpis" style="grid-template-columns:1fr 1fr;gap:10px">${kpi('Cash in hand', '₹20,910', 'Day not closed yet')}${kpi('Spent today', '₹14,040', '6 entries')}</div>
  ${card('Sales by hour', barChart(HOURS, 170), '', { sub: 'Busiest: 1 PM, ₹11,200' })}${card('How people paid', payDonut())}
  ${card('Needs a look', NEEDS.map(([a, b, t]) => `<div class="row" style="border-top:1px solid var(--border);padding-top:8px"><span class="kdot" style="background:${toneOf[t] ? toneOf[t][1] : 'var(--danger)'}"></span><span style="flex:1"><b>${a}</b><small class="muted" style="display:block">${b}</small></span></div>`).join(''), chip('4', 'bad'))}
  ${card(
    'Best sellers',
    BEST.slice(0, 3)
      .map(([c, n, q]) => kv(n, `${q} sold`))
      .join(''),
  )}${card(
    'Low stock',
    LOWS.slice(0, 3)
      .map(([a, , c]) => kv(a, `<span class="down">${c}</span>`))
      .join(''),
  )}</div>`,
      repNav('today'),
    );
  },
});
scr({
  id: 'rep-ph-add',
  mod: 'rep',
  kind: 'phone',
  name: 'Add expense',
  desc: 'Saved to today, [Branch name]',
  icon: 'plus',
  render() {
    return phone(
      phHead('Add expense', 'Saved to today, [Branch name]'),
      `<div class="col" style="gap:12px">${expForm(1)}</div>`,
      repNav('add'),
    );
  },
});
scr({
  id: 'rep-ph-cash',
  mod: 'rep',
  kind: 'phone',
  name: 'Cash book',
  desc: 'Checked against the day close',
  icon: 'cash',
  render() {
    return phone(
      phHead('Cash book', 'Checked against the day close'),
      `<div class="col" style="gap:12px">${card('Today, Sat 19 Dec', `${kv('Opening cash', '₹4,530', { line: false })}${kv('Cash sales', '+ ₹28,620', { cls: 'up' })}${kv('Cash spent <small class="muted">5 entries</small>', '− ₹12,240', { cls: 'down' })}${kv('Taken to the bank', '₹0')}${kv('Cash there should be', '₹20,910', { strong: 1, big: 1 })}`, chip('Not closed yet', 'warn'))}
  ${card(
    'Last 6 days',
    [
      ['Fri 18 Dec', '₹4,530', 'Short ₹420', 'bad'],
      ['Thu 17 Dec', '₹5,570', 'Matches', 'ok'],
      ['Wed 16 Dec', '₹5,280', 'Matches', 'ok'],
      ['Tue 15 Dec', '₹5,760', 'Extra ₹50', 'warn'],
      ['Mon 14 Dec', '₹4,990', 'Matches', 'ok'],
      ['Sun 13 Dec', '₹5,470', 'Matches', 'ok'],
    ]
      .map(
        ([d, c, s, t]) =>
          `<div class="row" style="border-top:1px solid var(--border);padding-top:8px"><span style="flex:1"><b>${d}</b><small class="muted" style="display:block">Counted ${c}</small></span>${chip(s, t)}</div>`,
      )
      .join(''),
  )}</div>`,
      repNav('cash'),
    );
  },
});
scr({
  id: 'rep-ph-reports',
  mod: 'rep',
  kind: 'phone',
  name: 'Reports',
  desc: 'Tap one to open, or export',
  icon: 'receipt',
  render() {
    return phone(
      phHead('Reports', 'Tap one to open, or export'),
      `<div class="col" style="gap:12px">${gseg('prr', 'Month', ['Today', 'Week', 'Month'])}${card('Sales, 1 to 19 Dec', `<b style="font-size:26px">₹13,18,450</b>${barChart(DAYS14, 140, money, (d, i) => i === 13)}<small class="muted">3,256 bills. Point at a day for its total.</small>`)}
  <div class="kpis" style="grid-template-columns:1fr 1fr;gap:10px">${kpi('Net profit', '₹5,49,278', '41.7% of income', 'up')}${kpi('GST to pay', '₹54,730', 'GSTR-3B by 20 Jan')}${kpi('Owed to suppliers', '₹46,800', '₹18,400 is late', 'down')}${kpi('Food cost', '35.0%', 'Of income')}</div>
  ${[
    ['Sales', 'By day, hour, item, category, payment, cashier', 'rep-sales'],
    ['GST', 'Monthly, for your accountant', 'rep-gst'],
    ['Stock and purchases', 'Used, wasted, bought and owed', 'rep-inv'],
    ['Staff', 'Attendance, salary sheet, advances, cancels', 'rep-staff'],
    ['Profit and loss', 'Any dates you pick', 'rep-pnl'],
  ]
    .map(
      ([a, b, go]) =>
        `<button class="needrow card" style="padding:12px" data-a="go" data-v="${go}"><span style="flex:1;text-align:left"><b>${a}</b><small class="muted" style="display:block">${b}</small></span>${ic('next')}</button>`,
    )
    .join('')}
  <div class="row">${btn('Export PDF', { style: 'flex:1' })}${btn('Export Excel', { style: 'flex:1' })}</div></div>`,
      repNav('reports'),
    );
  },
});
Object.assign(ACT, {
  expcat: (v) => {
    S.newExp.cat = v;
  },
  exppay: (v) => {
    S.newExp.pay = v;
  },
  saveexp: () => {
    const e = S.newExp,
      a = parseFloat(e.amt);
    if (!a) {
      toast('Type an amount first');
      return;
    }
    S.exp.unshift([
      '19 Dec',
      e.cat,
      e.note || e.cat,
      e.pay,
      a,
      'By hand',
      'Missing',
    ]);
    S.g.expSaved = `Saved. ${e.cat}, ${money(a)}, paid ${e.pay === 'Cash' ? 'in cash' : 'by ' + e.pay}.`;
    S.newExp = { cat: 'Gas', amt: '', note: '', pay: 'Cash' };
    if (S.dlg) {
      S.dlg = null;
      toast('Expense saved');
    }
  },
  recsel: (v) => {
    S.recSel = +v;
  },
  recpaid: (v) => {
    S.recPaid[v] = 1;
    toast(RECUR[v][0] + ' marked paid and added to Expenses');
  },
});
Object.assign(INP, {
  exp: (el) => {
    S.newExp[el.dataset.v] = el.value;
    S.g.expSaved = '';
    return true;
  },
});

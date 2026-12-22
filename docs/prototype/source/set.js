/* ---------- settings ---------- */
const SETNAV = [
  [
    'Business',
    [
      ['set-business', 'Business and tax'],
      ['set-bill', 'Bill layout'],
      ['set-numbering', 'Numbering and features'],
    ],
  ],
  [
    'Hardware',
    [
      ['set-printers', 'Printers'],
      ['set-devices', 'Devices'],
    ],
  ],
  [
    'Rules and look',
    [
      ['set-rules', 'Staff, kitchen and look'],
      ['set-theme', 'Theme and colours'],
    ],
  ],
  [
    'System',
    [
      ['set-backups', 'Backups and remote access'],
      ['set-updates', 'Updates'],
    ],
  ],
];
function setFrame(body, actions = '') {
  return `<div class="content"><div class="setwrap"><nav class="setnav card pad" style="padding:8px" aria-label="Settings sections">${SETNAV.map(([g, l]) => `<div class="navgrp" style="padding-top:8px">${g}</div>${l.map(([id, n]) => `<button class="nav ${S.scr === id ? 'on' : ''}" data-a="go" data-v="${id}">${n}</button>`).join('')}`).join('')}<div class="navgrp" style="padding-top:8px">Later</div><button class="nav" data-a="go" data-v="set-updates">Branches <span class="chip grey" style="margin-left:auto;height:20px">Coming later</span></button><div class="navgrp" style="padding-top:8px">Phone</div><button class="nav ${S.scr === 'set-phone' ? 'on' : ''}" data-a="go" data-v="set-phone">${ic('phone')}Phone screens</button></nav><div class="col" style="gap:16px;min-width:0">${actions ? `<div class="row wrap"><div class="grow"></div>${actions}</div>` : ''}${body}</div></div></div>`;
}
const saveBar = () =>
  `${btn('Discard')}${btn('Save changes', { pri: 1, toast: 'Settings saved' })}`;
const setScr = (id, name, icon, fn, actions) =>
  scr({
    id,
    mod: 'set',
    kind: 'desk',
    name,
    icon,
    noTabs: true,
    render: () => setFrame(fn(), actions === undefined ? saveBar() : actions),
  });
setScr(
  'set-business',
  'Business and tax',
  'set',
  () =>
    card(
      'Business details',
      `<div class="row wrap"><div class="logo" style="width:64px;height:64px;font-size:24px">R</div><div style="flex:1;min-width:200px"><b>Restaurant logo</b><div class="muted" style="font-size:13px">Prints at the top of bills in black and white. Square works best.</div></div>${btn('Upload logo', { sm: 1, icon: 'upload' })}</div><div class="g2e">${field('Restaurant name', '[Restaurant name]')}${field('Name on bills, if different', '', { ph: 'Optional' })}${field('Address', '[Street address]')}${field('City', '[City]')}${pick('State', ['Tamil Nadu', 'Karnataka', 'Kerala', 'Andhra Pradesh'], 'Tamil Nadu')}${field('PIN code', '[PIN code]')}${field('Phone', '[Phone number]')}${field('Email for reports', '[Email address]')}${field('GSTIN', '[GSTIN]', { hint: '15 characters. Leave empty if you are not registered.' })}${field('FSSAI licence number', '[FSSAI number]', { hint: '14 digits. Printed on bills, as the law asks.' })}</div>`,
      '',
      { sub: 'These print on every bill and on GST reports.' },
    ) +
    card(
      'Tax setup',
      tbl(
        ['GST rate', 'Rate', 'How it shows on the bill', ''],
        [
          [
            '<b>Restaurant food and drinks</b>',
            '5%',
            '2.5% CGST and 2.5% SGST, no input credit',
            chip('Default', 'info'),
          ],
          [
            '<b>Packed items sold at MRP</b>',
            'Included in MRP',
            'No GST added on the bill',
            chip('In use', 'ok'),
          ],
          [
            '<b>No GST</b>',
            '0%',
            'For items you mark as exempt',
            chip('Not used', 'grey'),
          ],
        ],
      ) +
        btn('+ Add a GST rate', {
          sm: 1,
          soft: 1,
          style: 'align-self:flex-start',
        }) +
        `<div class="col" style="gap:6px"><span class="lab">Menu prices are</span>${gseg('pincl', 'Before GST', ['Before GST', 'Including GST'])}${G('pincl', 'Before GST') === 'Including GST' ? '<small class="muted">A ₹200 dish shows as ₹200 on the bill, with ₹9.52 GST inside it.</small>' : ''}</div><div class="col" style="gap:6px"><span class="lab">Round off the bill total</span>${gseg('round', 'To ₹1', ['To ₹1', 'To ₹5', 'Off'])}${G('round', 'To ₹1') === 'Off' ? '<small class="muted">The total keeps its paise, like ₹418.50.</small>' : ''}</div>${trow('Show CGST and SGST separately', 'The law asks for this on a tax invoice', 'cgsg', true)}${trow('Service charge', 'Off. If you turn it on, it must be optional for customers.', 'svc', false)}`,
      '',
      { sub: 'How GST is worked out on each bill.' },
    ),
);
const receipt = (w, o = {}) => {
  const ta = o.lang !== 'English';
  return `<div class="receipt ${w === '58 mm' ? 'r58' : ''} ${o.large ? 'rl' : ''}"><div class="rc">${o.logo !== false ? '<div class="rlogo">R</div>' : ''}<b>[Restaurant name]</b><div>[Street address], [City]</div><div>Phone [Phone number]</div>${o.ids !== false ? '<div>GSTIN [GSTIN]</div><div>FSSAI [FSSAI number]</div>' : ''}<b style="margin-top:6px">TAX INVOICE</b>${ta ? '<div>வரி விலைப்பட்டியல்</div>' : ''}</div><div class="rl2"><span>MN/26-27/18342</span><span>19 Dec, 8:42 PM</span></div><div class="rl2"><span>Table 6</span><span>Cashier Ravi</span></div><div class="rdash"></div>
  ${[
    ['Chicken biryani', 'சிக்கன் பிரியாணி', 1, '220.00'],
    ['Masala dosa', 'மசாலா தோசை', 2, '180.00'],
    ['Filter coffee', 'ஃபில்டர் காபி', 2, '60.00'],
  ]
    .map(
      ([e, t, q, a]) =>
        `<div class="rl2"><span style="flex:1">${o.lang === 'Tamil' ? t : e}${o.lang === 'Both' ? `<br><small>${t}</small>` : ''}</span><span style="width:24px;text-align:right">${q}</span><span style="width:64px;text-align:right">${a}</span></div>`,
    )
    .join('')}<div class="rdash"></div>
  <div class="rl2"><span>Subtotal</span><span>460.00</span></div>${o.split !== false ? '<div class="rl2"><span>CGST 2.5%</span><span>11.50</span></div><div class="rl2"><span>SGST 2.5%</span><span>11.50</span></div>' : '<div class="rl2"><span>GST 5%</span><span>23.00</span></div>'}<div class="rl2"><span>Round off</span><span>0.00</span></div><div class="rl2 rbig"><span>TOTAL</span><span>₹483.00</span></div><div class="rl2"><span>Paid by</span><span>UPI</span></div>
  ${o.qr !== false ? `<div class="rc">${qr(w === '58 mm' ? 80 : 96)}<div>Scan to pay ₹483 by UPI</div></div>` : ''}<div class="rc" style="margin-top:6px">${o.foot || 'Thank you, visit again'}</div></div>`;
};
setScr('set-bill', 'Bill layout', 'receipt', () =>
  g2(
    card(
      'Bill layout',
      `<div class="col" style="gap:6px"><span class="lab">Paper width <small class="muted" style="font-weight:400">Match the roll in your printer.</small></span>${gseg('bw', '80 mm', ['58 mm', '80 mm'])}</div><div class="col" style="gap:6px"><span class="lab">Print size</span>${gseg('bsz', 'Normal', ['Normal', 'Large'])}</div><div class="col" style="gap:6px"><span class="lab">Language on the bill</span>${gseg('blang', 'Both', ['English', 'Tamil', 'Both'])}<small class="muted">Item names come from the Menu. Tamil names print where you have added them.</small></div>${trow('Print the logo', 'Black and white, at the top', 'blogo', true)}${trow('Print GSTIN and FSSAI number', 'Needed on a tax invoice', 'bids', true)}${trow('Show CGST and SGST lines', 'Off shows one GST line', 'bsplit', true)}${trow('UPI QR code for the total', 'Customers scan it to pay the exact amount', 'bqr', true)}${field('Header lines, under the name', 'Pure veg and non-veg · AC dining', { area: 1 })}${field('Footer', 'Thank you, visit again', { area: 1 })}`,
      '',
      { sub: 'Changes show in the preview straight away.' },
    ),
    card(
      'Preview',
      receipt(G('bw', '80 mm'), {
        lang: G('blang', 'Both'),
        large: G('bsz', 'Normal') === 'Large',
        logo: G('blogo', true),
        ids: G('bids', true),
        split: G('bsplit', true),
        qr: G('bqr', true),
      }) +
        `<div class="row">${btn('Print a test bill', { icon: 'print' })}${btn('Same for KOT', { sm: 1 })}</div>`,
    ),
  ),
);
setScr(
  'set-numbering',
  'Numbering and features',
  'grid',
  () =>
    card(
      'Bill and KOT numbers',
      `<b>Bills</b><div class="g2e">${field('Starts with', 'MN', { hint: 'Up to 4 letters, like the branch initials' })}${pick('Year in the number', ['Financial year', 'Date', 'None'], 'Financial year')}${pick('Number length', ['4 digits', '5 digits', '6 digits'], '5 digits')}${pick('Start again from 1', ['Each 1 April', 'Never'], 'Each 1 April')}</div><small class="muted">GST bill numbers must not repeat in a financial year, so bills can't start again each day.</small>${kv('Next bill number', '<span class="mono">MN/26-27/18343</span>')}<b style="margin-top:8px">Kitchen tickets (KOT)</b><div class="g2e">${field('Starts with', 'K')}${pick('Start again from 1', ['Every day', 'Each shift', 'Never'], 'Every day')}</div>${kv('Next KOT number <small class="muted">Short, so the kitchen can call it out</small>', '<span class="mono">K-125</span>')}`,
      '',
      {
        sub: 'For [Branch name]. Each branch gets its own series when branches come.',
      },
    ) +
    card(
      'Features',
      `${trow('Table ordering', 'Captains take orders on their phones at the table', 'f1', true)}${trow('Kitchen screen', 'Orders show on a screen in the kitchen, as well as printing', 'f2', true)}${trow('Swiggy and Zomato orders', 'App orders come into billing and the kitchen on their own', 'f3', false)}${trow('Rooms', 'Room bookings and food billed to a room', 'f4', false)}${trow('Prepared items', 'Track batch-cooked items like gravy bases and dough as stock', 'f5', false)}<div class="row" style="padding:10px 0;border-top:1px solid var(--border)"><div style="flex:1"><b>Branches</b><div class="muted" style="font-size:13px">Run more than one outlet from one place. Coming in a later update.</div></div>${chip('Coming later', 'grey')}</div>`,
      '',
      {
        sub: 'Turn on only what you use. Screens for a feature hide when it is off.',
      },
    ),
);
const PRN = [
  [
    'Counter printer',
    '80 mm',
    'USB',
    'Counter 1 computer',
    'Bills, day close',
    'None',
    'Ready',
  ],
  [
    'Kitchen printer',
    '80 mm',
    'Network',
    '192.168.1.51',
    'KOT, main kitchen and tandoor',
    'Counter printer',
    'Ready',
  ],
  [
    'Juice counter printer',
    '58 mm',
    'Network',
    '192.168.1.52',
    'KOT, juice and coffee',
    'Kitchen printer',
    'Offline',
  ],
  [
    'Spare printer',
    '80 mm',
    'USB',
    'Counter 2 computer',
    'Nothing yet',
    'None',
    'Paper low',
  ],
];
setScr(
  'set-printers',
  'Printers',
  'print',
  () =>
    card(
      'Printers',
      tbl(
        ['Printer', 'Connected by', 'Prints', 'Backup', 'Status', ''],
        PRN.map((p) => [
          `<b>${p[0]}</b><div class="muted" style="font-size:12px">${p[1]}</div>`,
          `${p[2]}<div class="muted" style="font-size:12px">${p[3]}</div>`,
          p[4],
          p[5],
          chip(
            p[6],
            p[6] === 'Ready' ? 'ok' : p[6] === 'Offline' ? 'bad' : 'warn',
          ),
          btn('Test print', { sm: 1, toast: 'Test sent to ' + p[0] }),
        ]),
      ) +
        `<div class="warnbox" style="margin:0 16px 16px;background:var(--danger-soft);color:var(--danger)">Juice counter printer is offline since 7:52 PM. Its tickets are going to the kitchen printer for now.</div>`,
      '',
      { flush: 1, sub: '4 printers. Status updates every few seconds.' },
    ) +
    card(
      'Where each ticket prints',
      tbl(
        ['What prints', 'From', 'On'],
        [
          ['Bills', 'Counter 1', 'Counter printer'],
          ['KOT, main kitchen', 'All counters and captains', 'Kitchen printer'],
          ['KOT, tandoor', 'All counters and captains', 'Kitchen printer'],
          [
            'KOT, juice and coffee',
            'All counters and captains',
            'Juice counter printer',
          ],
          ['Day close and cash count', 'Counter 1', 'Counter printer'],
        ].map((r) => [
          `<b>${r[0]}</b>`,
          r[1],
          `<select class="field" style="height:36px"><option>${r[2]}</option><option>Counter printer</option><option>Kitchen printer</option><option>Spare printer</option></select>`,
        ]),
      ),
      '',
      { flush: 1, sub: 'Pick the printer for each kind of ticket.' },
    ) +
    card(
      'Add a printer',
      `<div class="col" style="gap:6px"><span class="lab">Connected by</span>${gseg('pcon', 'Network', ['Network', 'USB', 'Bluetooth'])}</div><div class="g2e">${field('Printer address', '192.168.1.53')}${field('Port', '9100')}</div>${btn('Find printers on this network', { sm: 1, icon: 'search', style: 'align-self:flex-start' })}<div class="g2e">${field('Name', 'Tandoor printer')}${pick('Paper width', ['80 mm', '58 mm'], '80 mm')}${pick('Prints', ['KOT, tandoor', 'Bills'], 'KOT, tandoor')}${pick('If it stops, send to', ['Kitchen printer', 'Counter printer'], 'Kitchen printer')}</div>${trow('Cut the paper after each ticket', 'If the printer has a cutter', 'pcut', true)}${trow('Beep when a ticket prints', 'Helps in a noisy kitchen', 'pbeep', true)}${trow('Open the cash drawer', 'Only for a counter printer with a drawer', 'pdraw', false)}<div class="row">${btn('Print a test page', { icon: 'print' })}${btn('Add printer', { pri: 1, toast: 'Printer added' })}</div>`,
    ),
  btn('+ Add printer', { pri: 1 }),
);
const DEV = [
  [
    'Counter 1 computer',
    'Windows computer',
    'Billing',
    'Online now',
    'Inside',
    'Approved',
  ],
  [
    'Counter 2 computer',
    'Windows computer',
    'Billing',
    '2 minutes ago',
    'Inside',
    'Approved',
  ],
  [
    'Kitchen screen',
    'Android tablet',
    'Kitchen',
    'Online now',
    'Inside',
    'Approved',
  ],
  [
    'New Android phone',
    'Asked to join at 9:31 PM',
    'Captain app',
    '—',
    'Inside',
    'Waiting',
  ],
  [
    'Karthik V',
    'Android phone',
    'Captain app',
    '5 minutes ago',
    'Inside',
    'Approved',
  ],
  [
    'Anand T',
    'Android phone',
    'Manager app',
    'Yesterday, 11:02 PM',
    'Inside',
    'Approved',
  ],
  [
    'Owner phone',
    'iPhone',
    'Owner app',
    '1 hour ago',
    'From outside',
    'Approved',
  ],
  [
    'Old billing tablet',
    'Android tablet',
    'Billing',
    '2 December',
    'Inside',
    'Blocked',
  ],
];
setScr(
  'set-devices',
  'Devices',
  'phone',
  () =>
    g2(
      card(
        'Add a phone or tablet',
        `<div class="row wrap" style="gap:16px">${qr(140)}<div class="col" style="flex:1;min-width:200px;gap:8px"><p class="t2" style="margin:0">Open the camera on the new device and scan this code. Then approve it in the list below.</p>${chip('Code works for 9 more minutes', 'warn')}${btn('Make a new code', { sm: 1, icon: 'refresh', style: 'align-self:flex-start' })}</div></div>`,
      ),
      card(
        'How devices connect',
        `${kv(`Inside the restaurant <small class="muted" style="display:block">Same Wi-Fi as the main computer</small>`, `${chip('Working', 'ok')}<div class="mono" style="font-size:12px">http://192.168.1.10:8080</div>`, { line: false })}${kv(`From outside <small class="muted" style="display:block">Through Cloudflare Tunnel, for the owner app</small>`, `${chip('Connected', 'ok')}<div class="mono" style="font-size:12px">https://[your-address]</div>`)}`,
      ),
      'g2e',
    ) +
    card(
      'Devices',
      tbl(
        ['Device', 'Used for', 'Last seen', 'Status', ''],
        DEV.map((d, i) => {
          const st = S.g['dev' + i] || d[5];
          return [
            `<b>${d[0]}</b>${i === 0 ? ' ' + chip('This is the main computer', 'info') : ''}<div class="muted" style="font-size:12px">${d[1]}</div>`,
            d[2],
            `${d[3]}<div class="muted" style="font-size:12px">${d[4]}</div>`,
            chip(
              st,
              st === 'Approved' ? 'ok' : st === 'Waiting' ? 'warn' : 'bad',
            ),
            i === 0
              ? ''
              : st === 'Waiting'
                ? `<div class="row">${btn('Block', { sm: 1, a: 'gset', v: 'dev' + i + '|Blocked' })}${btn('Approve', { sm: 1, pri: 1, a: 'gset', v: 'dev' + i + '|Approved' })}</div>`
                : st === 'Blocked'
                  ? btn('Unblock', {
                      sm: 1,
                      a: 'gset',
                      v: 'dev' + i + '|Approved',
                    })
                  : btn('Block', {
                      sm: 1,
                      a: 'gset',
                      v: 'dev' + i + '|Blocked',
                    }),
          ];
        }),
      ) +
        `<small class="muted" style="padding:0 16px 14px">A device not seen for 30 days is signed out and must be approved again.</small>`,
      '',
      {
        flush: 1,
        sub: 'Only approved devices can open the app. Blocking one signs it out at once.',
      },
    ),
  btn('Sign out all phones', { danger: 1 }),
);
const stepper = (k, d, unit) =>
  `<div class="row"><div class="qty"><button data-a="gstep" data-v="${k}|-1|${d}" aria-label="Less">−</button><span style="width:44px">${G(k, d)}</span><button data-a="gstep" data-v="${k}|1|${d}" aria-label="More">+</button></div><span class="t2">${unit}</span></div>`;
const rulesBody = (ph) => `${card(
  'Staff rules',
  `<div class="col" style="gap:6px"><span class="lab">Mark late after the shift starts</span>${stepper('late', 10, 'minutes')}<small class="muted">A 7:00 AM shift counts as late from 7:${String(G('late', 10) + 1).padStart(2, '0')}.</small></div><div class="col" style="gap:6px"><span class="lab">Overtime pay</span>${gseg(
    'ot',
    '1.5',
    [
      ['Same', 'Same as normal'],
      ['1.5', '1.5 times'],
      ['2', '2 times'],
    ],
  )}</div><div class="col" style="gap:6px"><span class="lab">Salary for one day</span>${gseg('basis', 'Fixed 30 days', ['Fixed 30 days', 'Days in the month'])}</div>${trow('Selfie at check-in', 'Staff take a photo when they check in at the counter', 'selfie', true)}${trow("Overtime needs a manager's OK", 'Extra hours count only after approval', 'otok', true)}`,
  '',
  { sub: 'Used by attendance and payroll.' },
)}
  ${card('Kitchen', `<div class="col" style="gap:6px"><span class="lab">Show an order as late after</span>${stepper('klate', 15, 'minutes')}<small class="muted">The ticket turns red on the kitchen screen.</small></div>${trow('Ask before marking ready', 'Stops a ticket being cleared by mistake', 'kask', false)}${trow('Sound for a new order', 'Off by default', 'ksnd', false)}`)}
  ${
    ph
      ? ''
      : card(
          'Look and language',
          `<div class="col" style="gap:6px"><span class="lab">Theme</span>${seg(
            'mode',
            S.mode,
            [
              ['light', 'Light'],
              ['dark', 'Dark'],
              ['system', 'Match the device'],
            ],
          )}<small class="muted">All devices use this unless changed on the device.</small></div><div class="col" style="gap:6px"><span class="lab">Language on screens</span>${gseg('slang', 'English', ['English', 'தமிழ் Tamil'])}<small class="muted">Bills have their own language setting, in Bill layout.</small></div>${trow('Food photos on billing', 'Turn off for a faster, denser item grid', 'fph', true)}${trow('Bigger text on the counter', 'Easier to read from a distance', 'big', false)}`,
          '',
          { sub: 'Each device can change these for itself too.' },
        )
  }`;
setScr('set-rules', 'Staff, kitchen and look', 'staff', () => rulesBody());
setScr(
  'set-theme',
  'Theme and colours',
  'palette',
  () => themeSet(),
  btn('Reset to clean', { a: 'color', v: 'CLEAN' }),
);
function themeSet() {
  const lt = themeOf(S.color, false),
    dk = themeOf(S.color, true),
    isP = PRESETS.some((p) => p[1] === S.color),
    deeper = fit(hexOf(S.color), '#FFFFFF', '#000000', 4.5);
  const scale = (t) =>
    [
      ['Soft', t.primarySoft, t.primaryText],
      ['Border', t.pBorder, t.text],
      ['Chart', t.tint, '#111827'],
      ['Button', t.btn, t.onBtn],
      ['Hover', t.btnHover, t.onBtn],
      ['Pressed', t.btnPressed, t.onBtn],
      ['Text', t.primaryText, t.surface],
      ['Page', t.bg, t.text],
    ]
      .map(
        ([n, b, f]) =>
          `<div style="background:${b};color:${f}"><span>${n}</span><span style="opacity:.8">${b}</span></div>`,
      )
      .join('');
  const pv = G('pv', isDark() ? 'Dark' : 'Light'),
    t = themeOf(S.color, pv === 'Dark');
  const mini = `<div class="minibill" style="background:${t.bg};color:${t.text};border-color:${t.border}"><div class="mb-side" style="background:${t.surface};border-color:${t.border}">${['bill', 'menu', 'kitchen', 'rep'].map((k, i) => `<span style="background:${i ? 'transparent' : t.primarySoft};color:${i ? t.text3 : t.primaryText}">${ic(k)}</span>`).join('')}</div><div class="mb-main"><div class="row"><b style="flex:1">Counter billing</b><small style="color:${t.text3}">Photos</small><span class="switch on" style="background:${t.btn};transform:scale(.8)"></span></div><div class="row" style="gap:6px">${['All', 'Biryani', 'Tiffin'].map((c, i) => `<span class="mb-pill" style="background:${i ? t.surface : t.btn};color:${i ? t.text2 : t.onBtn};border-color:${t.border}">${c}</span>`).join('')}</div><div class="mb-grid">${[
    ['Chicken biryani', '₹220', 1],
    ['Masala dosa', '₹90'],
    ['Parotta set', '₹100'],
    ['Paneer butter', '₹200'],
    ['Filter coffee', '₹30'],
    ['Veg meals', '₹150'],
  ]
    .map(
      ([n, p, on]) =>
        `<div style="background:${on ? t.primarySoft : t.surface};border-color:${on ? t.btn : t.border}"><small>${n}</small><b>${p}</b></div>`,
    )
    .join(
      '',
    )}</div></div><div class="mb-cart" style="background:${t.surface};border-color:${t.border}"><b>Table 4</b>${[
    ['2 × Chicken biryani', '₹440'],
    ['3 × Masala dosa', '₹270'],
    ['4 × Filter coffee', '₹120'],
  ]
    .map(
      ([a, b]) =>
        `<div class="row" style="font-size:11px"><span style="flex:1">${a}</span><span>${b}</span></div>`,
    )
    .join(
      '',
    )}<small style="color:${t.primaryText};font-weight:600">+ Add a note</small><div class="row" style="margin-top:auto"><b style="flex:1">Total</b><b>₹1,240</b></div><span class="mb-btn" style="background:${t.btn};color:${t.onBtn}">Charge ₹1,240</span></div></div>`;
  const mph = `<div class="miniph" style="background:${t.bg};color:${t.text}"><div style="padding:12px;background:${t.surface};border-bottom:1px solid ${t.border}"><b>Today</b><div style="font-size:11px;color:${t.text3}">Sat 19 Dec</div></div><div style="padding:12px;display:flex;flex-direction:column;gap:8px;flex:1"><div style="background:${t.surface};border:1px solid ${t.border};border-radius:10px;padding:10px"><small style="color:${t.text3}">Sales today</small><b style="display:block;font-size:18px">₹86,450</b><div style="display:flex;align-items:flex-end;gap:3px;height:40px;margin-top:6px">${[30, 50, 40, 70, 100, 60, 45, 80].map((h, i) => `<i style="flex:1;height:${h}%;border-radius:2px;background:${i === 4 ? t.btn : t.tint}"></i>`).join('')}</div></div>${[
    ['Gas cylinders', 'Cash, 6:40 PM', '₹2,300'],
    ['Vegetables', 'UPI, 9:10 AM', '₹420'],
  ]
    .map(
      ([a, b, c]) =>
        `<div style="display:flex;font-size:11px;padding:6px 0;border-bottom:1px solid ${t.border}"><span style="flex:1"><b>${a}</b><br><span style="color:${t.text3}">${b}</span></span><b>${c}</b></div>`,
    )
    .join(
      '',
    )}<span style="color:${t.primaryText};font-weight:600;font-size:12px">+ Add expense</span></div><div style="display:flex;justify-content:space-around;padding:8px;border-top:1px solid ${t.border};background:${t.surface};font-size:10px">${['Today', 'Add', 'Cash', 'Reports'].map((n, i) => `<span style="color:${i ? t.text3 : t.primaryText};font-weight:600">${n}</span>`).join('')}</div></div>`;
  return `${card(
    'Theme colour',
    `<div class="presets" role="radiogroup" aria-label="Theme colour">${PRESETS.map(([n, c, d]) => `<button class="preset ${S.color === c ? 'on' : ''}" role="radio" aria-checked="${S.color === c}" data-a="color" data-v="${c}"><span class="sw" style="background:${swBg(c)}"></span><span><b style="display:block">${n}</b><small class="muted">${n === 'Orange' ? 'Warm, uses dark text' : d}</small></span></button>`).join('')}</div>
  <div class="row wrap" style="align-items:flex-end;border-top:1px solid var(--border);padding-top:14px"><label class="lab">Custom colour<input type="color" data-in="colorpick" value="${hexOf(S.color)}" style="width:64px;height:42px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface);padding:3px"></label><label class="lab">Or type a colour code<input class="field" style="width:150px" data-in="hex" data-key="hex" value="${esc(S.g.hexDraft ?? hexOf(S.color))}"></label>${!isP ? chip('Using your own colour', 'info') : ''}<div class="grow"></div>${btn('Reset to clean', { a: 'color', v: 'CLEAN' })}</div>
  ${!lt.whiteOk ? `<div class="warnbox" role="status"><b style="flex:1;min-width:200px">This colour is hard to read with white text, so buttons use dark text instead.</b><button class="btn sm" data-a="color" data-v="${deeper}"><span class="sw" style="background:${deeper};width:18px;height:18px"></span>Use ${deeper} instead</button></div>` : ''}`,
    '',
    {
      sub: 'Pick one colour. Every button, highlight, chart and selected item uses shades made from it, in light and dark.',
    },
  )}
  ${card('Shades made from this colour', `<div class="g2e"><div class="col" style="gap:8px"><small class="t2" style="font-weight:600">In light mode</small><div class="scale">${scale(lt)}</div></div><div class="col" style="gap:8px"><small class="t2" style="font-weight:600">In dark mode</small><div class="scale">${scale(dk)}</div></div></div><div class="row wrap">${chip(`Button text ${cr(lt.btn, lt.onBtn).toFixed(1)} to 1`, cr(lt.btn, lt.onBtn) >= 4.5 ? 'ok' : 'bad')}${chip(`Link text ${cr(lt.primaryText, lt.surface).toFixed(1)} to 1`, cr(lt.primaryText, lt.surface) >= 4.5 ? 'ok' : 'bad')}<small class="muted">4.5 to 1 or more is easy to read.</small></div>`, '', { sub: 'Worked out for you. Meaning colours stay the same: veg and non-veg marks, late orders, low stock, paid and errors.' })}
  ${card('Preview', `<div class="row wrap" style="gap:16px;align-items:flex-start">${mini}${mph}</div>`, gseg('pv', isDark() ? 'Dark' : 'Light', ['Light', 'Dark']), { sub: 'How the counter and the phone look with this colour.' })}
  ${card(
    'Light or dark',
    `${seg('mode', S.mode, [
      ['light', 'Light'],
      ['dark', 'Dark'],
      ['system', 'Match the device'],
    ])}<small class="muted">${S.mode === 'system' ? "Follows each device's own light or dark setting." : 'All devices use this unless changed on the device.'}</small>`,
    '',
    { sub: 'Each device can change this for itself too.' },
  )}`;
}
setScr('set-backups', 'Backups and remote access', 'cloud', () => {
  const rs = G('restoreAsk', '');
  return (
    card(
      'Backups',
      `<div class="kpis" style="grid-template-columns:repeat(3,minmax(0,1fr))">${kpi('Local backup', 'Last night, 11:30 PM', 'Every day at closing, kept 30 days')}${kpi('Cloud copy', '2 minutes ago', 'Every 5 minutes, to [Cloud storage]', 'up')}${kpi('Space left', '212 GB', 'On the backup drive')}</div><div class="g2e">${pick('Save local backups to', ['D: drive, Restaurant backups'], 'D: drive, Restaurant backups')}${field('Daily backup time', '11:30 PM')}</div>${trow('Also copy to a USB drive when plugged in', 'Take it home once a week', 'usb', true)}${trow('Lock backups with a password', 'You need it to restore. Keep it somewhere safe.', 'lockb', false)}${trow('Tell the owner if a backup fails', 'A message on the owner app', 'tellb', true)}<div class="row">${btn('Back up now', { pri: 1, icon: 'cloud', toast: 'Backed up just now' })}${btn('Restore from a file', { icon: 'upload' })}</div>
  <b style="margin-top:8px">Recent backups</b>${tbl(
    ['Backup', 'Where', '#Size', 'Check', ''],
    [
      ['Today, 9:33 PM', 'Cloud copy', '46 MB'],
      ['Yesterday, 11:30 PM', 'D: drive', '45 MB'],
      ['17 Dec, 11:30 PM', 'D: drive', '45 MB'],
      ['16 Dec, 11:30 PM', 'D: drive', '44 MB'],
    ].map((r) => [
      `<b>${r[0]}</b>`,
      r[1],
      r[2],
      chip('Opens fine', 'ok'),
      btn('Restore', { sm: 1, a: 'gset', v: 'restoreAsk|' + r[0] }),
    ]),
  )}
  ${rs ? `<div class="card pad col" style="border-color:var(--warn);background:var(--warn-soft)"><b>Restore the backup from ${rs}?</b><span>Bills, stock and staff records after that time will be replaced. The app saves a backup of right now first, so you can undo this. All devices pause for about a minute.</span><div class="row">${btn('Cancel', { a: 'gset', v: 'restoreAsk|' })}${btn('Restore', { danger: 1, a: 'gset', v: 'restoreAsk|' })}</div></div>` : ''}`,
      '',
      {
        sub: "Your data is copied two ways, so one failed disk can't lose it.",
      },
    ) +
    card(
      'Remote access',
      `<div class="steps">${[
        ['Sign in to Cloudflare', 'Signed in as [Cloudflare account]'],
        ['Pick your domain', '[your-domain]'],
        ['Name the address', 'https://[your-address]'],
        [
          'Connect this computer',
          'Tunnel running as a background service, starts with the computer',
        ],
      ]
        .map(
          ([a, b], i) =>
            `<div class="step"><span class="stepn" style="background:var(--ok);color:#fff">✓</span><div style="flex:1"><b>${a}</b><div class="muted" style="font-size:13px">${b}</div></div>${chip('Done', 'ok')}</div>`,
        )
        .join(
          '',
        )}</div>${chip('Connected · Outside address https://[your-address], up since 6:02 AM', 'ok')}<div class="kpis" style="grid-template-columns:repeat(3,minmax(0,1fr))">${kpi('Last check', '30 seconds ago', 'Checked every minute')}${kpi('Phones using it', '1', 'Owner phone')}${kpi('Data this month', '1.2 GB', 'Free on Cloudflare')}</div><div class="row wrap">${btn('Test from outside')}${btn('Restart tunnel')}${btn('Set up again')}</div>`,
      '',
      {
        sub: 'Lets the owner app work away from the restaurant, through Cloudflare Tunnel. No router changes needed.',
      },
    )
  );
});
setScr(
  'set-updates',
  'Updates',
  'download',
  () => {
    const when = G('uw', 'Tonight after closing'),
      goBack = G('goback', false);
    return (
      card(
        'This computer',
        `${kv('Version in use', '<b>1.4.2</b> <small class="muted">Installed 2 December, 11:48 PM</small>', { line: false })}<div class="card pad col" style="background:var(--p-soft);border-color:var(--p-border)"><div class="row"><b style="flex:1">Version 1.5.0 is ready</b>${chip('38 MB', 'grey')}</div><ul style="margin:0;padding-left:18px" class="t2"><li>Swiggy and Zomato orders show the rider's arrival time</li><li>Faster search in billing for large menus</li><li>Fix: KOT reprint skipped the table number</li></ul></div><div class="col" style="gap:6px"><span class="lab">When to install</span>${gseg('uw', 'Tonight after closing', ['Tonight after closing', 'Now', 'Remind me tomorrow'])}<small class="muted">${when === 'Now' ? 'Billing stops for about 3 minutes.' : when === 'Remind me tomorrow' ? 'You will see this again tomorrow at opening.' : 'Installs at 11:45 PM, after the day close. Takes about 3 minutes.'}</small></div>${btn(when === 'Now' ? 'Install now' : when === 'Remind me tomorrow' ? 'Remind me tomorrow' : 'Install tonight at 11:45 PM', { pri: 1, style: 'align-self:flex-start' })}${trow('Install updates in closing hours on their own', 'Only between 11:30 PM and 6 AM, never during service', 'auto', true)}${trow('Back up before every update', 'Recommended, so you can restore if an update goes wrong', 'bkup', true)}`,
      ) +
      card(
        'Go back to an earlier version',
        tbl(
          ['Version', 'Installed', '', ''],
          [
            ['1.4.2', '2 December', chip('In use', 'ok'), ''],
            [
              '1.4.1',
              '18 November',
              chip('Kept', 'grey'),
              btn('Go back to this', { sm: 1, a: 'gsw', v: 'goback', d: 0 }),
            ],
            ['1.4.0', '30 October', chip('Removed', 'grey'), ''],
          ],
        ) +
          (goBack
            ? `<div class="card pad col" style="border-color:var(--warn);background:var(--warn-soft)"><b>Go back to 1.4.1?</b><span>Your bills and records stay. Billing stops for about 2 minutes while it restarts, so do this when the counter is quiet.</span><div class="row">${btn('Cancel', { a: 'gsw', v: 'goback' })}${btn('Go back now', { danger: 1, a: 'gsw', v: 'goback' })}</div></div>`
            : '') +
          '<small class="muted">The app keeps the last version so you can go back. Phones and tablets update themselves when they next connect.</small>',
        '',
        {
          sub: 'If an update causes trouble, go back to the version before it.',
        },
      ) +
      card(
        'Branches',
        `<p class="t2" style="margin:0">When this comes, you will be able to add a second outlet, share the menu between them, and see sales and stock for each branch or all together. Bill and KOT numbers will run separately for each branch.</p>${btn('+ Add a branch', { dis: 1, style: 'align-self:flex-start;opacity:.5' })}`,
        chip('Coming later', 'grey'),
        { sub: 'Coming in a later update.' },
      )
    );
  },
  '',
);
/* settings phone */
const setNav = (cur) =>
  phNav(
    [
      ['list', 'Settings', 'set', 'set-ph-list'],
      ['print', 'Printers', 'print', 'set-ph-printers'],
      ['backup', 'Backups', 'cloud', 'set-ph-backups'],
      ['rules', 'Rules', 'staff', 'set-ph-rules'],
    ],
    cur,
  );
scr({
  id: 'set-ph-list',
  mod: 'set',
  kind: 'phone',
  name: 'Settings',
  desc: 'Every setting, grouped, with its status',
  icon: 'set',
  render() {
    const groups = [
      [
        'Business',
        [
          ['Business and tax', '[Restaurant name], GST 5%'],
          ['Bill layout', '80 mm, English, UPI QR on'],
          ['Numbering and features', 'Next bill MN/26-27/18342'],
        ],
      ],
      [
        'Hardware',
        [
          ['Printers', '1 offline', 'bad', 'set-ph-printers'],
          ['Devices', '1 waiting for approval', 'warn'],
        ],
      ],
      [
        'Rules and look',
        [
          [
            'Staff and kitchen',
            'Late after 10 min, kitchen 15 min',
            '',
            'set-ph-rules',
          ],
          ['Look and language', 'Match the device, English'],
        ],
      ],
      [
        'System',
        [
          [
            'Backups and remote access',
            'Cloud copy 2 minutes ago',
            'ok',
            'set-ph-backups',
          ],
          ['Updates', '1.5.0 installs tonight at 11:45 PM'],
        ],
      ],
      ['Later', [['Branches', 'Coming later', 'grey']]],
    ];
    return phone(
      phHead('Settings', 'Owner, [Branch name]'),
      `<div class="col" style="gap:14px">${groups.map(([g, l]) => `<div class="col" style="gap:0"><small class="navgrp" style="padding:0 4px 6px">${g}</small><div class="card" style="padding:0 14px">${l.map(([a, b, t, go]) => `<button class="needrow" style="border-bottom:1px solid var(--border)" data-a="${go ? 'phgo' : 'toast'}" data-v="${go || 'Opens on the main computer'}"><span style="flex:1;text-align:left"><b>${a}</b><small class="muted" style="display:block">${b}</small></span>${t ? chip(t === 'bad' ? 'Check' : t === 'warn' ? '1 new' : t === 'ok' ? 'OK' : 'Later', t) : ''}${ic('next')}</button>`).join('')}</div></div>`).join('')}</div>`,
      setNav('list'),
    );
  },
});
scr({
  id: 'set-ph-printers',
  mod: 'set',
  kind: 'phone',
  name: 'Printers, phone',
  desc: 'Status updates every few seconds',
  icon: 'print',
  render() {
    return phone(
      phHead('Printers', 'Status updates every few seconds', '', {
        back: 1,
        backA: 'phgo',
        backV: 'set-ph-list',
      }),
      `<div class="col" style="gap:12px"><div class="warnbox" style="background:var(--danger-soft);color:var(--danger)">Juice counter printer is offline. Its tickets go to the kitchen printer for now.</div>${PRN.map((p) => `<div class="card pad col" style="padding:14px;gap:6px"><div class="row"><b style="flex:1">${p[0]}</b>${chip(p[6], p[6] === 'Ready' ? 'ok' : p[6] === 'Offline' ? 'bad' : 'warn')}</div><small class="muted">${p[2]}, ${p[4].toLowerCase()}</small>${btn(S.g['pt' + p[0]] ? 'Sent' : 'Test print', { sm: 1, a: 'gsw', v: 'pt' + p[0], style: 'align-self:flex-start' })}</div>`).join('')}<small class="muted">Add a printer or change where tickets print from a computer.</small></div>`,
      setNav('print'),
    );
  },
});
scr({
  id: 'set-ph-backups',
  mod: 'set',
  kind: 'phone',
  name: 'Backups and remote, phone',
  desc: 'Your data is copied two ways',
  icon: 'cloud',
  render() {
    return phone(
      phHead('Backups and remote', 'Your data is copied two ways', '', {
        back: 1,
        backA: 'phgo',
        backV: 'set-ph-list',
      }),
      `<div class="col" style="gap:12px">${[
        ['Cloud copy', 'Every 5 minutes', '2 min ago', 'ok'],
        ['Local backup', '11:30 PM, D: drive', 'Last night', 'ok'],
        ['USB copy', 'When a USB drive is plugged in', '6 days ago', 'warn'],
      ]
        .map(
          ([a, b, c, t]) =>
            `<div class="card row" style="padding:12px"><div style="flex:1"><b>${a}</b><small class="muted" style="display:block">${b}</small></div>${chip(c, t)}</div>`,
        )
        .join(
          '',
        )}${btn('Back up now', { pri: 1, toast: 'Backed up just now' })}<div class="card pad col" style="padding:14px;gap:6px">${chip('Remote access connected', 'ok')}<small class="t2">Through Cloudflare Tunnel since 6:02 AM. You are using it now.</small><span class="mono" style="font-size:12px">https://[your-address]</span></div><small class="muted">Restoring a backup can only be done on the main computer.</small></div>`,
      setNav('backup'),
    );
  },
});
scr({
  id: 'set-ph-rules',
  mod: 'set',
  kind: 'phone',
  name: 'Staff and kitchen, phone',
  desc: 'Saved as you change them',
  icon: 'staff',
  render() {
    return phone(
      phHead('Staff and kitchen', 'Saved as you change them', '', {
        back: 1,
        backA: 'phgo',
        backV: 'set-ph-list',
      }),
      `<div class="col" style="gap:12px">${rulesBody(1)}</div>`,
      setNav('rules'),
    );
  },
});
scr({
  id: 'set-phone',
  mod: 'set',
  kind: 'desk',
  name: 'Phone screens',
  icon: 'phone',
  hidden: true,
  noTabs: true,
  render() {
    return setFrame(phoneView('set').replace('<div class="content">', '<div>'));
  },
});
Object.assign(ACT, {
  gstep: (v) => {
    const [k, d, def] = v.split('|');
    S.g[k] = Math.max(1, G(k, +def) + +d);
  },
});
Object.assign(INP, {
  hex: (el) => {
    S.g.hexDraft = el.value;
    let v = el.value.trim();
    if (v[0] !== '#') v = '#' + v;
    if (/^#[0-9a-fA-F]{6}$/.test(v)) {
      S.color = v.toUpperCase();
      save();
    }
  },
  colorpick: (el) => {
    S.color = el.value.toUpperCase();
    S.g.hexDraft = undefined;
    save();
  },
});

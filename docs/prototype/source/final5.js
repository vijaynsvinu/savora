/* ---------- round 6: settings on desktop ---------- */
Object.assign(P, { grip: 'M9 6h0M9 12h0M9 18h0M15 6h0M15 12h0M15 18h0' });
const _designer = designer;
designer = function (kind) {
  if (NARROW()) return _designer(kind);
  const z = F.dz[kind],
    D = BD[kind],
    sel = z.blocks.find((b) => b[0] === z.sel),
    si = z.blocks.findIndex((b) => b[0] === z.sel);
  const list = `<div class="dzp dzl"><div class="dzh"><b>Sections</b><small class="muted">${z.blocks.filter((b) => b[2]).length} of ${z.blocks.length} on</small></div>
    <div class="dzscroll">${z.blocks.map(([k, l, o], i) => `<div class="dzrow ${z.sel === k ? 'on' : ''} ${o ? '' : 'off'}"><button class="dzname" data-a="dzpick" data-v="${kind}|${k}"><span class="bnum">${i + 1}</span><span>${l}</span></button>${sw(!!o, 'dzon', `${kind}|${k}`, (o ? 'Hide ' : 'Show ') + l)}</div>`).join('')}</div>
    <small class="muted dzhint">Tap a section here or on the preview to change it.</small></div>`;
  const prop = `<div class="dzp dzr"><div class="dzscroll">
    ${
      sel
        ? `<div class="dzsec"><div class="row"><b style="flex:1;font-size:15px">${sel[1]}</b>${sw(!!sel[2], 'dzon', `${kind}|${sel[0]}`, sel[1])}</div>
      <div class="row" style="gap:6px"><button class="btn sm" style="flex:1" data-a="dzmv" data-v="${kind}|${sel[0]}|-1" ${si ? '' : 'disabled'}>${ic('up')}Move up</button><button class="btn sm" style="flex:1" data-a="dzmv" data-v="${kind}|${sel[0]}|1" ${si < z.blocks.length - 1 ? '' : 'disabled'}>${ic('down')}Move down</button></div>
      ${sel[2] ? blockOpts(kind, sel[0]) : '<small class="muted">This section is hidden. Turn it on to print it.</small>'}</div>`
        : `<div class="dzsec"><b>No section picked</b><small class="muted">Tap a section on the left or on the preview to change it.</small></div>`
    }
    <div class="dzsec"><b>Ready layouts</b><div class="presetcol">${Object.keys(
      D.presets,
    )
      .map(
        (p) =>
          `<button class="preset2 ${z.preset === p ? 'on' : ''}" data-a="dzp" data-v="${kind}|${p}"><span class="pickmark r ${z.preset === p ? 'on' : ''}"></span><span><b>${p}</b><small class="muted">${BD[kind].presets[p].on.length} sections · ${BD[kind].presets[p].paper}</small></span></button>`,
      )
      .join(
        '',
      )}</div>${z.preset ? '' : '<small class="muted">Changed by you. Pick a ready layout to start again.</small>'}</div>
    <div class="dzsec"><b>Paper</b>${seg(
      'dzpaper',
      `${kind}|${z.paper}`,
      D.papers.map((x) => [`${kind}|${x}`, x]),
    )}<b style="margin-top:6px">Text size</b>${seg(
      'dzsize',
      `${kind}|${z.size}`,
      ['Small', 'Normal', 'Large'].map((x) => [`${kind}|${x}`, x]),
    )}</div>
    </div></div>`;
  const prev = `<div class="dzp dzc2"><div class="dzh"><b>Preview</b><small class="muted">${z.paper} · ${z.size} text · tap a part to change it</small></div><div class="dzscroll dzpaper">${kind === 'bill' ? billPreview(z) : slipPreview(z)}</div></div>`;
  return `<div class="content dzwrap"><div class="dz3">${list}${prev}${prop}</div></div>`;
};

/* service style, desktop */
const _svcRender = byId('f-service').render;
byId('f-service').render = function () {
  if (NARROW()) return _svcRender.call(this);
  const opts = [
    [
      'table',
      'Table service',
      'Captains take orders at the table. Guests pay after eating.',
      'grid',
    ],
    [
      'counter',
      'Counter and token',
      'Guests order and pay at the counter and get a token number.',
      'token',
    ],
    [
      'both',
      'Both',
      'Tables inside, plus a counter for quick orders and parcels.',
      'layout',
    ],
  ];
  const feats = [
    ['Floor plan and table bills', 1, 0, 1],
    ['Captain phones', 1, 0, 1],
    ['Token number on bills', 0, 1, 1],
    ['Token screen for customers', 0, 1, 1],
    ['Pay before the kitchen starts', 0, 1, 'Tokens only'],
    [
      'New bill offers',
      'Table, parcel, delivery',
      'Token, parcel, delivery',
      'All four',
    ],
  ];
  const col = { table: 1, counter: 2, both: 3 }[F.svc];
  const cell = (v) =>
    v === 1
      ? `<span class="yes">${ic('check', 2.4)}</span>`
      : v === 0
        ? '<span class="no">—</span>'
        : `<small>${v}</small>`;
  const rowS = (l, k, sub) =>
    `<div class="setrow"><span><b>${l}</b>${sub ? `<small class="muted">${sub}</small>` : ''}</span>${sw(F.set[k], 'fsetsw', k, l)}</div>`;
  return `<div class="content"><div class="setwrap"><div class="col" style="gap:16px">
  ${card('How orders come in', `<div class="svc3">${opts.map(([k, t, d, i]) => `<button class="svco2 ${F.svc === k ? 'on' : ''}" role="radio" aria-checked="${F.svc === k}" data-a="fsvc" data-v="${k}"><span class="row" style="gap:10px"><span class="dli">${ic(i)}</span><b style="flex:1">${t}</b><span class="pickmark r ${F.svc === k ? 'on' : ''}"></span></span><small class="t2">${d}</small>${k === 'both' ? '<span class="chip info" style="align-self:flex-start">Most common</span>' : ''}</button>`).join('')}</div>`, '', { sub: 'Menus and screens change to match, on every device, as soon as you pick.' })}
  ${card('What each style turns on', `<div class="cmp"><div class="cmpr cmph"><span></span>${opts.map(([k, t], i) => `<b class="${col === i + 1 ? 'on' : ''}">${t}</b>`).join('')}</div>${feats.map(([l, ...v]) => `<div class="cmpr"><span>${l}</span>${v.map((x, i) => `<span class="${col === i + 1 ? 'on' : ''}">${cell(x)}</span>`).join('')}</div>`).join('')}</div>`, '', { sub: 'The shaded column is what you use now.' })}
  ${F.svc !== 'table' ? card('Tokens', `<div class="setrow"><span><b>First token number each day</b><small class="muted">Most places start at 1</small></span><input class="field" style="width:90px;text-align:center" data-in="toks" data-key="toks" value="${esc(F.set.tokStart)}" inputmode="numeric"></div>${rowS('Start tokens again every day', 'tokReset')}${rowS('Show the token screen to customers', 'tokScreen', 'On a TV or tablet near the counter')}${rowS('Take payment before the kitchen starts', 'payFirst')}`, '', { sub: 'For counter orders, parcels and delivery.' }) : ''}
  ${F.svc !== 'counter' ? card('Tables', `${rowS('Ask how many guests when seating', 'guests', 'Shows seats used on the floor plan')}<div class="setrow"><span><b>Tables and seats</b><small class="muted">${F.tables.length} tables, ${F.tables.reduce((a, t) => a + t.cap, 0)} seats in the main hall</small></span><button class="btn sm" data-a="go" data-v="f-layout">${ic('edit')}Open floor plan</button></div>`, '', { sub: 'For dine-in with captains.' }) : ''}
  </div></div></div>`;
};
ACT.dzpick = (v) => {
  const z = dzOf(v);
  z.sel = v.split('|')[1];
};

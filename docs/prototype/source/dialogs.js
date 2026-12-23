/* ---------- dialogs ---------- */
function dialog() {
  if (!S.dlg) return '';
  const wrap = (inner, w = 520) =>
    `<div class="scrim" data-a="scrim"><div class="dialog" role="dialog" aria-modal="true" style="width:min(${w}px,100%)">${inner}</div></div>`;
  const d = S.dlg;
  if (d.startsWith('opt:')) return wrap(optBody(d.slice(4)));
  if (d === 'pay') return wrap(payBody(), 560);
  if (d === 'held') return wrap(heldBody());
  if (d.startsWith('combo:')) return wrap(pickerBody(), 720);
  if (d === 'exp')
    return wrap(
      `<div class="dh"><h2>Add expense</h2><button class="iconbtn" data-a="dlgclose" aria-label="Close">${ic('close')}</button></div><div class="db">${expForm(1)}</div>`,
    );
  if (d.startsWith('export|')) {
    const [, fmt, what] = d.split('|');
    return wrap(
      `<div class="dh"><h2>Export ${what} as ${fmt}</h2><button class="iconbtn" data-a="dlgclose" aria-label="Close">${ic('close')}</button></div><div class="db">${['Summary', 'Chart', 'Full table'].map((x, i) => `<label class="row"><input type="checkbox" ${i !== 1 || fmt === 'PDF' ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--btn)">${x}</label>`).join('')}<small class="muted">The file follows the tab you have open.</small></div><div class="df">${btn('Cancel', { a: 'dlgclose' })}${btn('Download ' + fmt, { pri: 1, a: 'savedlg', v: fmt + ' file ready' })}</div>`,
    );
  }
  if (d === 'buyhist')
    return wrap(
      `<div class="dh"><h2>Purchase history</h2><button class="iconbtn" data-a="dlgclose" aria-label="Close">${ic('close')}</button></div><div class="db">${tbl(
        ['Date', 'From', '#Amount', 'Stock'],
        [
          ['19 Dec', 'Koyambedu market', 6840, 'Counted in'],
          ['18 Dec', 'Sri Murugan Traders', 38500, 'Counted in'],
          ['18 Dec', 'Aavin dealer', 2240, 'Counted in'],
          ['17 Dec', 'Fresh Farm Poultry', 4800, 'Waiting to count'],
        ].map((r) => [
          r[0],
          `<b>${r[1]}</b>`,
          money(r[2]),
          chip(r[3], r[3] === 'Counted in' ? 'ok' : 'warn'),
        ]),
      )}</div>`,
      640,
    );
  return '';
}

/* ---------- round 8: tidy billing, hidden scrollbars with edge fades, typed quantity ---------- */
Object.assign(P, {
  ccard: 'M3 6h18v12H3zM3 10h18M7 15h3',
  chevd: 'M6 9l6 6 6-6',
});
/* keep scroll positions when the screen redraws */
const KEEP =
  '.fmainc, .flines, .oscroll, .cats, .ptabs, .fside, .dzl, .dzc2, .dzr, .fsheet';
function render() {
  const a = document.activeElement,
    key = a && a.dataset && a.dataset.key,
    pos = a && a.selectionStart;
  const kept = [...root.querySelectorAll(KEEP)].map((e) => [
    e.className.split(' ')[0],
    e.scrollTop,
    e.scrollLeft,
  ]);
  applyTheme();
  const s = byId(S.scr);
  root.innerHTML = (s && s.full ? fullWrap(s.render()) : shell()) + overlays();
  if (S.scr === render.last) {
    const now = [...root.querySelectorAll(KEEP)];
    kept.forEach(([c, t, l], i) => {
      const e = now[i];
      if (e && e.className.split(' ')[0] === c) {
        e.scrollTop = t;
        e.scrollLeft = l;
      }
    });
  }
  render.last = S.scr;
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

/* scrollbars are hidden everywhere; a soft fade shows there is more to scroll */
const FADE =
  '.oscroll, .cats, .ptabs, .tabs, .seg, .flines, .fmainc, .tblwrap, .dzl, .dzc2, .dzr, .fside, .cmdlist, .fdrop, .dialog .body, .phchips, .presetrow';
function fadeOne(e) {
  const x = e.scrollWidth - e.clientWidth > 2,
    y = e.scrollHeight - e.clientHeight > 2;
  e.classList.toggle('fx', x && !y);
  e.classList.toggle('fy', y);
  if (x && !y) {
    e.classList.toggle('fs', e.scrollLeft > 2);
    e.classList.toggle('fe', e.scrollLeft < e.scrollWidth - e.clientWidth - 2);
  } else if (y) {
    e.classList.toggle('fs', e.scrollTop > 2);
    e.classList.toggle('fe', e.scrollTop < e.scrollHeight - e.clientHeight - 2);
  } else e.classList.remove('fs', 'fe');
}
const fadeAll = () => root.querySelectorAll(FADE).forEach(fadeOne);
document.addEventListener(
  'scroll',
  (e) => {
    const t = e.target;
    if (t && t.matches && t.matches(FADE)) fadeOne(t);
  },
  true,
);
window.addEventListener('resize', () => fadeAll());
/* a mouse wheel scrolls side-scrolling strips sideways */
document.addEventListener(
  'wheel',
  (e) => {
    const t =
      e.target.closest &&
      e.target.closest('.oscroll, .cats, .ptabs, .tabs, .phchips, .presetrow');
    if (!t || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (t.scrollWidth - t.clientWidth < 3) return;
    t.scrollLeft += e.deltaY;
    e.preventDefault();
  },
  { passive: false },
);

/* bill lines: − box + , and the box takes a typed number */
F.qd = F.qd || {};
const qstep = (c) =>
  `<div class="qty qin"><button data-a="fqty" data-v="${c.id}|-1" aria-label="One less ${esc(c.name)}">−</button><input data-in="fqset" data-v="${c.id}" data-key="fq-${c.id}" value="${esc(F.qd[c.id] != null ? F.qd[c.id] : c.qty)}" inputmode="numeric" enterkeyhint="done" maxlength="3" autocomplete="off" aria-label="How many ${esc(c.name)}"><button data-a="fqty" data-v="${c.id}|1" aria-label="One more ${esc(c.name)}">+</button></div>`;
Object.assign(INP, {
  fotypesel: (el) => {
    ACT.fotype(el.value);
  },
  fqset: (el) => {
    const id = el.dataset.v,
      raw = el.value.replace(/\D/g, '').slice(0, 3),
      b = curBill(),
      l = b && b.cart.find((x) => x.id === id);
    F.qd[id] = raw;
    if (l && +raw >= 1) l.qty = +raw;
  },
});
let qJust = null;
document.addEventListener('focusin', (e) => {
  const t = e.target;
  if (
    t.matches &&
    t.matches('[data-in="fqset"]') &&
    F.qd[t.dataset.v] == null
  ) {
    qJust = t;
    try {
      t.select();
    } catch (x) {}
  }
});
document.addEventListener('mouseup', (e) => {
  if (qJust && e.target === qJust) {
    e.preventDefault();
    try {
      qJust.select();
    } catch (x) {}
  }
  qJust = null;
});
document.addEventListener('touchend', (e) => {
  if (qJust && e.target === qJust)
    setTimeout(() => {
      try {
        qJust && qJust.select();
      } catch (x) {}
      qJust = null;
    }, 0);
});
document.addEventListener('focusout', (e) => {
  const t = e.target;
  if (!t.matches || !t.matches('[data-in="fqset"]')) return;
  const id = t.dataset.v;
  if (F.qd[id] == null) return;
  delete F.qd[id];
  setTimeout(render, 0);
});
document.addEventListener(
  'keydown',
  (e) => {
    const t = e.target;
    if (
      t.matches &&
      t.matches('[data-in="fqset"]') &&
      (e.key === 'Enter' || e.key === 'Escape')
    ) {
      e.preventDefault();
      e.stopPropagation();
      t.blur();
    }
  },
  true,
);

/* the bill panel, tidied on computers: same parts, calmer layout. Phones keep their bill, with the typed quantity added */
const _billCard0 = billCard;
const qPhone = (h) =>
  h.replace(
    /<div class="qty"><button data-a="fqty" data-v="([^"]+)\|-1"([^>]*)>−<\/button><span>(\d+)<\/span><button data-a="fqty" data-v="[^"]+\|1"([^>]*)>\+<\/button><\/div>/g,
    (m, id, a1, n, a2) =>
      `<div class="qty qin"><button data-a="fqty" data-v="${id}|-1"${a1}>−</button><input data-in="fqset" data-v="${id}" data-key="fq-${id}" value="${F.qd[id] != null ? F.qd[id] : n}" inputmode="numeric" enterkeyhint="done" maxlength="3" autocomplete="off" aria-label="How many"><button data-a="fqty" data-v="${id}|1"${a2}>+</button></div>`,
  );
billCard = function () {
  if (NARROW()) return qPhone(_billCard0());
  const b = curBill();
  if (!b)
    return `<aside class="fcard fbill"><div class="empty"><b>No bill open</b><div style="margin:6px 0 14px">Start a new bill, or open one from the list.</div>${blk('New bill', 'fnew', '', 'plus')}</div></aside>`;
  const T = ftot(b),
    unsent = b.cart.some((c) => c.qty > (c.sent || 0)),
    nUnsent = b.cart.reduce(
      (a, c) => a + Math.max(0, c.qty - (c.sent || 0)),
      0,
    );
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
  <div class="fbh"><div style="flex:1;min-width:0"><b class="fbt">${b.label}</b><small class="muted fbs">Bill ${b.no} · ${b.sub}</small></div>${b.held ? chip('Held', 'warn') : ''}${NARROW() ? `<button class="iconbtn" data-a="fsheet" aria-label="Close bill">${ic('close')}</button>` : `<label class="tsel" title="Order type"><select data-in="fotypesel" aria-label="Order type">${types.map(([k, l]) => `<option value="${k}" ${b.otype === k ? 'selected' : ''}>${l}</option>`).join('')}</select>${ic('chevd', 2)}</label>`}</div>
  ${NARROW() ? `<div class="fbtype">${seg('fotype', b.otype, types)}</div>` : ''}
  ${b.cust ? `<div class="fcust on">${av(b.cust.n, { size: 30 })}<span style="flex:1;min-width:0"><b>${b.cust.n} · ${b.cust.visits}th visit</b><small class="muted">${b.cust.pts} points · usually Masala Dosa</small></span><button class="linkbtn" data-a="fcust" data-v="x">Remove</button></div>` : `<button class="fcust" data-a="fcust">${ic('user')}<span>Add customer phone for points and a WhatsApp bill</span></button>`}
  <div class="flines">${b.cart.length ? b.cart.map((c) => `<div class="fline ${c.qty > (c.sent || 0) ? 'new' : ''}">${vm(c.veg)}<div class="nm"><b>${c.name}</b><small class="muted"><span class="code">${c.id}</span> ${money(c.unit)}${c.meta ? ' · ' + esc(c.meta) : ''}</small></div>${qstep(c)}<b class="amt">${money(c.unit * c.qty)}</b></div>`).join('') : '<div class="empty">Tap a quick key, press its number, or search a dish by name or code.</div>'}</div>
  <div class="fmeta">${[
    ['edit', 'Note', 'fnote'],
    ['cash', b.disc ? money(b.disc) + ' off' : 'Discount', 'fdisc'],
    ['copy', 'Split', 'fsplit'],
    ['clock', b.held ? 'Unhold' : 'Hold', 'fhold'],
  ]
    .map(
      ([i, l, a]) =>
        `<button class="meta ${a === 'fdisc' && b.disc ? 'on' : ''}" data-a="${a}">${ic(i)}${l}</button>`,
    )
    .join('')}</div>
  <div class="ftot"><div class="r small"><span>Subtotal ${money(T.sub)}${T.disc ? ` · discount − ${money(T.disc)}` : ''}</span><span>GST 5% ${money2(T.gst)}${T.fee ? ` · delivery ${money(T.fee)}` : ''}</span></div>
  <div class="r g"><span>Total <small class="tn">${T.n} item${T.n === 1 ? '' : 's'}</small></span><span>${money(T.total)}</span></div>
  <div class="fpay"><button class="btn pri lg" data-a="fpaywith" data-v="upi" ${T.n ? '' : 'disabled'}>UPI ${money(T.total)}<kbd class="kbd kinv">F2</kbd></button><button class="btn lg" data-a="fpaywith" data-v="cash" ${T.n ? '' : 'disabled'}>Cash<kbd class="kbd">F3</kbd></button></div>
  <div class="fsec"><button class="btn sm" data-a="fpaywith" data-v="card" ${T.n ? '' : 'disabled'}>${ic('ccard')}Card</button><button class="btn sm ${unsent ? 'soft' : ''}" data-a="fkot" ${T.n ? '' : 'disabled'}>${ic('send')}Send to kitchen${unsent ? `<span class="kbadge" aria-label="${nUnsent} not sent yet">${nUnsent}</span>` : ''}</button><button class="btn sm" data-a="fprint" ${T.n ? '' : 'disabled'}>${ic('print')}Bill</button></div></div></aside>`;
};

const _afterRender7 = afterRender;
afterRender = function () {
  _afterRender7();
  fadeAll();
  requestAnimationFrame(fadeAll);
};

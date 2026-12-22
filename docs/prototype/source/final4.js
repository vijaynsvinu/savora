/* ---------- round 4: search lives on each list, not in the header ---------- */
const LCFG = {
  'f-tables': {
    list: '.floorwrap, .tlist',
    items: '.tli',
    ph: 'Find table, guest or captain',
    live: true,
  },
  'f-kitchen': {
    list: '.kgrid',
    items: '.tk',
    ph: 'Find table, token or dish',
  },
  'staff-team': {
    list: '.tblwrap',
    items: 'tbody tr',
    ph: 'Find staff by name or role',
  },
  'staff-attendance': { list: '.tblwrap', items: 'tbody tr', ph: 'Find staff' },
  'staff-payroll': {
    list: '.tblwrap',
    items: 'tbody tr',
    ph: 'Find staff',
    title: 'Pay this month',
  },
  'staff-roster': { list: '.tblwrap', items: 'tbody tr', ph: 'Find staff' },
  'inv-stock': { list: '.tblwrap', items: 'tbody tr', ph: 'Find material' },
  'inv-count': { list: '.tblwrap', items: 'tbody tr', ph: 'Find material' },
  'inv-reorder': {
    list: '.tblwrap',
    items: 'tbody tr',
    ph: 'Find material or supplier',
  },
  'menu-items': {
    list: '.tblwrap',
    items: 'tbody tr',
    ph: 'Find dish by name or code',
  },
  'menu-combos': { list: '.tblwrap', items: 'tbody tr', ph: 'Find combo' },
  'rep-exp': { list: '.tblwrap', items: 'tbody tr', ph: 'Find expense' },
  'rep-cash': { list: '.tblwrap', items: 'tbody tr', ph: 'Find entry' },
  'bill-today': {
    list: '.tblwrap',
    items: 'tbody tr',
    ph: 'Find bill, table or amount',
    title: "Today's bills",
  },
  'set-devices': {
    list: '.tblwrap',
    items: 'tbody tr',
    ph: 'Find device or person',
  },
};
for (const k in FIND) delete FIND[k];
S.ls = { scr: '', q: '', open: false, focus: false };
function lsParts() {
  const c = LCFG[S.scr];
  if (!c) return null;
  const L = root.querySelector(
    '.main .content ' +
      c.list
        .split(',')
        .map((s) => s.trim())
        .join(', .main .content '),
  );
  if (!L) return null;
  const card = L.closest('.card, .fcard'),
    head = card && card.firstElementChild,
    isRow = (e) =>
      e &&
      e !== L &&
      !e.contains(L) &&
      (e.classList.contains('row') || e.classList.contains('fch'));
  let bar = isRow(head) ? head : null;
  if (!bar) {
    const p = (card || L).previousElementSibling;
    if (isRow(p)) bar = p;
  }
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'row lbar';
    const n = L.querySelectorAll(c.items).length;
    bar.innerHTML = `<b>${c.title || 'List'}</b><small class="muted">${n} rows</small>`;
    (card || L).insertAdjacentElement(card ? 'afterbegin' : 'beforebegin', bar);
  }
  return { c, L, bar };
}
function lsFilter(x) {
  const q = (S.ls.q || '').trim().toLowerCase();
  let n = 0;
  if (x.c.items)
    x.L.querySelectorAll(x.c.items).forEach((e) => {
      const ok = !q || e.textContent.toLowerCase().includes(q);
      e.style.display = ok ? '' : 'none';
      if (ok) n++;
    });
  if (S.scr === 'f-tables') n = F.tables.filter(tMatch).length;
  const cnt = x.bar.querySelector('.lscount');
  if (cnt) cnt.textContent = q ? (n ? `${n} found` : 'No match') : '';
  let em = x.L.parentElement.querySelector(':scope > .lsempty');
  if (q && !n) {
    if (!em) {
      em = document.createElement('div');
      em.className = 'lsempty';
      x.L.insertAdjacentElement('afterend', em);
    }
    em.textContent = `Nothing matches “${S.ls.q.trim()}”. Try fewer letters.`;
  } else if (em) em.remove();
}
function lsMount() {
  if (S.ls.scr !== S.scr)
    S.ls = { scr: S.scr, q: '', open: false, focus: false };
  const x = lsParts();
  if (!x) return;
  x.bar.classList.add('lshost');
  const btn = document.createElement('button');
  btn.className = 'iconbtn lsbtn' + (S.ls.q ? ' hasq' : '');
  btn.type = 'button';
  btn.setAttribute('aria-label', x.c.ph);
  btn.innerHTML =
    ic('search') +
    (S.ls.q ? '<span class="dot" style="background:var(--btn)"></span>' : '');
  x.bar.appendChild(btn);
  if (S.ls.open) {
    const f = document.createElement('div');
    f.className = 'lsfield';
    f.innerHTML = `${ic('search')}<input class="lsin" value="${esc(S.ls.q)}" placeholder="${esc(x.c.ph)}" aria-label="${esc(x.c.ph)}" autocomplete="off" enterkeyhint="search"><span class="lscount"></span><button type="button" class="iconbtn lsclose" aria-label="Close search">${ic('close')}</button>`;
    x.bar.appendChild(f);
    x.bar.classList.add('lsopen');
    if (S.ls.focus) {
      const i = f.querySelector('input');
      i.focus();
      i.setSelectionRange(i.value.length, i.value.length);
    }
  }
  lsFilter(x);
}
const _afterRender3 = afterRender;
afterRender = function () {
  _afterRender3();
  lsMount();
};
document.addEventListener('click', (e) => {
  if (e.target.closest('.lsbtn')) {
    S.ls.open = true;
    S.ls.focus = true;
    render();
    return;
  }
  if (e.target.closest('.lsclose')) {
    S.ls = { scr: S.scr, q: '', open: false, focus: false };
    F.tq = '';
    render();
  }
});
document.addEventListener('input', (e) => {
  if (!e.target.classList || !e.target.classList.contains('lsin')) return;
  S.ls.q = e.target.value;
  S.ls.focus = true;
  if (LCFG[S.scr] && LCFG[S.scr].live) {
    F.tq = S.ls.q;
    render();
    return;
  }
  const x = lsParts();
  if (x) {
    const b = x.bar.querySelector('.lsbtn');
    lsFilter(x);
  }
});
document.addEventListener('focusout', (e) => {
  if (e.target.classList && e.target.classList.contains('lsin'))
    setTimeout(() => {
      if (
        !document.activeElement ||
        !document.activeElement.classList.contains('lsin')
      )
        S.ls.focus = false;
    }, 0);
});
document.addEventListener(
  'keydown',
  (e) => {
    if (!e.target.classList || !e.target.classList.contains('lsin')) return;
    if (e.key === 'Escape') {
      e.stopImmediatePropagation();
      S.ls = { scr: S.scr, q: '', open: false, focus: false };
      F.tq = '';
      render();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (S.scr === 'f-tables') {
        const t = F.tables.find(tMatch);
        if (t) {
          S.ls.focus = false;
          ACT.tsel(t.id);
          render();
        }
        return;
      }
      const x = lsParts();
      const f =
        x &&
        [...x.L.querySelectorAll(x.c.items)].find(
          (r) => r.style.display !== 'none',
        );
      if (f) {
        const b = f.querySelector('[data-a]');
        if (b) b.click();
      }
    }
  },
  true,
);
const _go3 = ACT.go;
ACT.go = (v, el, e) => {
  if (v !== S.scr) {
    S.ls = { scr: '', q: '', open: false, focus: false };
    F.tq = '';
  }
  _go3(v, el, e);
};
const _shell3 = shell;
shell = function () {
  return _shell3().replace(
    'class="main ',
    `class="main ${LCFG[S.scr] ? 'hasfind' : ''} `,
  );
};

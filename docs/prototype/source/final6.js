/* ---------- round 7: fill the width on desktop with two columns of cards ---------- */
const MAINSIDE = { 'menu-editor': 1 };
function twoCol() {
  if (NARROW()) return;
  root.querySelectorAll('.setwrap > .col').forEach((C) => {
    if (C.dataset.c2) return;
    C.dataset.c2 = 1;
    const kids = [...C.children],
      isCard = (e) => e.matches('.card, .fcard');
    const wide = (e) =>
      !!e.querySelector('.svc3, .cmp, .kpis, .scale, .dzp') ||
      [...e.querySelectorAll('.tbl')].some(
        (t) => t.querySelectorAll('thead th').length >= 5,
      );
    const main = MAINSIDE[S.scr];
    let run = [];
    const flush = (before) => {
      if (run.length < 2) {
        run = [];
        return;
      }
      const box = document.createElement('div');
      box.className = 'c2' + (main ? ' ms' : '');
      const a = document.createElement('div'),
        b = document.createElement('div');
      a.className = b.className = 'c2c';
      const hs = run.map((e) => e.offsetHeight + 16),
        tot = hs.reduce((x, y) => x + y, 0);
      if (main) {
        let s = 0;
        run.forEach((e, i) => {
          (s < tot * 0.58 || i === 0 ? a : b).appendChild(e);
          s += hs[i];
        });
      } else {
        let ha = 0,
          hb = 0;
        run.forEach((e, i) => {
          if (ha <= hb) {
            a.appendChild(e);
            ha += hs[i];
          } else {
            b.appendChild(e);
            hb += hs[i];
          }
        });
      }
      box.append(a, b);
      before ? C.insertBefore(box, before) : C.appendChild(box);
      run = [];
    };
    kids.forEach((e) => {
      if (isCard(e) && !wide(e)) run.push(e);
      else if (isCard(e)) {
        flush(e);
      } else {
        flush(e);
      }
    });
    flush(null);
  });
}
const _afterRender6 = afterRender;
afterRender = function () {
  twoCol();
  _afterRender6();
};

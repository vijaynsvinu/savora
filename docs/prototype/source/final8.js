/* ---------- round 9: tables in narrow cards use slimmer cell padding only when they would not fit ---------- */
function tightTables() {
  if (NARROW()) return;
  root.querySelectorAll('.tblwrap').forEach((w) => {
    const t = w.querySelector('.tbl');
    if (!t) return;
    t.classList.remove('tight');
    if (t.scrollWidth > w.clientWidth + 1) t.classList.add('tight');
  });
}
const _afterRender8 = afterRender;
afterRender = function () {
  _afterRender8();
  tightTables();
};
window.addEventListener('resize', () => tightTables());

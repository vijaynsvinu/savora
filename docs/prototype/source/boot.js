/* ---------- boot ---------- */
(() => {
  const h = (location.hash || '').slice(1);
  if (
    h &&
    (byId(h) ||
      h === 'all' ||
      (h.endsWith('-phone') && MODS.some((m) => m[0] + '-phone' === h)))
  )
    S.scr = h;
})();
render();

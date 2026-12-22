/* ---------- theme ---------- */
const L = {
  bg: '#F5F6FA',
  surface: '#FFFFFF',
  surface2: '#F0F2F7',
  border: '#E4E7EE',
  borderStrong: '#7D8596',
  text: '#111827',
  text2: '#4B5563',
  text3: '#5F6673',
  primaryText: '#4F46E5',
  primarySoft: '#EEF0FF',
  veg: '#13703A',
  nonveg: '#B91C1C',
  warn: '#A34A06',
  warnSoft: '#FEF3C7',
  ok: '#13703A',
  okSoft: '#DCFCE7',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  shadow: '0 1px 2px rgba(16,24,40,0.06)',
};
const D = {
  bg: '#0B0F19',
  surface: '#141A29',
  surface2: '#1D2537',
  border: '#283149',
  borderStrong: '#65718C',
  text: '#F3F4F6',
  text2: '#C3C8D4',
  text3: '#9AA3B5',
  primaryText: '#A5B4FC',
  primarySoft: '#25284F',
  veg: '#4ADE80',
  nonveg: '#F87171',
  warn: '#FBBF24',
  warnSoft: '#3B2F12',
  ok: '#4ADE80',
  okSoft: '#14321F',
  danger: '#F87171',
  dangerSoft: '#3B1518',
  shadow: 'none',
};
const PRESETS = [
  ['Clean', 'CLEAN', 'Black and sage, the default'],
  ['Indigo', '#4F46E5', 'The old default'],
  ['Teal', '#0F766E', 'Calm and fresh'],
  ['Green', '#15803D', 'Natural'],
  ['Orange', '#EA580C', 'Warm'],
  ['Rose', '#E11D48', 'Bold'],
  ['Near-black', '#18181B', 'Black and white look'],
];
const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) =>
  '#' +
  a
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
    .toUpperCase();
const mix = (a, b, w) => {
  const x = hx(a),
    y = hx(b);
  return toHex(x.map((v, i) => v * w + y[i] * (1 - w)));
};
const lum = (h) => {
  const c = hx(h).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const cr = (a, b) => {
  const x = lum(a),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const fit = (c, bg, to, min) => {
  let o = c;
  for (let k = 1; k <= 20 && cr(o, bg) < min; k++) o = mix(to, c, k * 0.05);
  return o;
};
const CLEAN_L = {
  bg: '#F4F4F1',
  surface: '#FFFFFF',
  surface2: '#F0F0EB',
  border: '#E5E5DF',
  borderStrong: '#8A8A83',
  text: '#141414',
  text2: '#4F4F49',
  text3: '#66665F',
  primaryText: '#2E3517',
  primarySoft: '#ECEFE2',
  veg: '#2B6636',
  nonveg: '#B42318',
  warn: '#94560A',
  warnSoft: '#FAF0DA',
  ok: '#2B6636',
  okSoft: '#E3EFE1',
  danger: '#B42318',
  dangerSoft: '#FBE7E4',
  shadow: '0 1px 2px rgba(20,20,20,0.04)',
  btn: '#141414',
  onBtn: '#FFFFFF',
  btnHover: '#2B2B2B',
  btnPressed: '#000000',
  tint: '#CFD5BE',
  pBorder: '#CDD3BC',
  adjusted: false,
  whiteOk: true,
};
const CLEAN_D = {
  bg: '#0F0F0E',
  surface: '#181817',
  surface2: '#21211F',
  border: '#2E2E2A',
  borderStrong: '#77776F',
  text: '#F2F2EE',
  text2: '#C9C9C1',
  text3: '#A3A39A',
  primaryText: '#D9E4BF',
  primarySoft: '#283020',
  veg: '#7CC88B',
  nonveg: '#F47B6F',
  warn: '#F0B54A',
  warnSoft: '#382C13',
  ok: '#7CC88B',
  okSoft: '#1B2D1F',
  danger: '#F47B6F',
  dangerSoft: '#3A1916',
  shadow: 'none',
  btn: '#ECECE4',
  onBtn: '#141414',
  btnHover: '#FFFFFF',
  btnPressed: '#D6D6CE',
  tint: '#4E5640',
  pBorder: '#414A33',
  adjusted: false,
  whiteOk: true,
};
const hexOf = (c) => (c === 'CLEAN' ? '#141414' : c);
const swBg = (c) =>
  c === 'CLEAN' ? 'linear-gradient(135deg,#141414 50%,#CFD5BE 50%)' : c;
function themeOf(B, dk) {
  if (B === 'CLEAN') return Object.assign({}, dk ? CLEAN_D : CLEAN_L);
  const T = Object.assign({}, dk ? D : L);
  if (B === '#4F46E5')
    return Object.assign(T, {
      btn: '#4F46E5',
      onBtn: '#FFFFFF',
      btnHover: '#4338CA',
      btnPressed: '#3730A3',
      tint: '#A5B4FC',
      pBorder: dk ? '#3B3F8C' : '#C7D2FE',
      adjusted: false,
      whiteOk: true,
    });
  const W = '#FFFFFF',
    K = '#111827';
  let btn = B,
    adj = false;
  if (dk && lum(B) < 0.03) btn = '#F4F4F5';
  else if (dk && cr(B, T.bg) < 3) {
    btn = fit(B, T.bg, W, 3);
    adj = true;
  }
  let on = cr(btn, W) >= cr(btn, K) ? W : K;
  if (cr(btn, on) < 4.5) {
    btn = on === W ? fit(btn, W, '#000000', 4.5) : fit(btn, K, W, 4.5);
    adj = true;
  }
  const nb = dk && lum(B) < 0.03;
  return Object.assign(T, {
    btn,
    onBtn: on,
    btnHover: dk ? mix(W, btn, 0.12) : mix('#000000', btn, 0.12),
    btnPressed: dk ? mix(W, btn, 0.22) : mix('#000000', btn, 0.22),
    tint: mix(B, W, 0.5),
    primaryText: nb ? '#E4E4E7' : fit(B, T.surface, dk ? W : '#000000', 4.5),
    primarySoft: nb
      ? mix(btn, T.surface, 0.12)
      : mix(B, T.surface, dk ? 0.24 : 0.1),
    pBorder: nb ? mix(btn, T.surface, 0.3) : mix(B, T.surface, dk ? 0.45 : 0.3),
    adjusted: adj,
    whiteOk: cr(B, W) >= 4.5,
  });
}
const isDark = () =>
  S.mode === 'dark' ||
  (S.mode === 'system' &&
    window.matchMedia &&
    matchMedia('(prefers-color-scheme: dark)').matches);
function applyTheme() {
  const t = themeOf(S.color, isDark()),
    r = document.documentElement.style;
  const map = {
    bg: 'bg',
    surface: 'surface',
    surface2: 'surface2',
    border: 'border',
    'border-strong': 'borderStrong',
    text: 'text',
    text2: 'text2',
    text3: 'text3',
    btn: 'btn',
    'on-btn': 'onBtn',
    'btn-hover': 'btnHover',
    'btn-pressed': 'btnPressed',
    'p-text': 'primaryText',
    'p-soft': 'primarySoft',
    'p-border': 'pBorder',
    tint: 'tint',
    veg: 'veg',
    nonveg: 'nonveg',
    warn: 'warn',
    'warn-soft': 'warnSoft',
    ok: 'ok',
    'ok-soft': 'okSoft',
    danger: 'danger',
    'danger-soft': 'dangerSoft',
    shadow: 'shadow',
  };
  for (const k in map) r.setProperty('--' + k, t[map[k]]);
  document.documentElement.style.colorScheme = isDark() ? 'dark' : 'light';
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = t.surface;
}
/* ---------- helpers ---------- */
const money = (n) => '₹' + Number(n).toLocaleString('en-IN');
const money2 = (n) =>
  '₹' +
  Number(n).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  );
const ini = (n) =>
  n
    .split(' ')
    .map((x) => x[0])
    .join('')
    .slice(0, 2);
const P = {
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6M9 16h4',
  menu: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5zM4 19a2 2 0 0 0 2 2h13',
  kitchen:
    'M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z',
  inv: 'M3 7l9-4 9 4v10l-9 4-9-4V7zM3 7l9 4 9-4M12 11v10',
  staff:
    'M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 20v-1a4 4 0 0 0-3-3.8M15 4.2a3.5 3.5 0 0 1 0 6.6',
  rep: 'M4 20V10M10 20V4M16 20v-7M2 20h20',
  set: 'M4 6h10M18 6h2M14 4v4M4 12h4M12 12h8M8 10v4M4 18h12M20 18h0M16 16v4',
  close: 'M6 6l12 12M18 6L6 18',
  burger: 'M4 7h16M4 12h16M4 17h16',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2zM10 20a2 2 0 0 0 4 0',
  sun: 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  plus: 'M12 5v14M5 12h14',
  palette:
    'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8zM7.5 11h0M10 7h0M15 7h0',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  more: 'M5 12h0M12 12h0M19 12h0',
  cart: 'M4 4h2l2 11h10l2-8H7M9 20h0M17 20h0',
  check: 'M5 12l5 5L20 7',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  print: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z',
  cash: 'M3 7h18v10H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  edit: 'M4 20h4L19 9l-4-4L4 16v4z',
  moon2: '',
  day: 'M4 19h16M6 15a6 6 0 0 1 12 0M12 5V3M4.9 8.9 3.5 7.5M19.1 8.9l1.4-1.4',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  phone: 'M7 2h10v20H7zM11 18h2',
  camera: 'M4 7h4l2-3h4l2 3h4v12H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  up: 'M12 19V5M5 12l7-7 7 7',
  down: 'M12 5v14M5 12l7 7 7-7',
  back: 'M15 18l-6-6 6-6',
  next: 'M9 18l6-6-6-6',
  wifi: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h0',
  cloud: 'M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  tv: 'M3 5h18v12H3zM8 21h8',
  truck:
    'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  share: 'M4 12v8h16v-8M12 3v12M7 8l5-5 5 5',
  refresh: 'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
  key: 'M15 7a4 4 0 1 1-3.5 6L4 20v-3h3v-3h3l1.5-1.5A4 4 0 0 1 15 7z',
  excel: 'M5 3h10l4 4v14H5zM9 10l6 7M15 10l-6 7',
  star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6',
  stock: 'M3 7l9-4 9 4v10l-9 4-9-4V7zM3 7l9 4 9-4M12 11v10',
  backup: 'M4 6h16v5H4zM4 13h16v5H4z',
  leave: 'M5 4h14v16H5zM9 9h6M9 13h6',
  kot: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  printer: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z',
};
const ic = (k, sw = 1.8) =>
  `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[k]}"/></svg>`;
const vm = (veg) =>
  `<span class="vm ${veg ? 'v' : 'n'}" role="img" aria-label="${veg ? 'Veg' : 'Non-veg'}"></span>`;
const sw = (on, a, v, label) =>
  `<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="${esc(label)}" data-a="${a}" data-v="${v}"></button>`;
const seg = (a, cur, list) =>
  `<div class="seg" role="radiogroup">${list.map(([k, l]) => `<button role="radio" aria-checked="${cur === k}" class="${cur === k ? 'on' : ''}" data-a="${a}" data-v="${k}">${l}</button>`).join('')}</div>`;
const kpi = (l, v, h, cls = '') =>
  `<div class="card kpi"><span class="lbl">${l}</span><span class="val">${v}</span><span class="hint ${cls}">${h}</span></div>`;

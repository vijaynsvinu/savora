// Design tokens from the approved "clean" prototype (see docs/BUILD-NOTES.md, "Look and spacing").
// Web uses tokens.css; the Expo app imports these objects.

export const light = {
  bg: '#F4F4F1',
  surface: '#FFFFFF',
  surface2: '#F0F0EB',
  border: '#E5E5DF',
  borderStrong: '#8A8A83',
  text: '#141414',
  text2: '#4F4F49',
  text3: '#66665F',
  btn: '#141414',
  onBtn: '#FFFFFF',
  btnHover: '#2B2B2B',
  btnPressed: '#000000',
  primaryText: '#2E3517',
  primarySoft: '#ECEFE2',
  primaryBorder: '#CDD3BC',
  tint: '#CFD5BE',
  veg: '#2B6636',
  nonveg: '#B42318',
  warn: '#94560A',
  warnSoft: '#FAF0DA',
  ok: '#2B6636',
  okSoft: '#E3EFE1',
  danger: '#B42318',
  dangerSoft: '#FBE7E4',
} as const;

export type ColorName = keyof typeof light;
export type Palette = Record<ColorName, string>;

export const dark: Palette = {
  bg: '#0F0F0E',
  surface: '#181817',
  surface2: '#21211F',
  border: '#2E2E2A',
  borderStrong: '#77776F',
  text: '#F2F2EE',
  text2: '#C9C9C1',
  text3: '#A3A39A',
  btn: '#ECECE4',
  onBtn: '#141414',
  btnHover: '#FFFFFF',
  btnPressed: '#D6D6CE',
  primaryText: '#D9E4BF',
  primarySoft: '#283020',
  primaryBorder: '#414A33',
  tint: '#4E5640',
  veg: '#7CC88B',
  nonveg: '#F47B6F',
  warn: '#F0B54A',
  warnSoft: '#382C13',
  ok: '#7CC88B',
  okSoft: '#1B2D1F',
  danger: '#F47B6F',
  dangerSoft: '#3A1916',
};

/** Spacing steps in px. */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24 } as const;

/** Corner radius in px: cards 12, buttons and fields 8. */
export const radius = { card: 12, control: 8 } as const;

/** Fixed sizes in px on computers. */
export const size = {
  header: 56,
  sectionTabs: 40,
  sideMenu: 216,
  button: 36,
  payButton: 44,
} as const;

export const font = {
  sans: 'Inter, "Segoe UI", Roboto, system-ui, -apple-system, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
} as const;

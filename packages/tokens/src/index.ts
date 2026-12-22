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

/** Spacing steps in px. Layout sizes that are not steps are in `size`. */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24 } as const;

/**
 * Corner radius in px. Cards 12, buttons and fields 8 (BUILD-NOTES).
 * The rest are the other radii the prototype uses.
 */
export const radius = {
  xs: 4,
  sm: 6,
  control: 8,
  tile: 10,
  card: 12,
  dialog: 14,
  sheet: 16,
  pill: 999,
} as const;

/** Border widths in px. Free tables use a dashed `strong` border. */
export const border = { thin: 1, strong: 1.5, focus: 2 } as const;

/** Fixed sizes in px on computers. */
export const size = {
  header: 56,
  sectionTabs: 40,
  sideMenu: 216,
  button: 36,
  payButton: 44,
  touchTarget: 44,
} as const;

export const font = {
  sans: 'Inter, "Segoe UI", Roboto, system-ui, -apple-system, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
} as const;

/** The only three weights: text, labels and buttons, headings and totals. */
export const fontWeight = {
  regular: 400,
  semibold: 600,
  bold: 700,
} as const;

/** Type scale: font size and line height in px. Body text is `md`. */
export const fontSize = {
  xs: { size: 11, lineHeight: 16 },
  sm: { size: 12, lineHeight: 16 },
  base: { size: 13, lineHeight: 18 },
  md: { size: 14, lineHeight: 20 },
  lg: { size: 16, lineHeight: 22 },
  xl: { size: 18, lineHeight: 24 },
  '2xl': { size: 20, lineHeight: 26 },
  '3xl': { size: 24, lineHeight: 28 },
  '4xl': { size: 28, lineHeight: 32 },
} as const;

/** Large numbers on the customer token screen and the kitchen screen only. */
export const displaySize = {
  token: 120,
  tokenList: 44,
  kitchenNumber: 34,
} as const;

/** Icons: outline style on a 24 px grid, 1.8 stroke, round ends. */
export const icon = {
  strokeWidth: 1.8,
  size: { sm: 16, md: 18, lg: 20, xl: 22 },
} as const;

/** Shadows. Cards have none; only pop-ups (menus, dropdowns, dialogs) do. */
export const shadow = {
  popup: '0 12px 30px rgba(20, 20, 20, 0.12)',
} as const;

/** Motion in milliseconds. Turn animations off when the device asks for reduced motion. */
export const motion = {
  fast: 120,
  base: 150,
  enter: 160,
  slow: 200,
  easing: 'ease-out',
} as const;

/** Screen widths in px: phone up to 900, tablet 901 to 1180, desktop from 1181. */
export const breakpoint = {
  narrowPhone: 420,
  phone: 900,
  tablet: 1180,
  desktopTarget: { width: 1280, height: 620 },
} as const;

/** Table colours on the floor plan, built from the palette (see docs/design-system.md). */
// The names match TABLE_STATUSES in @savora/shared, so a status from the
// server picks its colours directly: tableStatusColors(palette)[table.status]
export type TableStatus =
  'free' | 'ordering' | 'eating' | 'food_ready' | 'wants_bill' | 'late';

export function tableStatusColors(palette: Palette) {
  return {
    free: {
      background: palette.surface,
      border: palette.borderStrong,
      dashed: true,
    },
    ordering: {
      background: palette.primarySoft,
      border: palette.primaryText,
      dashed: false,
    },
    eating: {
      background: palette.surface,
      border: palette.border,
      dashed: false,
    },
    food_ready: {
      background: palette.okSoft,
      border: palette.ok,
      dashed: false,
    },
    wants_bill: {
      background: palette.warnSoft,
      border: palette.warn,
      dashed: false,
    },
    late: {
      background: palette.dangerSoft,
      border: palette.danger,
      dashed: false,
    },
  } satisfies Record<
    TableStatus,
    { background: string; border: string; dashed: boolean }
  >;
}

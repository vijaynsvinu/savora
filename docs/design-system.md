# Design system

Every value here comes from the approved prototype ([prototype/](prototype/)) and [BUILD-NOTES.md](BUILD-NOTES.md), so building to it keeps the look Vijay approved. The same values live in `packages/tokens`: `tokens.css` (CSS variables) for the web app and `src/index.ts` (objects) for the Expo app. Use a token, never a raw hex or pixel value that has one. If a screen needs a value that isn't here, add it to `packages/tokens` and this file in the same pull request.

## Colours

Set the theme with `data-theme="dark"` on the `<html>` element (web) or by picking `light` or `dark` from `@savora/tokens` (Expo). The names below are the ones `tokens.css` and the TS objects already use.

| Role          | CSS variable      | TS name         | Light     | Dark      | Use for                                    |
| ------------- | ----------------- | --------------- | --------- | --------- | ------------------------------------------ |
| Page          | `--bg`            | `bg`            | `#F4F4F1` | `#0F0F0E` | page background                            |
| Surface       | `--surface`       | `surface`       | `#FFFFFF` | `#181817` | cards, panels, dialogs                     |
| Surface, soft | `--surface2`      | `surface2`      | `#F0F0EB` | `#21211F` | hover, selected menu item, inputs at rest  |
| Line          | `--border`        | `border`        | `#E5E5DF` | `#2E2E2A` | card and table lines                       |
| Line, strong  | `--border-strong` | `borderStrong`  | `#8A8A83` | `#77776F` | field outlines on focus, free tables       |
| Text          | `--text`          | `text`          | `#141414` | `#F2F2EE` | main text                                  |
| Text, second  | `--text2`         | `text2`         | `#4F4F49` | `#C9C9C1` | labels, inactive tabs                      |
| Text, muted   | `--text3`         | `text3`         | `#66665F` | `#A3A39A` | hints, captions, timestamps                |
| Accent        | `--btn`           | `btn`           | `#141414` | `#ECECE4` | main buttons, selected open bill           |
| On accent     | `--on-btn`        | `onBtn`         | `#FFFFFF` | `#141414` | text and icons on the accent               |
| Accent hover  | `--btn-hover`     | `btnHover`      | `#2B2B2B` | `#FFFFFF` | main button hover                          |
| Accent press  | `--btn-pressed`   | `btnPressed`    | `#000000` | `#D6D6CE` | main button pressed                        |
| Sage text     | `--p-text`        | `primaryText`   | `#2E3517` | `#D9E4BF` | text on sage panels, ordering tables       |
| Sage panel    | `--p-soft`        | `primarySoft`   | `#ECEFE2` | `#283020` | summary bands, ordering tables             |
| Sage line     | `--p-border`      | `primaryBorder` | `#CDD3BC` | `#414A33` | lines inside sage panels, open bill chips  |
| Sage tint     | `--tint`          | `tint`          | `#CFD5BE` | `#4E5640` | charts and small highlights                |
| Success       | `--ok`            | `ok`            | `#2B6636` | `#7CC88B` | paid, food ready, connected                |
| Success, soft | `--ok-soft`       | `okSoft`        | `#E3EFE1` | `#1B2D1F` | food ready tables, success boxes           |
| Warning       | `--warn`          | `warn`          | `#94560A` | `#F0B54A` | wants bill, low stock, not sent to kitchen |
| Warning, soft | `--warn-soft`     | `warnSoft`      | `#FAF0DA` | `#382C13` | wants-bill tables, warning boxes           |
| Danger        | `--danger`        | `danger`        | `#B42318` | `#F47B6F` | late, cancelled, errors, delete            |
| Danger, soft  | `--danger-soft`   | `dangerSoft`    | `#FBE7E4` | `#3A1916` | late tables, error boxes                   |
| Veg           | `--veg`           | `veg`           | `#2B6636` | `#7CC88B` | veg mark only                              |
| Non-veg       | `--nonveg`        | `nonveg`        | `#B42318` | `#F47B6F` | non-veg mark only                          |

### Table status on the floor plan

| Status     | Background    | Border                  | CSS variables        |
| ---------- | ------------- | ----------------------- | -------------------- |
| Free       | surface       | strong line, **dashed** | `--table-free-*`     |
| Ordering   | sage panel    | sage text               | `--table-ordering-*` |
| Eating     | surface       | line                    | `--table-eating-*`   |
| Food ready | success, soft | success                 | `--table-ready-*`    |
| Wants bill | warning, soft | warning                 | `--table-bill-*`     |
| Late       | danger, soft  | danger                  | `--table-late-*`     |

In Expo, `tableStatusColors(light)` or `tableStatusColors(dark)` gives the same pairs. A late kitchen ticket is the one exception to soft colours: the whole card turns accent (black in light mode) and shows "Late".

## Type

- **Font:** Inter for everything (`--font-sans`), with the system fallbacks in the token. Codes, keyboard keys and bill numbers use `--font-mono`. The Expo app loads Inter with `expo-font` when the first screen is built.
- **Weights, three only:**
  - **400 regular:** body text, values, and quiet labels such as inactive tabs and menu items.
  - **600 semibold:** labels, buttons, selected tabs and menu items, table headings.
  - **700 bold:** page and card headings, totals, big numbers.
- **Scale** (size / line height in px):

| Token  | Size | Line | Use for                                             |
| ------ | ---- | ---- | --------------------------------------------------- |
| `xs`   | 11   | 16   | menu group names, badges, keyboard keys, small tags |
| `sm`   | 12   | 16   | captions, timestamps, table labels on phones        |
| `base` | 13   | 18   | secondary text, table cells, chips                  |
| `md`   | 14   | 20   | body text (the page default)                        |
| `lg`   | 16   | 22   | card headings (h2)                                  |
| `xl`   | 18   | 24   | dialog headings                                     |
| `2xl`  | 20   | 26   | page titles (h1)                                    |
| `3xl`  | 24   | 28   | key figures on summary bands, bill total            |
| `4xl`  | 28   | 32   | the largest figures on dashboards                   |

Display sizes are only for screens read from a distance: token numbers on the customer token screen (120 px, list 44 px) and KOT numbers on the kitchen screen (34 px), all at 700.

## Shape and space

- **Spacing steps:** 4, 8, 12, 16, 24 px (`--space-1` to `--space-6`). Page padding is 24 px on computers and 16 px on phones; card padding 18 px (14 px on phones); 16 px between cards (12 px on phones). The detailed desktop sizes are in BUILD-NOTES, "Look and spacing".
- **Corners:** cards 12, buttons and fields 8, tiles and dropdowns 10, dialogs 14, bottom sheets 16 (top corners), small tags 4 to 6, pills and avatars fully round.
- **Borders:** 1 px in the line colour everywhere; 1.5 px for floor-plan tables, seat marks and pickers; 2 px for focus rings and selected states.
- **Shadow:** cards have none. Pop-ups (menus, dropdowns, dialogs) use one shadow, `--shadow-popup`: `0 12px 30px rgba(20, 20, 20, 0.12)`.
- **Sizes:** header 56, section tabs 40, side menu 216, buttons 36, main pay buttons 44. Anything tapped on a phone, the counter or the kitchen screen is at least 44 px tall.

## Icons

Outline icons on a 24 px grid with a 1.8 stroke and round ends and joins, in the current text colour. Sizes: 16 in small buttons and chips, 18 in menus and most buttons, 20 in the header, 22 in phone navigation. The prototype draws its own paths; [Lucide](https://lucide.dev) (`lucide-react` and `lucide-react-native`) has the same style and is the suggested set for the real app.

## Motion

| Token            | Time   | Use for                                        |
| ---------------- | ------ | ---------------------------------------------- |
| `--motion-fast`  | 120 ms | border, outline and colour changes             |
| `--motion-base`  | 150 ms | small moves, such as a toggle knob             |
| `--motion-enter` | 160 ms | things appearing, such as a new KOT sliding in |
| `--motion-slow`  | 200 ms | sheets and drawers                             |

Easing is `ease-out`. Loading spinners turn once a second and skeletons pulse every 1.4 s. When the device asks for reduced motion, the times drop to 0.

## Screen widths

| Name    | Width          | Layout                                                                                         |
| ------- | -------------- | ---------------------------------------------------------------------------------------------- |
| Phone   | up to 900 px   | drawer menu with folding sections, bottom bar, one column. Below 420 px, the tightest spacing. |
| Tablet  | 901 to 1180 px | side menu and section tabs, fewer columns                                                      |
| Desktop | from 1181 px   | full layout; every screen must fit 1280 x 620 with nothing cut off                             |

Short desktop windows (height 760 px or less, and 700 px or less) tighten vertical spacing, as the prototype does.

## Where the prototype differed

- **Weights:** the prototype used 500 in 9 places and 800 in 12. 500 (inactive tabs, menu items and grey labels) maps to 400, so the selected item at 600 still stands out. 800 (totals, token and KOT numbers) maps to 700.
- **Less common sizes:** 9, 10, 11.5, 13.5, 15, 17, 19, 21, 22 and 26 px map to the nearest step of the scale.
- **Older shadows:** the earlier indigo screens had heavier dialog shadows; the clean look uses only the pop-up shadow above.

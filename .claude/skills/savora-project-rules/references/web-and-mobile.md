# Web and mobile specifics

## Design tokens (`@savora/tokens`)

- **Web:** `tokens.css` defines CSS variables (`--bg`, `--surface`, `--border`, `--btn`, ...). Use `var(--surface)`. No hex, no raw spacing numbers that match a step (4, 8, 12, 16, 24).
- **Mobile:** import the objects (`light`, `dark`) from `@savora/tokens`. Replace the hex values in the generic mobile theme template with these. `useTheme()` returns `light` or `dark` by colour scheme, and `useThemedStyles` stays as the pattern.
- Need a value that has no token (a new colour, a new size)? Add it to `packages/tokens` in the same PR, and say so in the PR text.
- Look: white cards with thin lines, black buttons, soft sage panels, **no card shadows**. Corners: cards 12 px, buttons and fields 8 px.
- Sizes (desktop): header 56, section tabs 40, side menu 216, buttons 36 (44 for main pay buttons). Full list: BUILD-NOTES "Look and spacing". Read it before laying out a screen.

## Text and languages

- 9 languages are planned. **No text literal in JSX.** Every visible string is a key in `packages/shared` i18n, English first, used through the `t('billing.pay')` helper.
- Interpolate with parameters (`t('kot.sent', { name, number })`), never by concatenating translated pieces.
- Server error `code`s map to keys like `errors.bill.already_closed`, so a server error is shown in the user's language.
- Numbers, money and dates are formatted with shared helpers (`formatMoney(paise)`, `formatDate(utc, branchTimeZone)`), not `toFixed` or `toLocaleString` in a component.

## Data access

- Use `@savora/api-client` for every HTTP call. Don't write a second `fetch` wrapper (the generic frontend/mobile templates show the shape, but the package is the real one).
- The client throws `ApiError` with `code` and `statusCode`. Hook actions catch it, translate `code`, and show the message (frontend skill's error layers apply unchanged).
- Forms validate with the **same shared Zod schema** the server uses, so the rules never drift.

## UI rules from `docs/decisions.md` (check each screen)

1. No search in the top bar. A search icon at the right end of each long list's heading row, opening a full-width box that filters only that list. (Billing keeps its dish search.)
2. Phone view is approved: **do not change it** while changing the desktop view.
3. Desktop fits about **1280 × 620** with nothing cut off.
4. Computers/tablets: side menu with sections, each section's pages as tabs under the header. Phones: drawer with folding sections.
5. One back-button style: 36 px square, left of the title, small "Billing › Counter" line above.
6. New bill starts by choosing table, token, parcel or delivery. Payment is inside billing.
7. Billing on computers: the page does not scroll. The middle scrolls on its own, the bill panel is full height with total and pay buttons always visible. Note, Discount, Split, Hold sit just above the totals.
8. Bill lines have a typed quantity box between − and + (up to 999).
9. **No visible scrollbars.** Edges fade where more content is hidden.
10. Settings pages: two columns of cards, Save bar fixed at the bottom.
11. Bill design and payslip design are three-pane editors.
12. Real time like a chat app (see realtime-events.md).
13. Works without internet on the restaurant Wi-Fi.

## Web structure

Feature folders as in the frontend skill, under `apps/web/src/`. Screens are lazy-loaded per module. Shared UI building blocks (Button, Card, DetailRow, BackButton, ListHeadingRow with search) live in `apps/web/src/components/ui/` and follow the token rules once, so screens don't repeat them.

## Mobile (Expo) notes

- Stock Expo starter today. Follow `savora-mobile-style` for structure.
- Device token in `expo-secure-store`. Camera (QR pairing) with `expo-camera`, photos with `expo-image-picker`.
- Plain `http` on the LAN needs `usesCleartextTraffic` through `expo-build-properties`. The tunnel address is https.
- Pairing: scan the QR once. Prefer the local address when reachable on the restaurant Wi-Fi, fall back to the tunnel address.
- Adding a native module changes the build. Say so in the PR.

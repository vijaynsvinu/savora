# Design decisions

Rules Vijay set while reviewing the designs (Dec 20 to 22, 2026). The prototype in [prototype/](prototype/) shows each of them; [BUILD-NOTES.md](BUILD-NOTES.md) has the exact sizes and flows, and [design-system.md](design-system.md) has every colour, type size, weight and other design value.

## Version 1 scope

Everything in the approved prototype is version 1, including tables, captain orders, tokens, the kitchen screen, and customer points with a WhatsApp bill (Vijay confirmed this on Dec 22, 2026).

## Chosen design for each screen

| Screen                | Chosen design                                                                 |
| --------------------- | ----------------------------------------------------------------------------- |
| Billing (counter)     | The "most used" billing design, with dish search by name or code              |
| Captain order (phone) | First design, with search by dish name or code                                |
| Kitchen screen        | Three lanes (New, Cooking, Ready), so every order stays in view until pick up |
| Payment               | The "most used" payment design, inside billing (not a separate page)          |
| Table map             | Floor plan with seats per table, adjustable, plus a floor plan editor         |
| Owner's day (phone)   | First design                                                                  |
| Sold out items        | First design                                                                  |
| Staff check-in        | First design, with search by name or staff ID                                 |
| Add expense           | "Repeat a usual one" (Vijay left this choice to Claude)                       |

## Look

- The "clean" look: white cards with thin lines, black buttons, soft sage panels, no card shadows. Colours and sizes are in `packages/tokens` and in BUILD-NOTES "Look and spacing".
- Roomy layout: side menu with sections that fold, summary band, breathing space everywhere. Save room by arranging cards, not by squeezing them.
- Padding and spacing keep every screen separated and aligned (values in BUILD-NOTES).

## Rules

1. **No search in the top bar.** Every long list has a search icon at the right of its own heading row. It opens to the list's full width and filters only that list. Billing keeps its dish search box.
2. **Phone view is approved and must not change.**
3. **Desktop must fit about 1280 x 620** (a 1080p laptop at 150% scaling) with nothing cut off.
4. **Menu:** on computers and tablets the side menu shows sections and each section's pages show as tabs under the header; on phones the menu is a drawer with folding sections.
5. **One back button style:** a 36 px square button left of the page title, with a small "where you are" line above the title. On phones it replaces the menu button on child pages.
6. **New bill first:** a new bill starts by choosing table, token, parcel or delivery. Taking payment lives inside billing.
7. **Billing on computers:** the page itself does not scroll. The middle (open bills, quick keys) scrolls on its own and the bill panel stays fully in view with total and pay buttons always visible. Order type is a small dropdown in the bill header; Note, Discount, Split and Hold sit just above the totals.
8. **Bill lines:** a typed quantity box between − and +, on computers and phones.
9. **No visible scrollbars** anywhere. Scrolling still works; edges fade softly where more content is hidden.
10. **Settings pages:** two columns of cards that fill the width, like Backups, with a Save bar fixed at the bottom. Editors use main cards on the left and side cards on the right.
11. **Bill design and payslip design:** three-pane editors (sections, a live preview you can tap, settings).
12. **Real time like a chat app:** every device sees changes at once, with no refresh (BUILD-NOTES "Live updates").
13. **Works without internet:** devices on the restaurant Wi-Fi talk to the restaurant PC directly; the internet is only for the owner's remote access and cloud backups.

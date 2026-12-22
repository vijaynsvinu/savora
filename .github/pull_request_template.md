## Safe to merge?

<!-- Claude fills this in after running /code-review: "yes" or "no, because ...", in one line. -->

## What and why

<!-- In plain words. Which module / V1 item from docs/feature-plan.md? -->

## How to test

<!-- Steps Vijay can follow. Name the prototype screen id this matches (for example f-bill). -->

1.
2.

## Review guide

<!-- Files in the order to read them, and what to look at hardest. -->

1.
2.

## Screenshots

<!-- UI changes: desktop (about 1280 x 620), and phone if the phone view was touched. Delete if not a UI change. -->

## Decisions, assumptions and left out

<!-- Anything you assumed, anything marked Later that was skipped, anything you need Vijay to decide. -->

## Heads-up (tick what applies)

- [ ] New database migration
- [ ] New environment setting (added to `loadEnv()` and `.env.example`)
- [ ] New dependency or native module
- [ ] New live event (added to BUILD-NOTES table)
- [ ] `docs/decisions.md` or the feature plan updated
- [ ] Feature guide added or updated in `docs/features/`, in the folder that matches the code (how to try it, in plain words)

## Checks

- [ ] `pnpm format` run
- [ ] `pnpm check` passes (lint, typecheck, build, test)
- [ ] `/code-review` run on the latest commit, result posted as a comment, label `code-reviewed` added (the check "Code review done" is green)
- [ ] Money in paise, quantities in thousandths, tax in basis points, times in UTC
- [ ] No secrets, `.env` or generated files committed
- [ ] Spec followed and diagram updated (`docs/specs/<feature>.md`: flow and data flow diagrams match what this PR does)

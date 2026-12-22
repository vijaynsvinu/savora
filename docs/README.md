# Docs

- [feature-plan.md](feature-plan.md): what the app does, module by module, the data model with ER diagrams, the API shape and the deployment plan.
- [BUILD-NOTES.md](BUILD-NOTES.md): app menu, look and spacing, live-update events, and a flow diagram for each feature.
- [features/](features/README.md): one plain-words guide for each built feature, in folders that match the code (`server/modules/auth.md` for `apps/server/src/modules/auth/`), with step-by-step ways to try it yourself.
- [build-plan.md](build-plan.md): the order we build in, as small pull requests, with the decisions still open.
- [decisions.md](decisions.md): the design chosen for each screen and the design rules set during review.
- [design-system.md](design-system.md): colours, type, corners, borders, shadow, icons, motion and screen widths, matching `packages/tokens`.
- [specs/](specs/README.md): one spec per version 1 feature, written before it is built, each with a flow diagram and a data flow diagram, the API, data, permissions, edge cases and a test checklist. Read a feature's spec to check it without reading code.
- [prototype/restaurant-app-prototype.html](prototype/restaurant-app-prototype.html): the clickable prototype. Download it and open it in a browser; it is the source of truth for how each screen looks. `prototype/source/` holds the files it is built from (`python3 build.py` in that folder rebuilds it as `index.html`).

## Rules and helpers for building

- [rules/](rules/README.md): the business rules that cross features, with worked numbers: bill examples, status lifecycles, permissions, clashes and failures, live events, full-day walkthroughs and Indian billing rules.
- [glossary.md](glossary.md): what each word means, and its name in code.
- [screens/](screens/README.md): every prototype screen by id, with pictures once `pnpm screenshots` is run.
- [claude-code.md](claude-code.md): what Claude Code reads, the checks that run by themselves, and the `/build-feature` command.

## Earlier design pages

These are the design rounds on claude.ai that led to the prototype. They open only for the project owner's Claude account.

- [Restaurant management app: feature plan](https://claude.ai/artifact/CWSqGA4gHHKc1wseKs5pNs) (the live version of feature-plan.md)
- [Restaurant app prototype, clean](https://claude.ai/artifact/YCb5vahPZWBUDwE7rdn17m) (the live version of the prototype)
- [Final designs, roomy layout](https://claude.ai/artifact/RMqHULdY8hzDCp7NiLYpwZ)
- [Final designs](https://claude.ai/artifact/XNcnZbDJh6oYvGZYaCyZnk)
- [10 ways per screen](https://claude.ai/artifact/YMvTmpDhuXtfafSHJ68mCJ)
- [Most used screens](https://claude.ai/artifact/NWgxCNiK4jbKYVepY1Q8fA)
- [Billing screen design](https://claude.ai/artifact/2q6xpJizqJdfqu1hTJZUWN), [menu screens](https://claude.ai/artifact/4k3J958TSgEdDqwDNwNkKi), [inventory screens](https://claude.ai/artifact/1B4ra77gPhcizd1g1Yqr38), [staff screens](https://claude.ai/artifact/MFjbWztdQ8Wd1DQpTawzJm), [expenses and reports](https://claude.ai/artifact/DsFugpsGxAMwYa8nqehML1), [settings](https://claude.ai/artifact/6S52gbLW6hA4QaMQMV3NLx), [common screens](https://claude.ai/artifact/EaBfHHo1HfUGH9TkenKWAJ)

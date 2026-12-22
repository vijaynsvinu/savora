# Working with Claude Code

What the repository gives Claude Code so it can build features correctly and
check its own work. Vijay doesn't need to run any of this by hand; it runs by
itself while Claude Code works.

## What Claude Code reads

| What                                 | Why                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| [`CLAUDE.md`](../CLAUDE.md)          | The project in one page: stack, rules, commands, where everything is           |
| `.claude/skills/`                    | How work goes into git, the project rules, and the server, web and phone style |
| `docs/specs/`                        | What each feature must do, with its "Done when" test list                      |
| [`docs/rules/`](rules/README.md)     | The rules that cross features, with real numbers, each one a test              |
| [`docs/glossary.md`](glossary.md)    | What each word means, and its name in code                                     |
| [`docs/screens/`](screens/README.md) | Every prototype screen by id, and pictures to compare with once made           |

## Hooks: checks that run by themselves

Set in [`.claude/settings.json`](../.claude/settings.json), with the scripts in
`.claude/hooks/`. They are Node scripts, so they work the same on Windows,
macOS and Linux.

| When                                | Script                  | What it does                                                                                                                                                                                       |
| ----------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| After Claude edits or writes a file | `after-edit.mjs`        | Formats the file with Prettier and lints it with ESLint (fixing what it can). A problem left over is sent back to Claude to fix straight away                                                      |
| When Claude is about to finish      | `check-before-stop.mjs` | If code changed, runs lint, typecheck and the tests for the changed packages and the ones that use them (`turbo --filter=...[HEAD]`). If anything fails, Claude is told to fix it before finishing |

- The finish check runs once per stop: if Claude is already fixing what it
  found, it lets Claude stop, so it can never loop for ever.
- It checks only what changed since the last commit, so it is quick. The full
  `pnpm check` (with the build) still runs before every push, as the git
  workflow skill says, and in CI.
- To switch the hooks off for a moment, use `/hooks` in Claude Code. Don't
  remove them from the settings.

## The /build-feature command

`/build-feature billing-payment` builds one feature from its spec, following
[`.claude/commands/build-feature.md`](../.claude/commands/build-feature.md):

1. Reads the spec, the specs it depends on, the rules pages and what already
   exists in `packages/shared`.
2. **Stops and asks** if the spec has an open question the feature needs, or
   the docs disagree.
3. Plans the pull request (split into slices if it is large, and says so
   first), and branches off `develop`.
4. Builds it the way the spec says, using the shared lifecycles, money
   helpers and permission keys.
5. Writes a test for each line of the spec's "Done when" list, and for each
   rule id it touches (BE, CL, OF and so on), on the sample restaurant's data.
6. Updates the spec's status, the guide in `docs/features/`, the `.http`
   examples and the rules pages.
7. Runs `pnpm check`, opens the pull request into `develop`, runs the code
   review, and adds the `code-reviewed` label.

## Shared code that keeps features consistent

| In `packages/shared`                        | What it gives                                                                                                                                          |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/schemas/`                              | Zod shapes for stored records (menu, floor plan, orders, KOTs, bills, payments, customers, staff, leave) and the upper limits for money and quantities |
| `src/rules/lifecycles.ts`                   | Which status may follow which, and the worked-out table, token and paid statuses                                                                       |
| `src/rules/roles.ts`                        | The default roles and what each may do, and which actions a manager PIN can approve                                                                    |
| `src/rules/ruleSettings.ts`                 | The rule settings with their defaults (discount limits, points, billing rules, leave rules)                                                            |
| `src/fixtures/` (`@savora/shared/fixtures`) | The sample restaurant: menu, tables, staff and three closed days of bills                                                                              |

API request and answer schemas for each route are added by the feature that
builds the route, with the names its spec gives.

## Prototype pictures

`pnpm screenshots` takes a picture of every prototype screen into
`docs/screens/` (it needs `pnpm exec playwright install chromium` once). With
the Playwright MCP, Claude Code can then open the running app at the same
size and compare it with the picture.

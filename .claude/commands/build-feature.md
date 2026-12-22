---
description: Build one V1 feature from its spec, with tests from its "Done when" list, and open a pull request into develop
argument-hint: <spec name, like billing-payment>
---

Build the feature whose spec is `docs/specs/$ARGUMENTS.md`. Work through these
steps in order, and stop to ask Vijay where a step says so. Never guess a
business rule.

## 1. Read before writing anything

1. Use the `savora-git-workflow` and `savora-project-rules` skills, and the
   style skill for each app you touch (`savora-api-style`,
   `savora-frontend-style`, `savora-mobile-style`).
2. Read the spec `docs/specs/$ARGUMENTS.md` in full: both diagrams, the
   routes, schema names, events, permissions, rules and edge cases, the
   "Done when" list and the open questions. If the file doesn't exist, list
   the files in `docs/specs/` and ask which one is meant.
3. Read the specs it depends on (its "Depends on" row) and check in
   `docs/specs/README.md` that they are built. If one isn't, stop and say so.
4. Read the rules that apply in `docs/rules/`: the worked bill examples for
   anything with money, the status lifecycles for anything with a status, the
   permissions, the clash and failure rules, the live event catalogue and the
   Indian billing rules. Use the words in `docs/glossary.md`.
5. Check `packages/shared` for what exists already: schemas
   (`src/schemas`), rules (`src/rules`), money helpers, permissions, events,
   error codes. Use them; don't write a second copy.

## 2. Stop and ask if anything is open

If the spec lists an open question this feature needs, or the spec, the rules
pages, the prototype and `docs/decisions.md` disagree, stop. Tell Vijay the
question in plain words with your suggested answer, and wait. When he
answers, write it in `docs/decisions.md` and update the spec, in this pull
request.

## 3. Plan the pull request

- One feature, one branch, one pull request into `develop`. Follow the
  workflow skill's branch name, for example `feature/<module>-<what>` from
  the spec's "Build plan" row.
- If it will be more than about 400 changed lines (lockfiles, generated files
  and migrations aside), split it into slices (schema and shared types, then
  server, then screens) and tell Vijay the plan before starting.
- Then start the branch from the latest `develop`, as the workflow skill
  says.

## 4. Build

Follow the spec exactly: the routes, schema names, error codes, events and
permissions it names.

- Schema and migration first (copy any CHECK constraint into a migration that
  rebuilds a table, as `docs/decisions.md` says), then shared schemas, then
  the server module, then the API client, then screens.
- Every status change goes through the lifecycle in
  `packages/shared/src/rules/lifecycles.ts`. Every money sum goes through the
  shared money helpers. Every permission check uses the keys in
  `packages/shared/src/permissions.ts`.
- Every change is saved with its audit row and live event in one transaction
  (`runInTransaction`, `saveAndEmitEvent`).
- Add the sample restaurant's rows for any new table to the seed, from
  `@savora/shared/fixtures`.

## 5. Tests from "Done when"

- Each line of the spec's "Done when" list becomes at least one test, named
  after the line.
- Each rule the feature touches in `docs/rules/` becomes a test with its id in
  the name, like `it('CL-04 a second payment gets order.closed')`, using the
  sample restaurant's dishes and people so the numbers match the docs.
- Server features get integration tests against a temporary database, with
  the refused cases too (wrong permission, wrong status, a resend, two at
  once).

## 6. Docs in the same pull request

- The spec's status line and its row in `docs/specs/README.md`: "Built (#PR)".
- A guide in `docs/features/` (in the folder that matches the code), with
  steps Vijay can follow to try it.
- `.http` examples in `docs/api/` for new routes.
- A new live event in `LIVE_EVENT_TYPES`, the BUILD-NOTES events table and
  `docs/rules/live-events.md`. A new error code in `ERROR_CODES` with its
  English text.
- Anything that changed a rule: the spec, its diagrams and the page in
  `docs/rules/`.

## 7. Check, push and open the pull request

1. `pnpm format`, then `pnpm check` (lint, typecheck, build and tests, as CI).
   Fix every failure; never skip a hook.
2. Merge `origin/develop` in and run `pnpm check` again if it brought changes.
3. Push the branch and open the pull request into `develop` with the
   template in `.github/pull_request_template.md`: what and why, how to test,
   review guide, decisions needed. Name any migration, new setting, new
   dependency or new native module.
4. Run `/code-review` (and `/security-review` for sign in, devices,
   permissions, payments and money) on the pull request, fix what is real as
   new commits, run it again after the last commit, post the result as a
   comment starting "Safe to merge: yes" or "no, because ...", then add the
   `code-reviewed` label.
5. Tell Vijay the pull request link, what to try first, and any question
   still open.

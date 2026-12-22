---
name: savora-git-workflow
description: How every change to the savora repo goes into git. Never work on main or on the parent branch develop. Each feature gets its own child branch off develop, then a pull request into develop that Vijay reviews and merges. Use this skill at the START of any task that will change files in the repo (before editing) and again when committing, pushing, opening or updating a pull request, or after a PR is merged.
---

# Savora Git Workflow (parent branch, child branches, PRs)

Vijay's process:

```text
main      ← only Vijay, at milestones (develop → main PR). Never touch.
  └─ develop   ← the PARENT branch. Child PRs are merged here by Vijay only.
        ├─ feature/billing-new-bill     ← CHILD branch: one feature, one PR
        ├─ feature/menu-items
        └─ fix/kitchen-lane-order
```

**Claude never commits to `main` or `develop`, never merges a PR, and never approves one.** Vijay reviews and merges every PR into `develop`.

## The rules

1. **One feature = one child branch = one pull request.** Don't mix two features in a branch, and don't start the next feature on the same branch.
2. A child branch is created from the **latest `develop`**, or from one waiting child branch when it depends on it (see "Stacked pull requests").
3. The PR's **base is `develop`**, never `main`.
4. Keep PRs small enough to review in one sitting (aim for under about 400 changed lines, excluding lockfiles, generated files and migrations). If a feature is bigger, **split it into vertical slices** (for example: 1 schema + shared types, 2 server module, 3 web screen) and say the plan to Vijay first.
5. Don't push, merge or force-push anything except your own child branch.

## Branch names

`<type>/<module>-<short-description>`, lower-case, hyphens, no spaces.

| Type        | Use for                        | Example                         |
| ----------- | ------------------------------ | ------------------------------- |
| `feature/`  | a module, screen or capability | `feature/billing-new-bill`      |
| `fix/`      | a bug                          | `fix/kitchen-lane-order`        |
| `chore/`    | tooling, deps, config, skills  | `chore/add-claude-skills`       |
| `docs/`     | docs only                      | `docs/update-decisions`         |
| `refactor/` | behaviour unchanged            | `refactor/shared-money-helpers` |

## Step by step

### 1. Start (before editing any file)

```bash
git status --short                 # must be clean. If not, stop and tell Vijay what's there
git fetch origin
git switch develop
git pull --ff-only origin develop
git switch -c feature/<module>-<what>
git branch --show-current          # confirm: NOT main, NOT develop
```

If `develop` doesn't exist on the remote yet, tell Vijay. Don't create it from a stale local copy and don't fall back to `main`.

If you are already on `main` or `develop` with uncommitted edits, **stop**. Move them to a new child branch with `git switch -c <child>` (this keeps the edits), and carry on.

### 2. Work and commit

- Before each commit run `git branch --show-current` and make sure it is the child branch.
- Small, logical commits in the **Conventional Commits** style, English, imperative, no full stop:
  `feat(billing): add bill items endpoint`, `fix(kitchen): keep new tickets in arrival order`, `docs: note the event names`, `chore: add pull request template`.
  Scopes: `billing`, `menu`, `kitchen`, `inventory`, `staff`, `expenses`, `reports`, `settings`, `server`, `web`, `mobile`, `shared`, `tokens`, `db`, `ci`.
- End each commit message with the attribution line the session gives.
- Stage files by name (`git add path`), never `git add -A` blindly. Check `git status` and `git diff --staged` for `.env`, keys, build output, or unrelated files first.
- Never `--no-verify`. The Husky hook runs lint-staged. If it fails, fix the cause.
- A migration, a new environment setting, a new native module or a new dependency each get named in the PR text.

### 3. Before pushing

```bash
pnpm format          # Prettier
pnpm check           # lint + typecheck + build + test, same as CI
git fetch origin
git merge origin/develop     # bring the parent in (merge, not rebase, so nothing needs a force push)
pnpm check                   # again if the merge brought changes
```

If `pnpm check` fails, fix it. Don't open a PR with a red check, and say so plainly if you can't run it.

### 4. Push and open the PR

```bash
git push -u origin <child-branch>
```

Open the PR with base `develop`:

- If `gh` is installed and signed in: `gh pr create --base develop --title "<conventional title>" --body-file <file>`.
- If not (check with `gh --version`): give Vijay the compare link and the PR text to paste:
  `https://github.com/vijaynsvinu/savora/compare/develop...<child-branch>?expand=1`

The **PR title is a Conventional Commit line**, because the PR is squash-merged and the title becomes the commit on `develop`.

The PR body follows `.github/pull_request_template.md` (it is filled in automatically on GitHub). Always include:

- **What and why**, in plain words, and the module/V1 item from `docs/feature-plan.md`.
- **How to test**, as steps Vijay can follow (and the screen id from the prototype it matches).
- **Review guide**: the files in the order to read them (schema → shared → server → client), and what to look at hardest.
- **Decisions needed / left out**: anything you assumed, anything marked Later that you skipped.
- Screenshots for any UI change (desktop, and phone when the phone view is touched).

### 5. Review and the review loop

- Vijay reviews and comments on GitHub. **Claude does not merge, approve, or push to `develop`.**
- **Check for comments at the start of every session, and before starting any new item.** For every open PR of ours, read the new review comments, inline comments and requested changes:
  - With the GitHub CLI: `gh pr list --state open`, then `gh pr view <n> --comments` and `gh api repos/vijaynsvinu/savora/pulls/<n>/comments`.
  - The repo is private, so the web API does not work without a sign-in. If `gh` is missing or not signed in (`gh auth status`), say so, and ask Vijay to either install and sign in (`winget install GitHub.cli`, then `gh auth login`) or paste the comments. Do not take a token from the git credential store without asking.
- Fix each comment as a **new commit on that PR's own child branch** (switch to it, fix, `pnpm format`, `pnpm check`, push). No force-push and no history rewrite once the PR is open.
- Then tell Vijay, per comment, what changed and in which commit (or why nothing changed). If `gh` works, also reply on the PR. Leave resolving the conversations to Vijay.
- Fix review comments **before** starting new work. If a comment would change a PR that other branches are stacked on, fix it first, then merge that branch into the stacked ones.
- If Vijay asks for something that belongs to a different feature, say so and put it on its own branch.

### 6. After Vijay merges

```bash
git switch develop
git pull --ff-only origin develop
git branch -d <child-branch>          # the PR is squash-merged, so use -D only if git says "not fully merged" AND the PR shows merged
git push origin --delete <child-branch>   # only if GitHub didn't auto-delete it
```

Start the next feature again from step 1. **Never reuse a merged child branch.**

### Stacked pull requests (one deep)

Work does not stop while a PR waits for review. Vijay allowed **one PR stacked on another**:

- Start the next item from the waiting child branch (`git switch -c feature/b feature/a`) and open PR B with **base = feature/a**. Say so at the top of PR B.
- **Never stack on a stack.** If A and B are both waiting, wait for A to be merged before starting C.
- Review comments on A are fixed first. Then merge A into B (`git switch feature/b && git merge feature/a`) and push B.
- When A is merged into `develop`: `git fetch`, `git switch feature/b`, `git merge origin/develop`, then retarget PR B to `develop` (on GitHub, or `gh pr edit <n> --base develop`). Squash-merging A means B shows A's commits again until the merge of `develop` into B, so do that merge before asking for B's review.
- Items that are not related to a waiting PR start from `develop`, not from the waiting branch.

### Code review before Vijay merges

Every pull request has a check named **"Code review done"** (`.github/workflows/code-review-check.yml`). It is red until the PR has the label `code-reviewed`, and a new commit removes the label. Vijay merges only when it is green.

Before asking Vijay to merge, and **after the last commit**:

1. Run `/code-review` on the pull request (`medium` or `high`; also `/security-review` for sign-in, devices, permissions, payments and anything that handles money).
2. Fix what is real. Each fix is a new commit, so the review must be run again after the last one.
3. Post the result as a PR comment in plain words: what was checked, what was found and fixed, anything left and why. Start it with a line "Safe to merge: yes" or "no, because ...".
4. Only then add the label: `gh pr edit <n> --add-label code-reviewed`. Never add it without running the review, and never to a PR you have changed since.
5. Check that "Code review done" turned green.

The label is a record that the review ran. It is not a replacement for Vijay trying the feature with its guide in `docs/features/`.

### Releasing

`develop → main` is a PR **Vijay** opens and merges at a milestone, with a **merge commit** (not squash) so the history stays. Claude can prepare the PR text from the merged PRs when asked.

## Never

- Commit or push to `main` or `develop`. Merge or approve a PR.
- Force-push (`--force`, `--force-with-lease`), amend or rebase pushed commits, `git reset --hard` on shared work, or delete a branch that isn't yours.
- Commit `.env`, keys, `*.db`, build output or the `node_modules` folder.
- Skip hooks or CI.
- Mix unrelated changes into a PR "while you're there". Mention them to Vijay, and give them their own branch.

## Recommended repo settings (Vijay applies these on GitHub)

Claude can't change these, and they turn the rules above into guarantees:

1. **Protect `main` and `develop`**: require a pull request, require the CI checks **"Lint, typecheck and build"** and **"Code review done"**, block force pushes and deletion, and require 1 approval (Vijay).
2. **Allow squash merge only** into `develop`, with "default to PR title". Turn on **auto-delete head branches**.
3. Change `.github/workflows/ci.yml` to `push: branches: [main, develop]` so `develop` is checked after every merge. (PRs into `develop` are already checked, as the workflow runs on every `pull_request`.)
4. Add a `CODEOWNERS` file with `* @vijaynsvinu` so Vijay is requested on every PR automatically.

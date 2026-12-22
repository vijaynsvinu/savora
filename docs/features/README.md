# Feature guides

One guide for each feature that is built. Each guide says, in plain words:

- what the feature does,
- **how to try it yourself, step by step, and what you should see**,
- what should be refused (so you can check the safety rules),
- what the automatic tests already check,
- what is not built yet.

A guide is added or updated in the same pull request as its feature, so it is never behind the code.

## Where to find a guide

The folders match the code, so a guide is where its code is:

| Folder                      | Matches            | Guides                                                     |
| --------------------------- | ------------------ | ---------------------------------------------------------- |
| [server/](server/README.md) | `apps/server/`     | database, errors and logging, live events, health, sign-in |
| [shared/](shared/README.md) | `packages/shared/` | money and GST                                              |
| [web/](web/README.md)       | `apps/web/`        | not built yet                                              |
| [mobile/](mobile/README.md) | `apps/mobile/`     | not built yet                                              |

Inside `server/`, the sub-folders are the same as in `apps/server/`: `modules/` (one per feature module), `lib/` (shared server parts) and `prisma/` (the database).

## Before you try anything (one time, about 5 minutes)

You need the repo on your computer, Node 24 and pnpm (the versions are pinned in the repo).

1. **Install:** open a terminal in the `savora` folder and run `pnpm install`.
2. **Settings:** copy `apps/server/.env.example` to `apps/server/.env`. Open the new file and fill in `JWT_SECRET`. To make one, run this and paste what it prints:

   ```text
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

3. **Create the database:** run `pnpm db:migrate`. It makes the file `apps/server/data/savora.db`.
4. **Add the sample restaurant:** run `pnpm db:seed`. It prints the people you can sign in as. You can run it again any time to put them back as they were (PINs reset, locks cleared).
5. **Start the server:** run `pnpm dev`. Leave this terminal open. The server listens on `http://localhost:3000`.

### Sending requests

The easiest way is the **REST Client** extension for VS Code (`humao.rest-client`). Open a file in [docs/api/](../api/), and click **Send Request** above any call. The answer opens beside it.

If you prefer the terminal, every guide also shows the same call with `curl`.

### The sample people

`pnpm db:seed` creates these. They are for trying things out only, so never use them in a real restaurant (the script runs only when `NODE_ENV` is set to `development` or `test` in the `.env` file you copied, and it also refuses on any database that already holds a business, branch, role or person that is not sample data, so a real owner's changed password or PIN is never reset). To try the app next to a real database, point `DATABASE_URL` at a different file, for example `file:./data/try.db`.

| Who            | How they sign in                                             | Can do                              |
| -------------- | ------------------------------------------------------------ | ----------------------------------- |
| Owner          | username `owner`, password `owner-password-1`, or PIN `1111` | everything                          |
| Asha (cashier) | PIN `1234`                                                   | billing, payments, tables, expenses |
| Ravi (cook)    | PIN `5678`                                                   | kitchen tickets, sold-out dishes    |

The seed also adds one approved device, **Sample counter**, which PIN sign-in and `pnpm live:listen` need (a PIN sign-in must come from an approved device since item 1.5). Its secret is in [docs/api/auth.http](../api/auth.http).

Their ids, which the PIN sign-in needs, are printed by `pnpm db:seed` and used in [docs/api/auth.http](../api/auth.http).

## How we test (and what you do not have to)

Every feature is tested in layers, and you do not need to build any of this yourself.

| Kind of test          | What it checks                                                                                                        | When it exists                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| **Unit tests**        | One rule on its own: the GST split, the lock timing, a token that has run out                                         | Written with every feature, from the start        |
| **Integration tests** | The real server and a real (temporary) database working together: send a request, check the answer and what was saved | Written with every server feature, from the start |
| **End to end tests**  | A real browser clicking through a whole job, like "open a bill, send to kitchen, pay"                                 | Added with the web app, for the main jobs         |
| **Phone app tests**   | The same idea for the phone screens                                                                                   | Added with the phone app                          |
| **Your own trying**   | What a real person feels: is it clear, is it fast, is it right for the restaurant                                     | You, using these guides                           |

All automatic tests run on every pull request in GitHub (the "Lint, typecheck and build" check), and a pull request cannot be merged while they fail. To run them yourself: `pnpm test`.

So the guides focus on what only a person can judge. Where a guide says "tested automatically", you can skip retesting that part.

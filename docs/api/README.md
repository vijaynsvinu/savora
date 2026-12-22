# API request files

Every server pull request adds or updates `docs/api/<module>.http` with a working example call for each new endpoint, so the change can be tried by hand.

## How to use them

1. Install the **REST Client** extension in VS Code (`humao.rest-client`), or open the file in JetBrains, which reads `.http` files as they are.
2. Start the server with `pnpm dev`.
3. Click **Send Request** above a call.

## The convention

- One file per module: `health.http`, `auth.http`, `menu.http`, and so on.
- Put the base address and the tokens at the top of the file as variables, never a real password or token.
- Each call has a `###` title line saying what it does, then an example body that works against a fresh database with the seed data.
- Show the error calls too (wrong PIN, no permission), so the error body `{ error: { code, message } }` is easy to see.
- Money in paise, quantities in thousandths, times in UTC, as everywhere else.

# Testing (Vitest)

Server tests run against a **real temporary SQLite database** with every migration applied, not mocks. That is what proves the transactions, the conditional updates, the CHECKs and the "two at once" rules. Each test file gets its own database, so files run in parallel.

## Helpers (apps/server/tests/helpers/)

| Helper                                                    | Gives you                                                                                                                                           |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createTestDb()`                                          | `{ db, url, cleanup }`: a fresh database in a temp folder, migrations applied                                                                       |
| `createTestApp(db)`                                       | the real Express app with `testEnv` (a fixed test JWT secret)                                                                                       |
| `startTestServer(app)`                                    | `{ baseUrl, close }` on a free port; call it with `fetch`                                                                                           |
| `readErrorBody(response)`                                 | the answer read as `TApiErrorBody`                                                                                                                  |
| `createBranch`, `createStaff`, `createDevice` (`seed.ts`) | rows to test with; `createStaff` takes permissions and an optional account, `createDevice` returns its secret and the `IRequestDevice` for services |

## What to test

| What                   | How                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| Each route             | `fetch` against `startTestServer`: the happy path, 400, 401 without sign-in, 403 without the permission |
| Each rule in a service | call the service function directly with the test `db` and a fixed `now`                                 |
| "Two at once" rules    | `Promise.all` of the same call, then check what was saved (one row, one number, one lock)               |
| Failures roll back     | make the change fail half way, then check nothing was saved (no audit row, no event, no number)         |
| lib helpers            | `tests/lib/<helper>.test.ts`                                                                            |
| Pure helpers in shared | `packages/shared/tests/`, plain `expect`                                                                |

Every "Done when" line in the spec becomes a test, and a test for a rule in `docs/rules/` puts the rule id in its name.

## Rules

- One file per module or helper: `tests/modules/settings.test.ts`, `tests/lib/clientRequests.test.ts`.
- `beforeAll` makes the database and server, `afterAll` closes them. Make fresh rows per test (a new person, a new device) so tests don't depend on each other's counters.
- Names say the situation and the result: `'lock its PIN pad for 15 minutes, even for another name with the right PIN'`, `'answers a resend with the saved answer and writes nothing (PM-01)'`.
- Assert thrown errors by status and code: `await expect(fn()).rejects.toMatchObject({ statusCode: 409, code: 'setting.changed_elsewhere' })`.
- Also assert what must **not** happen: no second row, the work not called, nothing saved after a failure.
- Time: pass a fixed `now` to the service instead of faking the clock.
- `vi.spyOn` only to count calls to a slow or outside step (like `verifySecret`), and restore it.
- No real network. `setEventEmitter` lets a test catch the live events a change sends.

## Example: a route test

```ts
it('refuses a wrong PIN with 401 and the shared error body', async () => {
  const staff = await createStaff(testDb.db, { branchId });
  const response = await post('/auth/pin', { staffId: staff.id, pin: '0000' });

  expect(response.status).toBe(401);
  expect((await readErrorBody(response)).error.code).toBe('auth.invalid_pin');
});
```

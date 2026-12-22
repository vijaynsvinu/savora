# Testing (Vitest)

The source repo tests Services and Controllers with `vi.spyOn`. Keep that, with these changes: services throw now, so tests assert on thrown `AppError`s instead of comparing returned envelopes.

Full example: [../code/src/tests/Task/TaskService.test.ts](../code/src/tests/Task/TaskService.test.ts).

## What to test

| Layer                  | Test?                                          | How                                                           |
| ---------------------- | ---------------------------------------------- | ------------------------------------------------------------- |
| **Service**            | **Yes, always.** Happy path + every `AppError` | `vi.spyOn(repo, "findX").mockResolvedValue(...)`, no database |
| **Controller / route** | One happy path and one `400` per endpoint      | `supertest` against `app` from `app.ts`, mock the **service** |
| **Repo**               | Only complex queries                           | Against a test database, not mocks                            |
| **Helper functions**   | Yes, pure and cheap                            | plain `expect`                                                |

## Rules

- Files go in `src/tests/<Feature>/<Feature>Service.test.ts`.
- Test names say the **situation and the result**: `"email already registered, throws 409 and never inserts"`.
- Assert on the thrown error: `await expect(fn()).rejects.toMatchObject({ statusCode: 409 })`.
- Also assert what must **not** happen (`expect(insertSpy).not.toHaveBeenCalled()`).
- Build test data with a small `buildX(overrides)` function at the top, not copy-pasted objects in every test (the source repeats the same `user` in each test).
- `afterEach(() => vi.restoreAllMocks())`.
- No real network, database or Redis in unit tests. Mock `utils/redis.js` where a repo imports it.

## Controller test with supertest

```ts
import request from 'supertest';
import { app } from '../../app.js';
import * as taskService from '../../Task/TaskService.js';

test('POST /tasks with an empty title returns 400', async () => {
  const response = await request(app)
    .post('/tasks')
    .set('Authorization', `Bearer ${buildTestToken()}`)
    .send({ title: '' });

  expect(response.status).toBe(400);
  expect(response.body.data).toBeNull();
});
```

`buildTestToken()` signs a JWT with the test `JWT_SECRET` (set it in `vitest.config.ts` `test.env`).

# Error Handling (API)

**Principle: expected failures are thrown as `AppError` by the service, unexpected failures are left alone, and one handler converts both into responses.** This replaces the source repo's pattern of try/catch in the controller, the service _and_ the repo, each returning its own `{ statusCode, ... }`.

## The three kinds of failure

| Kind                          | Example                                                 | Who creates it                            | Result                                    |
| ----------------------------- | ------------------------------------------------------- | ----------------------------------------- | ----------------------------------------- |
| **Bad input**                 | missing `email`, password too short                     | Zod `.parse()` in the controller          | `400`, field messages                     |
| **Expected business failure** | email already registered, task not found, not the owner | Service: `throw new AppError(409, "...")` | that status + that message                |
| **Unexpected**                | database down, a bug (`undefined.x`)                    | nobody, it just throws                    | `500`, generic message, full error logged |

Express 5 sends a rejected promise from an async handler to the error handler automatically. No `asyncHandler` wrapper and no `try/catch` is needed.

## What each layer does

```ts
// Repo: no try/catch. A failed query throws.
export const findUserByEmail = async (email: string) => {
  return prisma.user.findUnique({ where: { email } });
};

// Service: throws for expected failures
export const signUpUser = async (body: TSignUpBody) => {
  const existingUser = await authRepo.findUserByEmail(body.email);

  if (existingUser)
    throw new AppError(409, 'An account with this email already exists.');

  return authRepo.insertUser(body);
};

// Controller: parse, call, send. A throw goes to errorHandler.
export const signUp = async (req: Request, res: Response) => {
  const body = SignUpSchema.parse(req.body);

  const user = await authService.signUpUser(body);

  res.status(201).json({ message: 'Account created.', data: user });
};
```

## When a try/catch IS right

Only when you do something useful with the error, otherwise let it rise:

```ts
// Turn a known database error into a clear client error
try {
    return await prisma.user.create({ data });
} catch (error: any) {
    if (error.code === "P2002") throw new AppError(409, "Email already exists.");  // unique constraint
    throw error;   // everything else is unexpected, rethrow it
}

// Best-effort work that must not fail the request (e.g. a notification)
try {
    await sendWelcomeEmail(user.email);
} catch (error) {
    console.error("Error in sendWelcomeEmail", error);   // log and continue
}

// Cleanup that must always run
try { ... } finally { await release(); }
```

A race-safe duplicate check is the Prisma `P2002` catch above. The "find then insert" check alone can still fail if two requests arrive together.

## Logging

- Log unexpected errors in **one** place (`errorHandler`) with the stack. Don't also log in the layers below, or you get the same error five times (the source repo logs `"Error in signupUser"` from five different files).
- Never log request bodies, passwords, tokens or full user records.
- Use a request id and a logger (`pino`) once the app has more than one instance. Until then `console.error` is fine.

## Messages

- The `AppError` message is shown to users: plain, specific, no internals. `"Task not found."`, not `"prisma.task.findUnique returned null"`.
- Don't reveal whether an email exists on sign-in. Use `"Invalid email or password."` for both cases.
- Sentences end with a full stop.

## Don'ts

- ❌ `try { ... } catch (e) { console.error(e); return null; }` in a repo. The caller can't tell "not found" from "database down".
- ❌ `catch (e) { throw e }` or `catch (e) { throw new Error(e.message) }`. Pointless, and the second loses the stack.
- ❌ `res.status(404)` for bad input. It's `400`.
- ❌ `throw "text"`. Always `AppError` or `Error`.
- ❌ Returning `{ statusCode, status, data, statusText }` from services.
- ❌ Sending `error.message` of an unknown error to the client.
- ❌ Process-level `uncaughtException` handlers that keep the process alive. Let it crash and restart (Docker/PM2).

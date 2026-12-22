# API code templates

A complete, working shape of a Vijay-style API. **Not compiled** by the project, copy and rename.

```text
code/
├── package.json.example, tsconfig.json
├── prisma/schema.prisma.example     # the Task model + public-select note
└── src/
    ├── index.ts                     # start, connect, shutdown
    ├── app.ts                       # build the app, mount routes, error handler last
    ├── config/env.ts                # validated env, no fallback secrets
    ├── middleware/authenticate.ts
    ├── middleware/errorHandler.ts
    ├── utils/AppError.ts
    ├── utils/prisma.ts
    ├── utils/helperfunctions.ts
    ├── Task/TaskRoute.ts            # the five-file feature pattern
    ├── Task/TaskController.ts
    ├── Task/TaskService.ts
    ├── Task/TaskRepo.ts
    ├── Task/TaskSchema.ts
    └── tests/Task/TaskService.test.ts
```

To add a feature: copy `Task/`, rename, edit schema -> repo -> service -> controller -> route, add `app.use(...)` in `app.ts`, copy the test.

# Test report

Output of `npm run test:coverage -w backend` and `npm run test:coverage -w frontend`, run on 2026-12-13
on Node 24.19.0 with the backend tests against PostgreSQL 17 in Docker. ANSI colours removed and the local checkout path shown as `<repo>`; otherwise unedited.

```text

> test:coverage
> vitest run --coverage


 RUN  v5.1.2 <repo>/backend
      Coverage enabled with v8

npm warn allow-scripts .npmrc allow-scripts setting is being ignored because --allow-scripts was passed on the command line
Loaded Prisma config from prisma.config.ts.

Prisma schema loaded from prisma\schema.prisma.
Datasource "db": PostgreSQL database "ticketing_test", schema "public" at "localhost:5433"

3 migrations found in prisma/migrations


No pending migrations to apply.

 Test Files  18 passed (18)
      Tests  224 passed (224)
   Start at  18:51:43
   Duration  59.78s (import 50%, tests 45%, worker 3%, transform 1%)

    Isolate  18 workers spawned · ~396ms startup each (spawn + environment, per file)
             at least ~6.72s faster with isolate: false — reuses workers across files instead of one per file

 % Coverage report from v8
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |   98.11 |    95.04 |     100 |   97.87 |
 ...ttp/middleware |      96 |    94.11 |     100 |   95.65 |
  error-handler.ts |   81.81 |    81.81 |     100 |   81.81 | 32-33
 src/modules/auth  |   98.18 |    91.66 |     100 |   98.03 |
  auth.service.ts  |   94.11 |     87.5 |     100 |   93.75 | 42
 ...modules/events |   96.93 |     92.5 |     100 |   96.38 |
  ...ts.service.ts |   93.61 |    88.46 |     100 |   91.42 | 60,72,97
-------------------|---------|----------|---------|---------|-------------------

=============================== Coverage summary ===============================
Statements   : 98.11% ( 312/318 )
Branches     : 95.04% ( 115/121 )
Functions    : 100% ( 97/97 )
Lines        : 97.87% ( 276/282 )
================================================================================

> test:coverage
> vitest run --coverage


 RUN  v5.1.2 <repo>/frontend
      Coverage enabled with v8


 Test Files  5 passed (5)
      Tests  41 passed (41)
   Start at  18:52:47
   Duration  11.33s (environment 50%, tests 27%, setup 13%, import 6%, transform 2%, worker 1%)

 % Coverage report from v8
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |      94 |    89.47 |   94.15 |    93.9 |
 src/api           |   98.07 |    92.85 |   96.15 |     100 |
  client.ts        |   96.55 |    92.85 |      80 |     100 | 66-67
 src/auth          |   93.33 |    92.85 |     100 |   96.42 |
  AuthContext.tsx  |   93.33 |    92.85 |     100 |   96.42 | 18
 src/components    |   90.51 |    86.45 |   95.12 |   89.71 |
  ...ingDialog.tsx |      90 |    91.66 |   66.66 |   89.47 | 94-105
  Dialog.tsx       |   67.85 |    31.25 |     100 |   65.38 | 33-41
  ui.tsx           |     100 |    96.55 |     100 |     100 | 120
 src/lib           |     100 |       90 |     100 |     100 |
  errors.ts        |     100 |       50 |     100 |     100 | 5
 src/pages         |   93.67 |    91.11 |   89.83 |   93.28 |
  ...ventsPage.tsx |    84.9 |     87.5 |   77.27 |    84.9 | ...13,220,229-234
  EventsPage.tsx   |     100 |    96.87 |     100 |     100 | 35
  ...kingsPage.tsx |   94.11 |    88.46 |    92.3 |   93.54 | 78,135
  RegisterPage.tsx |     100 |    66.66 |     100 |     100 | 43
 src/test          |     100 |    86.36 |     100 |     100 |
  mock-api.ts      |     100 |       80 |     100 |     100 | 23,31-35
-------------------|---------|----------|---------|---------|-------------------

=============================== Coverage summary ===============================
Statements   : 94% ( 376/400 )
Branches     : 89.47% ( 238/266 )
Functions    : 94.15% ( 145/154 )
Lines        : 93.9% ( 339/361 )
================================================================================
```

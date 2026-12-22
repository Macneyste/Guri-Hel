# Progress

Newest milestone first. "Passed" means the command was run and its result was seen.

## M1: design system (in progress)

Started: color tokens, Somali and English texts, and the first components. They are not connected to a page or checked for accessibility yet.

**Next task:** connect Tailwind, fonts and i18next, then build the `/ui-kit` route.

## M0: foundation (gate passed on 22 December 2026)

What works:

- Workspaces for client, server and shared contracts, in strict TypeScript.
- The server checks its settings and refuses unsafe production ones.
- MongoDB connection, live and ready checks, safe error format, redacted logs, security headers and graceful shutdown.
- A first page that shows the real server and database state.
- `npm run db:up` starts a replica set with an installed `mongod`.

Checked in a fresh clone on Windows 11 with Node 26:

| Command                                                     | Result                                                                                |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `npm ci`                                                    | 437 packages installed                                                                |
| `npm run format:check`, `npm run lint`, `npm run typecheck` | Passed                                                                                |
| `npm test`                                                  | 30 tests passed, using a real local MongoDB 8.0 replica set                           |
| `npm run build`                                             | Passed                                                                                |
| Production server                                           | Ready check 200, unknown API path returned JSON 404, page address returned the client |
| Production server without settings                          | Refused to start and listed the missing names                                         |
| `npm audit --omit=dev --audit-level=high`                   | 0 vulnerabilities (run in the working folder)                                         |

Known gaps:

- `compose.yaml` was not tested on the development machine, because Docker is not installed there. CI uses it on Linux.
- Graceful shutdown is tested by calling it directly. Windows does not deliver `SIGTERM`, so the signal itself was not tested.
- ESLint 9 no longer gets updates. It stays until `eslint-plugin-jsx-a11y` accepts ESLint 10.
- Secret scan, static security analysis and browser tests are not in CI yet.

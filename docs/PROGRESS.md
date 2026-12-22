# Progress

Newest milestone first. "Passed" means the command was run and its result was seen.

## M1: design system (gate passed on 22 December 2026)

What works: color tokens in both themes, self-hosted fonts, Somali and English, a responsive shell, settings for language and theme, all primitive components from the brief, and a development-only `/ui-kit` page.

| Check                                      | Result                                                            |
| ------------------------------------------ | ----------------------------------------------------------------- |
| `npm run test:e2e`                         | 23 browser tests passed in Chromium                               |
| Accessibility scan (axe, WCAG 2.2 AA tags) | No violations on every page and an open dialog, in light and dark |
| Widths 360, 390, 768, 1280 and 1440px      | No sideways scrolling                                             |
| Translations                               | Same keys in both languages, and every error code is covered      |
| `npm run build`                            | Passed; the bundle scan found no secrets, source maps or UI kit   |

Known gaps:

- The scan finds only what software can detect. No person has tested with a screen reader yet.
- Domain components, such as price pins and property cards, come with their features in M2.
- The Somali texts need a review by a native speaker.

**Next task:** M2, starting with the shared property contracts and the database models.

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
- Secret scan and static security analysis are not in CI yet.

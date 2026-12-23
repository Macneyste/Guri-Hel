# Progress

Newest milestone first. "Passed" means the command was run and its result was seen.

## M3: accounts and security (server ready, website pages in progress)

What works on the server:

- Registration, sign-in, sign-out, email verification, password reset and change, session list.
- Cookies with CSRF protection for the website, and separate token routes for the phone app (`docs/FLUTTER_API.md`).
- A second sign-in step with an authenticator app and recovery codes, required for staff.
- Five roles, an access policy on every route, account management for staff, and an audit log.
- `npm run demo:accounts` and `npm run admin:create`.

Checked on 23 December 2026: 166 tests passed. They include the role matrix, refresh token reuse, CSRF and the second step. All five demo accounts signed in, refreshed and signed out on the running server.

Not done: the website pages for all of this, sending through a real mail server, `admin:create` with a real terminal, and the gaps listed in `docs/SECURITY.md`.

## M2: discovery (in progress)

What works: the site opens in Mogadishu with a real, labelled OpenStreetMap map, its 20 districts and 83 public demo listings. Thirteen more cities can be chosen. List, filters, sorting, paging, city counts, listing details, map pins, preview and "search this area" work. A guest finds GH-000130 in the browser through Garoowe, Kiro, Guri.

| Check                     | Result                                                               |
| ------------------------- | -------------------------------------------------------------------- |
| `npm test`                | 103 tests passed, including the location leak scan and hostile input |
| Browser tests             | All 40 pass, with a stand-in for the map service                     |
| List and map totals       | Equal for 9 different searches, through the API                      |
| First JavaScript download | 192 KB compressed, target 250 KB                                     |

Still missing before the gate:

- A satellite view, which needs a provider with suitable terms.
- An automated check of the production security policy in the browser. It was checked by hand on 22 December 2026 with the live map: no violations.
- District places for Gubadley, Daarusalaam and Garasbaaley, which OpenStreetMap does not have.
- On phones the map opens with a button under the filters. The full-screen phone map with the floating search is not built. Neither are the tablet drawer, drawing an area and hover shared between list and map.
- Filters for amenities, neighborhood, verified agents, recent, radius and polygon, plus sorting by nearest and text suggestions. Words, living rooms, kitchens and floor area work.
- Demo agents, owners, customers and projects. Their models come in M3 to M7.
- Photos and the floor plan of GH-000130, which come with uploads in M4.

**Next task:** the full-screen phone map, then amenities and nearby search.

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

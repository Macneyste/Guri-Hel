# Plan

The full brief is [MASTER_PROMPT.md](MASTER_PROMPT.md). Work goes through its milestones in order, and each gate must pass before the next one starts. Real status lives in [PROGRESS.md](PROGRESS.md).

| Milestone | Builds                                                                        | Gate                                                                                       |
| --------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| M0        | Workspaces, TypeScript, lint, CI, environment, database, errors, logs, health | Fresh clone installs, builds and passes the CI commands; unknown API path returns JSON 404 |
| M1        | Tokens, components, `/ui-kit`, responsive shell, Somali and English           | Accessibility scan clean in both themes; both languages complete                           |
| M2        | Models, indexes, seed, contracts, map, list, filters, preview, details        | A guest finds GH-000130 through Garoowe, Kiro, Guri; map and list totals match             |
| M3        | Registration, sessions, CSRF, MFA, roles, policies, rate limits, audit log    | Authorization matrix, token reuse, CSRF and MFA tests pass                                 |
| M4        | Uploads, publishing wizard, lifecycle, moderation, owner dashboard            | Draft to rejected to published to rented works in the browser; metadata removal proven     |
| M5        | Location privacy, floor plans, directions, contact, WhatsApp, sharing         | The private-location leak scan finds nothing                                               |
| M6        | Availability, appointments, notifications, sockets                            | 20 concurrent requests make exactly one reservation                                        |
| M7        | Favorites merge, saved searches, comparison, reviews, projects, reports       | Ownership and eligibility tests pass                                                       |
| M8        | Admin area, analytics, exports, settings                                      | Every admin action is permission-checked and audited                                       |
| M9        | PWA, performance, security review, production build, documentation            | Every check in section 16 of the brief is run and recorded                                 |

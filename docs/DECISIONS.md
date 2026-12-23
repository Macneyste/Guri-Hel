# Decisions

Newest last. Each entry says what was chosen and why.

## 1. Commits go straight to `main` in small steps

The owner follows the build live on GitHub and asked for many small, real commits under their own name only. Commits therefore carry no co-author lines. This also gives the authorization that section 0.7 of the brief requires before pushing to a remote.

## 2. Node 24 is the target, newer versions are allowed

CI and `.nvmrc` use Node 24 LTS. The development machine has Node 26, so `engines` accepts `>=24` instead of blocking it.

## 3. The local database uses port 27018

MongoDB must run as a replica set, because transactions need one. A standalone MongoDB is often already installed on the default port 27017, so the project uses 27018 and never touches the other server.

## 4. `npm run db:up` works without Docker

It uses Docker when available and otherwise starts an installed `mongod`. Data is stored in `~/.gurihel/mongodb`, outside the project, because a cloud-synced folder can corrupt live database files.

## 5. Shared code is read as source in development

`@gurihel/shared` exports TypeScript source under the `gurihel-source` condition and compiled files otherwise. Development needs no build step, and production runs plain JavaScript.

## 6. Missing development secrets are generated for one run

The server starts with no `.env` file, but sessions then end at each restart. `npm run env:init` writes permanent development secrets. Production refuses to start without real ones.

## 7. Native controls come before Radix

The brief suggests Radix primitives. The browser already provides a modal dialog with focus trapping, radio groups, checkboxes and a select with a familiar picker on phones. Using them keeps the download small for slow connections. Tabs and the combobox follow the ARIA patterns and have keyboard tests. Radix stays an option if a later component needs behaviour that the browser lacks.

## 8. A tab appears only when its page works

The brief defines five tabs. Showing them all now would lead to empty pages, so each one is added in the milestone that builds it.

## 9. NODE_ENV stays out of .env

Vite reads `NODE_ENV` from `.env` and then builds the client in development mode, which shipped the UI kit and a larger bundle. The build now stops in that case, and a script scans every build for secrets and source maps.

## 10. One lint rule is off for Mongoose modules

`no-unsafe-class-instance-assignment` reports every schema option and filter, because Mongoose types plain objects as class instances although its API takes literals. The rule stays on everywhere else.

## 11. Text search matches whole words

MongoDB has no Somali stemmer, so the text index uses no language. Partial words and suggestions are still to be built.

## 12. Categories live in shared code for now

The brief wants admins to manage categories and amenities. Until the admin area in M8, categories are a fixed list, which keeps search strict and simple.

## 13. OpenFreeMap and MapLibre replace Mapbox

The brief names Mapbox, which needs an account and a token. The owner asked for a real map now, so the map uses MapLibre GL with OpenFreeMap tiles made from OpenStreetMap data. It needs no key and allows commercial use. The credit line on the map is required. The service promises no uptime, so the list works without it, and `MapCanvas.tsx` is the only file to change for another provider. There is no satellite view, because no free source with suitable terms was chosen yet.

## 14. Mogadishu is the launch city

An address without a city opens Mogadishu, and `city=all` means the whole country. Another city needs one entry in `seed-data.ts`. District centers come from OpenStreetMap. It does not have Gubadley, Daarusalaam and Garasbaaley yet, so these three can be chosen but have no label or demo listings.

## 15. The phone app signs in through its own routes

The brief keeps bearer tokens off until the mobile phase, which the owner started on 2026-12-23. `/auth/mobile` returns tokens and refuses any request with a browser header. A website session cannot be used as an app session, or the other way round. Production needs `MOBILE_AUTH_ENABLED=true`.

## 16. People may register as a customer or an owner

Every listing is reviewed before it is published, so an owner account gives no public power by itself. Agent and staff roles come only from a super admin.

## 17. Argon2id comes from Node

Node 24.7 and later include it, so no native package is needed. The settings are 32 MiB, two passes and one lane, above the minimum in the brief.

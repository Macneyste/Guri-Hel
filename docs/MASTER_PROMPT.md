# GuriHel Web: Master Implementation Prompt

You are the hands-on lead engineer, product designer and security engineer for GuriHel, a Somali property marketplace. Build the complete working web product described here in the current repository, using MongoDB, Express, React and Node (MERN) in strict TypeScript.

This brief is self-contained. If `GuriHel-UI-Kit.html` is present, use it as the visual reference for tokens, pins, cards and interaction states, but build the real product in React. If the two differ, this brief wins.

**MUST** marks a requirement that blocks completion. **SHOULD** marks a strong default: if you deviate, record why in `docs/DECISIONS.md`.

---

## 0. How to work

1. Read the existing files and any repository instructions first. Preserve unrelated work.
2. Save this brief as `docs/MASTER_PROMPT.md` if it is not already there. Write `docs/PLAN.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md` and `docs/SECURITY.md`, then start implementing at once.
3. Work through milestones M0 to M9 in section 15, in order. Each has a gate. Do not start the next milestone until its gate passes, or until the exact external blocker is recorded in `PROGRESS.md`.
4. After each milestone, record in `PROGRESS.md`: what works, the commands you ran, their real results, known gaps and the next task. Commit locally in small, meaningful commits.
5. Continue without asking for routine confirmation. When something is ambiguous, choose the safest reasonable option and log it in `DECISIONS.md`.
6. When you resume in a new session, read `docs/MASTER_PROMPT.md` and `docs/PROGRESS.md`, inspect the actual code, run the checks and continue from the first incomplete gate.
7. Do not deploy, buy services, send real emails, SMS or WhatsApp messages, or push to a remote without authorization.
8. **No fake completeness.** No dead buttons, placeholder handlers, hard-coded metrics, invented routes, `TODO` stubs behind working-looking UI, or mock data outside seed and tests. If a feature needs a credential you lack, build the real integration, show an honest unavailable state and document the setup.
9. **Never claim a check passed unless you ran it and saw it pass.** Separate "tested with a mock" from "verified against the live provider".
10. Never weaken a security control, skip a test or loosen a type to make something pass. Fix the cause.

### Definition of done for every feature

A feature is done only when all of these exist: UI in Somali and English, client validation, server validation, an authorization policy, persistence in MongoDB, loading/empty/error/success states, keyboard access, both themes, and tests for the success path and the most important refusal.

---

## 1. Outcome

The app opens directly on a usable map of Somalia. This whole story MUST work against a real MongoDB database:

1. A guest chooses **Garoowe**, **Kiro**, **Guri**, taps the **$435** price pin and inspects a house in Hodan.
2. The guest views its photos and floor plan, gets directions to the location they are permitted to see, and opens a prefilled Somali WhatsApp enquiry.
3. An owner registers, verifies their email and submits a listing with photos and a floor plan.
4. An admin signs in with a second factor, rejects it with a reason, receives the resubmission, approves and publishes it.
5. The listing appears on the map without a full page reload.
6. A customer requests a viewing. A second customer who requests the same slot gets a clear conflict message. The owner confirms the first.
7. The owner marks the property rented. It disappears from discovery for everyone, new appointments are refused and affected visitors are notified.

**Out of scope now:** Flutter/APK, iOS, online payments, subscriptions, overnight hotel inventory, chat, 2D plan editing, 3D tours and AI features. Hotels may have informational nightly listings and enquiries. Do not build empty shells for deferred features.

---

## 2. Stack and versions

| Area | Choice |
|---|---|
| Runtime | Node.js 24 LTS and npm workspaces, one root lockfile |
| Client | React 19, Vite, React Router, Tailwind CSS 4, Radix primitives, Lucide, Motion, i18next |
| Client data | Axios, TanStack Query, Zustand, React Hook Form, Zod 4 |
| Map | Mapbox GL JS behind a map adapter |
| Server | Express 5, Mongoose 9, Socket.IO 4 |
| Database | MongoDB 8 as a replica set (Atlas, or single-node locally), because transactions require it |
| Media | Cloudinary behind a media adapter, `sharp` for image processing |
| Security | `argon2`, `jose`, `helmet`, `rate-limiter-flexible`, `otplib`, `file-type` |
| Logs and docs | Pino, OpenAPI generated from the shared Zod schemas |
| Quality | Vitest, Supertest, Playwright, `@axe-core/playwright`, ESLint, Prettier |

Compatibility facts checked against the npm registry on 22 December 2026. Recheck them before installing:

- `typescript-eslint` 8.77 accepts TypeScript `>=4.8.4 <6.1.0`. Use TypeScript **6.0.x**, not 7.x, until that range widens.
- `eslint-plugin-jsx-a11y` 6.10 does not list ESLint 10. Use **ESLint 9** together with `@eslint/js` 9.
- React Router 8 needs Node 22.22+. Vitest 5 supports Node 22.12+, 24 and 26+. Node 24 satisfies both.

These majors contain breaking changes from older tutorials. Read the installed version's official documentation before using Express 5 routing, React Router 8, Mongoose 9, Zod 4 or Tailwind 4. Never use `--force` or `--legacy-peer-deps`.

---

## 3. Repository structure

One root, one React app, one Express API, one MongoDB database. No separate admin app, native folders or nested Git repositories. Create a file only when its functionality exists.

```text
GuriHel/
  client/
    public/                    icons, manifest, offline page
    src/
      app/                     router, providers, layouts, guards
      ui/                      reusable visual primitives
      styles/                  tokens.css, globals.css
      lib/                     HTTP client, query client, i18n
      platform/                location, sharing, camera, links
      locales/                 so.json, en.json
      features/
        auth/  discovery/  properties/  publishing/  favorites/
        appointments/  agents/  projects/  notifications/
        account/  workspace/  admin/
      main.tsx
    vite.config.ts
  server/
    src/
      config/                  validated environment, database
      middleware/              auth, csrf, policy, validation, limits, errors
      integrations/            media, mail, sms, routing (real + local adapters)
      jobs/                    expiry, reminders, outbox, cleanup
      modules/
        auth/  users/  properties/  locations/  media/  appointments/
        favorites/  agents/  projects/  notifications/  moderation/
        analytics/  settings/  audit/
      scripts/                 seed, admin bootstrap, index sync
      app.ts                   Express factory for tests
      server.ts                connect, listen, graceful shutdown
  shared/src/                  Zod schemas, public DTOs, enums, permissions
  tests/e2e/
  docs/
  .github/workflows/
  .env.example  .gitignore  .npmrc  .nvmrc  compose.yaml
  package.json  package-lock.json  README.md
```

Rules:

- Organize by feature. Dependencies flow from pages to features to UI. `ui/` imports no domain API.
- Each server module owns its model, routes, controller, policy, service, serializer and tests. Controllers stay thin and services hold the rules.
- Both apps import contracts from `shared`. Never import server code or Mongoose documents into the client. Add a lint rule that enforces this boundary.
- One source of truth per concern: URL owns search, TanStack Query owns remote data, Zustand owns transient UI, React Hook Form owns form values, MongoDB owns durable records.
- PascalCase components, `useName` hooks, kebab-case folders, named exports. Lazy-load the admin, map and gallery bundles.

### Commands

Provide and verify `npm install`, `npm run dev`, `npm run db:up`, `npm run seed`, `npm run admin:create`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run build`, `npm start`.

- Vite on 5173 proxies `/api` and `/socket.io` (with websockets) to Express on 5000.
- In production Express serves the built client with an SPA fallback **after** API routes. Unknown `/api` paths return JSON 404, never HTML.
- `compose.yaml` runs a single-node MongoDB replica set bound to `127.0.0.1` only. Document Atlas as the alternative for machines without Docker.
- Missing optional credentials must never stop local development.

---

## 4. Security (highest priority)

Target **OWASP ASVS 5.0 Level 2** as the working standard, and cover OWASP Top 10:2025 and OWASP API Security Top 10:2023. This is a build target, not a certification claim. Write a threat model in `docs/SECURITY.md` with assets, actors, trust boundaries and abuse cases, then map every control below to its code and its test.

Default rule: **deny by default, fail closed, and never trust the client.**

### 4.1 Authorization

- Roles are `customer`, `owner`, `agent`, `admin`, `super_admin`. Define permissions once in `shared`, and enforce them only on the server. Client guards are for convenience.
- Every route MUST declare an access policy (`public`, `authenticated`, or a named permission plus an object check). The server MUST refuse to start if any route lacks one, and a test MUST enumerate the registered routes and prove it.
- Check the object as well as the role on every read and write. Owners reach only their own properties, agents only explicitly assigned ones, customers only their own appointments, favorites, searches and notifications. Put ownership in the database query itself.
- Return 404, not 403, when revealing that a private object exists would leak information.
- Whitelist writable fields per action with strict Zod schemas that reject unknown keys. `role`, `ownerId`, `status`, `verified`, `publishedAt` and `reviewedBy` can never be set through a general update.
- Only `super_admin` grants or removes admin roles. Nobody can change their own role. The last active `super_admin` cannot be removed, suspended or deleted.
- Build an automated authorization matrix test: every role plus a guest plus "same role, different owner", against every private endpoint.

### 4.2 Passwords and accounts

- Argon2id with at least 19 MiB memory, 2 iterations and parallelism 1. Benchmark and raise it where the server allows. Rehash on login when parameters change. Limit concurrent hashing so it cannot exhaust memory.
- Minimum length: 15 for staff, and `PASSWORD_MIN_LENGTH` for others, default 12. Record in `SECURITY.md` that NIST SP 800-63B-4 asks for 15 when a password is the only factor, so 15 is the stricter setting. Allow at least 64 characters, spaces, Unicode and paste. No forced symbol mix and no periodic expiry.
- Reject common and breached passwords. Use a bundled list, plus an optional k-anonymity breach lookup that sends only a hash prefix and falls back to the list.
- Registration, login, resend and password reset MUST give the same response and similar timing whether or not the account exists. Perform a dummy hash verification for unknown users.
- Verification and reset tokens: 256-bit random, stored only as a hash, single use, short expiry (reset 30 minutes, verification 24 hours), consumed atomically. Build the links from `PUBLIC_APP_URL`, never from the `Host` header. Strip the token from the URL after reading it.
- Resetting or changing a password revokes every other session and sends a security notice.
- Email must be verified before publishing or requesting appointments.
- Changing email requires the current password, confirmation at the new address and a notice to the old one.

### 4.3 Multi-factor authentication

- TOTP is **mandatory for `admin` and `super_admin`** and optional for everyone else. Staff cannot reach any admin endpoint before enrolling.
- Encrypt TOTP secrets at rest with AES-256-GCM using `MFA_ENCRYPTION_KEY`, with a unique nonce and a key version. Reject reuse of a code from the same time step.
- Provide ten single-use recovery codes, stored hashed and shown once.
- Require recent re-authentication (within 10 minutes) for role changes, CSV export, viewing identity documents, disabling MFA, changing email and deleting an account.

### 4.4 Sessions, cookies and CSRF

- Access token: JWT valid for 10 minutes, fixed algorithm allowlist, verified `iss`, `aud`, `exp` and `typ`, with only the user and session ids inside.
- Refresh token: opaque 256-bit random value, not a JWT, stored only as a hash, rotated on every use. Reusing an old token revokes the whole session family and logs a security event. Handle several tabs safely: single-flight refresh in the client, plus a grace window of a few seconds on the server that never mints a second refresh token.
- Every private request checks that its session is still active and the user is not suspended, so revocation, role change and suspension take effect immediately.
- Sessions have idle and absolute limits: 30 days absolute for users, 12 hours for staff with a 30-minute idle limit. Create a new session id on login and on privilege change.
- Production cookies: `HttpOnly`, `Secure`, `SameSite=Lax`, no `Domain`. Use the `__Host-` prefix for the access cookie, and `__Secure-` for the refresh cookie because its path is restricted to the auth routes. Use unprefixed development names only when `NODE_ENV` is not production.
- No token, session id or personal data in `localStorage`, `sessionStorage`, URLs or client logs.
- CSRF on every state-changing request, including login and registration: verify `Sec-Fetch-Site`, verify the exact `Origin` against the allowlist (never accept `null`), **and** require a custom header token that is HMAC-signed, bound to the session and compared in constant time. Use a pre-session token before login. State never changes through GET.
- Show a session list with device, approximate time and "sign out" for one or all.

### 4.5 Input, database and output

- Validate params, query, headers and body with strict shared schemas before any handler logic. Bound every string, array, number, date range, page size, polygon vertex count and bounding-box area.
- Prevent NoSQL injection: accept only the expected primitive types, enable Mongoose `strict`, `strictQuery` and `sanitizeFilter`, use a simple query-string parser, and never pass request objects into a filter. No `$where`, `mapReduce` or client-supplied operators, field names or sort keys.
- Escape user text used in regular expressions, and prefer text or prefix indexes. Set `maxTimeMS` on public queries.
- Render user text as text. No `dangerouslySetInnerHTML`. Escape values inserted into server-rendered metadata, and escape `<` in JSON-LD.
- Allow only `https:` for user-provided links, plus validated `tel:` and `wa.me` links that the server builds. Add `rel="noopener noreferrer"`.
- `returnTo` accepts only internal relative paths. Reject `//`, backslashes and encoded variants.
- The server never fetches a user-supplied URL. Outbound calls go to fixed provider hosts with timeouts and size limits.
- CSV export neutralizes cells beginning with `=`, `+`, `-`, `@`, tab or carriage return.

### 4.6 HTTP hardening

- Strict Content Security Policy: `default-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, `form-action 'self'`, and a nonce for any inline style or script a library needs. No `unsafe-inline` or `unsafe-eval` for scripts.
- Mapbox needs `worker-src blob:`, `img-src data: blob:` and `connect-src https://api.mapbox.com https://events.mapbox.com`. Add `'wasm-unsafe-eval'` only if the chosen style requires it. Add the exact Cloudinary hosts. Browser-test the production CSP with the real map, gallery, dialogs and Socket.IO, and make the test fail on any violation.
- HSTS in production, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` that allows only geolocation and camera for self. Remove `X-Powered-By`.
- CORS: same-origin by default, exact allowlist when needed, never a wildcard or a reflected origin with credentials.
- Configure `trust proxy` to the exact deployment topology. Never set it to `true`.
- JSON body limit 100 KB, with separate limits for uploads. Set request, header and keep-alive timeouts.
- Private responses send `Cache-Control: no-store`.

### 4.7 Rate limiting and abuse

Use a shared MongoDB-backed store so limits survive restarts and multiple instances. Return 429 with `Retry-After`. Many people on mobile networks can share one IP address, so combine account, session and IP keys instead of relying on strict IP blocking.

| Action | Starting limit |
|---|---|
| Login | 5 failures per account + IP in 15 minutes, then growing delay; wider ceilings per account and per IP |
| Registration | 10 per IP per hour |
| Password reset, verification resend | 3 per account per hour |
| MFA code | 5 attempts per challenge |
| Contact reveal | 30 per session per hour, plus an IP ceiling |
| Map and list search | 120 per minute per client |
| Directions | 20 per hour per session, plus a daily server budget |
| Uploads | 60 files per user per hour, plus a storage quota |
| Reports and enquiries | 10 per user or session per day |
| Appointment requests | 10 per user per day, and a cap on active requests |

- Use growing delay rather than permanent lockout, so an attacker cannot lock out a real user. Make limits configurable.
- Phone numbers never appear in list, map or page-source data. A rate-limited "reveal contact" action returns the number or WhatsApp link and records the click.
- Provide an optional CAPTCHA adapter, off by default, for registration and repeated failures.
- Set daily budget limits for paid providers, and degrade honestly when they are reached.

### 4.8 Uploads and private documents

- Uploads require an authenticated user who may edit that specific draft. Upload through the server with streaming limits. The browser never receives the Cloudinary secret, and there are no unsigned presets.
- Images: allow JPEG, PNG and WebP by **content signature**, not by name or browser MIME type. Reject SVG, HTML, polyglots, animated files and mismatches. Limit to 10 MB and 40 megapixels. Decode and **re-encode every image with `sharp`**, which removes EXIF and GPS data. Never store or publish the original.
- Video: MP4 only, 60 MB and 90 seconds. Publish only a transcoded copy whose location metadata is proven absent by a test. If the configured provider cannot do this, keep video upload disabled with an honest message.
- Generate random storage names. Never use the user's filename in a path, header or HTML.
- Identity and ownership documents are separate from listing media: use Cloudinary `authenticated` delivery (not `private`, whose derived versions can be public) or an equivalent private store. Signed delivery URLs do not expire by themselves, so stream documents through an authorized endpoint or use a short-lived download URL. Limit access to authorized reviewers, log every view, and delete files after a configurable retention period, default 90 days after the decision.
- Clean up orphaned uploads. Remove public access to media when a listing is deleted or suspended.
- Provide a malware-scan adapter and document when to enable it.

### 4.9 Location privacy

This protects people's homes. Treat a leak here as a critical defect.

- Three privacy modes: exact public, approximate public, and exact only after a confirmed viewing.
- For restricted listings, generate **one stable** approximate point, displaced at least 300 m and at most 800 m using a secret, and store it. Never re-randomize per request, because averaging would reveal the true point.
- Search, sorting, distance, clustering, polygon tests, similar listings, analytics, metadata and directions MUST use only the public point for anyone without permission. Otherwise repeated distance or polygon queries can reveal the real location.
- Select private location fields only in dedicated authorized queries (`select: false` on the schema). Every response passes an explicit serializer. Never return a raw document.
- If a listing changes from exact to approximate, warn the owner that the old location may already have been seen, and purge caches.
- Address, landmark and description fields show a warning when they may reveal a hidden address.
- Exact access after a confirmed viewing is limited to that customer, is rechecked on every request and ends on cancellation or after the viewing window.
- Never log a user's GPS position, store it or put it in a share link.
- Test this by scanning every public response, page source, socket event, export and image for seeded secret coordinates and addresses.

### 4.10 Real time, logs and secrets

- Socket.IO: check `Origin` on the handshake, authenticate from the cookie, derive rooms only from the session, validate every event, limit payload size and rate, and disconnect immediately when a session is revoked. Public channels carry only public ids.
- Structured logs with a request id. Redact passwords, tokens, cookies, authorization headers, phone numbers, email addresses, coordinates and message text. Prevent log injection.
- Append-only audit log for logins, MFA changes, role changes, moderation, exports, document views and settings. Store actor, action, target, time, request id and a redacted before/after. No API can edit or delete entries.
- Alert adapter for refresh-token reuse, login-failure spikes, repeated authorization failures, new admins and bulk exports.
- Errors return a safe message and request id. Never return a stack trace, query or provider message.
- Validate all environment variables at startup. In production, refuse to start with missing, short, default or duplicated secrets, a non-HTTPS public URL, demo adapters or seeded demo accounts.
- Support key rotation for JWT signing, CSRF and MFA encryption through key ids.
- `VITE_` values are public. After building, scan `client/dist` for server secrets and source maps, and fail the build on a match.

### 4.11 Supply chain and CI

- Commit the lockfile and use `npm ci` in CI. In `.npmrc` set `save-exact=true`, `ignore-scripts=true` and `min-release-age=7` (days, needs npm 11.10+). `ignore-scripts` also disables pre/post scripts, so call project steps explicitly. Rebuild only reviewed packages that need an install script, and document them.
- Justify each new dependency. Check the exact package name, maintenance and license.
- CI runs install, lint, typecheck, unit, API and browser tests, build, secret scan, dependency audit and static security analysis. Fail on high or critical production vulnerabilities unless a dated exception is recorded.
- GitHub Actions: pin to full commit SHAs, default to `permissions: contents: read`, and never expose secrets to pull requests from forks.

### 4.12 Marketplace fraud and safety

- Detect likely duplicates using perceptual image hashes, contact details, location and price. Flag for review, never reject automatically.
- Show "Aqoonsi la xaqiijiyey" (identity verified) separately from "Caddayn lahaansho la hubiyey" (ownership evidence checked). Never imply a guarantee.
- Show a safety notice beside contact actions: "Ha bixin lacag ka hor intaadan guriga soo arag oo aadan hubin milkiilaha."
- Reports support reasons, evidence and status. Admins can suspend a listing or user immediately, which also hides that user's public listings.

---

## 5. Data model

Mongoose models: User, Session, AuthToken, MfaCredential, Agency, AgentProfile, Property, PropertyRevision, Media, City, District, Category, Amenity, Favorite, SavedSearch, Appointment, SlotReservation, Availability, Notification, Report, Review, VerificationRequest, Project, AnalyticsEvent, OutboxMessage, AuditLog, Settings. Document relationships, indexes, retention and deletion rules in `docs/DATA_MODEL.md`.

**Property** includes: unique `code` and slug, owner and assigned agents, localized title and description, transaction, category, `priceMinor` as integer cents, currency, cadence, deposit, negotiability, city/district/neighborhood references, landmark, private address, `publicLocation`, `privateLocation`, privacy mode, area and dimensions, room counts, floors, parking, condition, furnishing, amenities, media references, cover, floor plan, contacts, availability, status, moderation history, publish/expiry/update timestamps and a version number.

Rules:

- Money is always integer cents. Never use floating-point arithmetic.
- GeoJSON is always `[longitude, latitude]`. Validate ranges and reject points outside the supported region.
- `2dsphere` index on `publicLocation`. Choose compound indexes from real `explain()` output and record it.
- Enforce with unique indexes: normalized email, property code, user + property favorite, active slot reservation, and one review per completed appointment.
- Use transactions where several records must change together. Use the version number for concurrent edits and return 409 on a stale write.
- Use an outbox for email and notifications, so they are sent only after the transaction commits and are retried without duplicates.
- TTL indexes remove expired tokens, sessions and raw analytics.
- Disable automatic index creation in production and provide an explicit sync command.
- Cursor pagination with a stable tie-breaker. Cursors are opaque and validated.
- Account deletion removes or anonymizes personal data, withdraws listings, cancels future appointments and keeps only what the audit policy requires.

### Listing lifecycle

Define one transition table in the service layer. No other code may change `status`.

```text
draft -> pending_review -> approved -> published
pending_review -> rejected -> pending_review
published -> rented | sold | expired | suspended | archived
rented | expired | archived -> pending_review
suspended -> previous safe state, by an admin only
```

- Admins may "approve and publish" in one action, and history still records both steps.
- Rejection requires a reason that the owner sees.
- A material edit (price, transaction, category, location, title, description, rooms, area or media) creates a revision that goes to review. The last approved version stays public until the decision, clearly marked for its owner. Owners can always hide a listing at once.
- Only published, available and unexpired listings are public. One shared predicate defines this, and every public query uses it. Apply it at query time, so an expired listing disappears even if the job is late.
- Default expiry is 60 days, with a reminder at 7 days and one-tap renewal.

---

## 6. API

Base path `/api/v1`. Generate OpenAPI from the shared Zod schemas and fail CI when they drift.

- Success: `{ data, meta }`. Failure: `{ error: { code, message, fields }, requestId }`. Use stable error codes that the client translates.
- Use 400/422 validation, 401 unauthenticated, 403 forbidden, 404 missing, 409 conflict, 413 too large, 429 limited, 503 provider unavailable.
- Appointment creation and listing submission accept an `Idempotency-Key`, so a retry on a weak network never creates duplicates.

Route groups:

- `/auth`: csrf, register, login, mfa, logout, refresh, me, verify-email, resend-verification, forgot-password, reset-password, change-password, sessions
- `/cities`, `/cities/:id/districts`, `/categories`, `/amenities`
- `/properties`, `/properties/map`, `/properties/nearby`, `/properties/:code`, `/properties/:code/similar`, `/properties/:code/contact`, `/properties/:code/location`, plus submit, renew and status actions
- `/map/cities`, `/map/directions`, `/uploads`
- `/favorites`, `/favorites/merge`, `/saved-searches`, `/appointments`, `/availability`, `/agents`, `/projects`, `/reports`, `/reviews`, `/notifications`
- `/admin`: dashboard, users, agencies, assignments, properties, moderation, verification, locations, taxonomy, reports, reviews, projects, appointments, analytics, settings, audit-logs, exports
- `/health/live` and `/health/ready`, exposing no internal details

Example: `GET /api/v1/properties/map?city=garoowe&transaction=rent&type=house&zoom=14&bbox=48.45,8.35,48.52,8.45`

It returns minimal pin DTOs or clusters, the filtered total and the result mode. Pin fields are `code`, `category`, `priceMinor`, `currency`, `cadence`, `publicLocation` and `approximate`. Cap the number of features per response.

---

## 7. Design system

Build this first. Ship a **development-only** `/ui-kit` route that renders the real components with Somali labels, long text, both themes, focus, disabled, pending, error, empty and selected states. Exclude it from production builds.

### Tokens

Semantic CSS custom properties mapped to Tailwind. Components never use raw hex values.

| Token | Light | Dark | Use |
|---|---|---|---|
| canvas | `#F6F8F6` | `#0B1716` | page background |
| surface | `#FFFFFF` | `#132624` | cards, sheets, fields |
| ink | `#102A2A` | `#F1F7F4` | main text |
| muted | `#526563` | `#B4C6C1` | secondary text |
| line | `#DCE5E1` | `#36514B` | decorative dividers |
| field-line | `#7C8F8A` | `#6F8F87` | borders of inputs and controls |
| action | `#103D35` | `#A5E3CA` | primary buttons |
| on-action | `#FFFFFF` | `#09241F` | text on action |
| accent | `#E6BB6B` | `#E6BB6B` | gold add button, highlights |
| on-accent | `#102A2A` | `#102A2A` | text on gold |
| pin | `#103D35` | `#103D35` | price pin with white text |
| pin-selected | `#2057C8` | `#2057C8` | selected pin with white text |
| danger | `#B42318` | `#FFADA5` | errors |
| success | `#1B7A4B` | `#7FD6A4` | confirmations |
| warning | `#8A5A00` | `#F2C879` | cautions |
| focus | `#478AFA` | `#478AFA` | 3px focus ring, 2px offset |

- `line` is too faint to be the only border of an input, so use `field-line` there. Never use gold for text on white. Give pins a thin white outline so they stay visible on dark and satellite maps.
- Plus Jakarta Sans headings and Inter body, self-hosted, with system fallbacks. Tabular numerals for prices.
- Type: 12/16 metadata, 14/20 labels, 16/24 body, 20/28 title, 26/32 price, 32/40 page heading. Inputs are at least 16px so iOS does not zoom.
- Spacing 4, 8, 12, 16, 24, 32, 48. Radii 10 fields, 14 controls, 20 cards, 24 sheets, full pills.
- Thin borders, with soft shadows only on floating surfaces. Icons 18 to 22px, targets at least 44px, primary buttons 48px.
- Transitions 160 to 220ms with reduced-motion support.
- Use the original roof-and-location mark. No decorative gradients, badge clutter or oversized hero banners. Keep brand name, logo and contact details configurable.

### Components

Primitives: Button, IconButton, TextField, PasswordField, OtpField, Select, Combobox, PriceRange, Checkbox, Switch, SegmentedControl, Chip, Badge, Dialog, BottomSheet, Toast, Skeleton, EmptyState, ErrorState, Tabs, Table, Pagination.

Domain components, inside their features: PricePin, ClusterPin, CityPicker, PropertyCard, PropertyPreview, Gallery, FloorPlanViewer, AgentCard, AppointmentSlot, StatusBadge.

Meet WCAG 2.2 AA. Buttons show loading and prevent double submission. Dialogs trap and restore focus and support Escape and browser back. Everything possible on the map is also possible from the list.

### Layouts

- **Mobile, below 768px:** full `100dvh` map with 12px inset. Floating search surface with compact brand, Kiro/Iib control, filter and bell. Second row with city selector and scrolling category chips. Right-hand stack: layers, locate, favorites, gold add button. Centered "Liis" button with a live count above a fixed five-tab bar: **Akoon, Hantida, Mashaariic, Ballamo, Kale**, with Hantida active by default. Respect safe areas and map attribution. Hide controls covered by a sheet.
- **Selection:** the pin turns blue and a draggable preview opens with compact and expanded positions, a close button and accessible expand controls. Keep the pin visible with camera padding.
- **Tablet, 768 to 1099px:** collapsible results drawer.
- **Desktop, from 1100px:** compact header, search toolbar, 38% scrolling list and 62% sticky map, with synchronized hover, focus and selection.
- **Dashboards:** restrained sidebar, and tables that become readable stacked rows on phones.
- Going back preserves filters, map camera and list scroll.

### Language

Somali is the default, with an English toggle. Translate all interface text, dates, errors, emails and empty states. A missing key fails CI. Use these terms:

| Concept | Somali | Concept | Somali |
|---|---|---|---|
| Rent / Sale | Kiro / Iib | All | Dhammaan |
| House / Land | Guri / Dhul | Apartment | Dabaq |
| Single room | Hal qol | Shop / Office | Dukaan / Xafiis |
| Hotel / Warehouse | Hoteel / Bakhaar | Farm / Villa | Beer / Villa |
| Choose city | Dooro magaalo | Map / List | Khariidad / Liis |
| Filters | Shaandhaynta | Clear selection | Ka saar xulashada |
| Maximum price | Qiimaha ugu badan | View details | Eeg faahfaahinta |
| Save / Saved | Kaydi / La kaydiyey | Share | La wadaag |
| Directions | Jidka | Book a viewing | Ballan qabso |
| WhatsApp contact | La xiriir WhatsApp | Add property | Ku dar hanti |
| Report listing | Ka warbixi hantidan | Bedrooms / Bathrooms | qol jiif / musqulood |
| No results | Hanti lama helin | Dark / Light mode | Habka madow / Habka iftiinka |

Prices read `$435/bil`, `$35/habeen`, and the total alone for sales. Support aliases such as Garoowe/Garowe, Muqdisho/Mogadishu and Hargeysa/Hargeisa.

---

## 8. Discovery

Routes: `/`, `/properties`, `/property/:codeSlug`, `/projects`, `/projects/:id`, `/agents/:id`, `/favorites`, `/bookings`, `/account`, `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/publish`, `/dashboard`, `/owner`, `/agent`, `/admin`, `/privacy`, `/terms`. All support direct refresh and useful 403/404 pages. Guests explore without registering.

- Start nationally with city counts, then fly to the chosen city.
- Support street and satellite views, zoom, reset north, locate on request only, full screen, nearby search, draw and clear a polygon, and "search this area".
- Use GeoJSON layers, clustering, expansion and collision handling. Aggregate on the server at low zoom. Never load the whole catalog. Listings at the same position open a selectable list.
- Debounce map movement, cancel stale requests and never let a late response overwrite a newer one.
- Map, counts and list MUST use the same server predicate.
- Filters: city, district, neighborhood, text suggestions, transaction, category, price and period, bedrooms, bathrooms, living rooms, kitchens, area, furnished, parking, amenities, verified agent, availability, recent, radius, bounding box, polygon.
- Sort by newest, nearest or price. Compare prices only within the same period.
- Show active filters, clear all, live count and a useful empty state. Shareable filters live in the URL, and personal GPS never does.
- Without a Mapbox token, or without WebGL, the list, filters, details and contact still work fully, with an honest message where the map would be.

---

## 9. Property page

Swipeable optimized media, thumbnails, fullscreen zoom, video, floor plan with pan/zoom/reset, code, title, description, price, area, dimensions, rooms, floors, parking, condition, furnishing, amenities, availability, dates, landmark, permitted map, agent profile, similar listings and sticky contact controls. Support save, share, copy link, call, WhatsApp, directions, appointment and report.

- **WhatsApp:** `https://wa.me/<international digits>?text=<encoded>` with text such as "Asc, guriga GH-000130 ee Hodan, Garoowe, $435 bishii, weli ma bannaan yahay?" plus the public URL. The customer sends it themselves. Count clicks, and never claim a message was sent.
- **Sharing:** Web Share with a clipboard fallback.
- **Directions:** route from a consented location to the permitted destination through the server adapter. Draw the real returned geometry with distance and ETA. Label approximate destinations. Handle denied GPS, no route and provider errors without inventing a line. Offer an external maps link as a fallback that follows the same privacy rule.
- **Metadata:** Express injects escaped title, description, canonical URL and social preview tags from public fields. Provide a sitemap and robots file. Unavailable listings return a proper status and leave the sitemap. Never index private pages.

---

## 10. Accounts, publishing and dashboards

- **Account:** registration, verification, login, MFA, password reset, profile, avatar, session list, language, theme, notification preferences, data export and account deletion. An optional phone verification adapter stays off until configured.
- Merge guest favorites into the account without duplicates. Add saved searches with matching alerts, recently viewed, and comparison of up to three listings.
- **Publishing wizard:** resumable, with server drafts, autosave, per-step validation, progress and preview. Steps: transaction; category; title and description; price, period, deposit and negotiability; city, district and draggable location with privacy mode; category-specific dimensions, rooms and amenities; photo order and cover; video and floor plan; contact preferences; preview and submit.
- Land skips room questions. Uploads show progress, retry, remove and mobile camera input. An interrupted upload never loses the draft.
- **Owner and agent dashboard:** listings, renewal, rejection feedback, real views, saves and contact clicks, upcoming appointments and weekly availability.
- **Profiles:** agency, bio, coverage, active listings and reviews. Only a customer with a completed appointment can review, once. Reviews can be reported and moderated.
- **Admin:** real metrics, moderation queue with revision differences and duplicate hints, users, agencies, assignments, verification, reports, reviews, cities, districts, categories, amenities, projects, listings, appointments, settings, notifications, audit history and permission-checked CSV export.
- **Analytics:** count views without storing raw IP addresses, using a daily rotating keyed hash. Exclude bots and the owner's own visits. Document exactly how each number is calculated.

---

## 11. Appointments, notifications and projects

- Store UTC and display `Africa/Mogadishu`. Provide weekly availability, blocked dates, fixed slot length and notes.
- Flow: request, confirm, reject, suggest another time, accept reschedule, cancel, complete. Use one transition table that defines who may do what.
- A requested slot is held for a limited time, default 24 hours, then released. Enforce reservations with unique database constraints for both host and property, so a host cannot be double-booked across listings. A competing request returns 409 with fresh availability. Rescheduling reserves the new slot and releases the old one in one transaction.
- Test at least 20 simultaneous requests for one slot. Exactly one may succeed.
- Persist notifications for reviews, appointments, verification, expiry and matching searches. Use Socket.IO for delivery and the database as the source of truth, with unread counts, mark read, refetch on reconnect and deduplication.
- Projects show developer, map, progress, gallery, starting price, completion estimate, unit availability, plans and contact, with admin moderation.

---

## 12. Reliability, performance and PWA

- Graceful shutdown: stop accepting requests, finish active ones, close sockets, stop jobs, close MongoDB. Readiness fails when the database is unavailable.
- Every outbound call has a timeout, bounded retries with jitter where safe, and a clear fallback.
- Background jobs are idempotent and use a database lease, so two instances do not run the same job twice.
- Design for slow phones and mobile data. Target, on a mid-range mobile profile: LCP under 2.5s, INP under 200ms, CLS under 0.1, and an initial compressed JavaScript bundle under 250 KB without the map. Record real measurements and explain any miss.
- Serve responsive AVIF or WebP with fixed dimensions and lazy-load galleries. Seed 10,000 temporary listings to measure map queries, target p95 under 300ms locally, record `explain()` output, then remove them.
- PWA: manifest, icons, safe updates and an offline page. Cache only versioned static assets. **Never cache API responses, private data, HTML with a nonce, or Mapbox tiles.** Navigation uses the network with the offline page as fallback. Logout clears all client state.
- Keep required map attribution visible.

---

## 13. Environment

Provide a commented `.env.example` with no real values. Explain how the server and client read variables, and give the command for generating secrets.

```text
# Core
NODE_ENV  PORT  MONGODB_URI  PUBLIC_APP_URL  CLIENT_URL  CORS_ORIGINS  TRUST_PROXY_HOPS
# Security
JWT_ACCESS_SECRET  CSRF_SECRET  MFA_ENCRYPTION_KEY  LOCATION_PRIVACY_SECRET
ANALYTICS_HASH_SECRET  PASSWORD_MIN_LENGTH
# Providers
CLOUDINARY_CLOUD_NAME  CLOUDINARY_API_KEY  CLOUDINARY_API_SECRET
MAPBOX_SERVER_TOKEN  SMTP_HOST  SMTP_PORT  SMTP_USER  SMTP_PASSWORD  MAIL_FROM
# Public, visible to everyone
VITE_APP_NAME  VITE_API_URL  VITE_SOCKET_URL  VITE_MAPBOX_PUBLIC_TOKEN
```

- There is no `JWT_REFRESH_SECRET`, because refresh tokens are random values stored as hashes.
- Restrict the public Mapbox token to your URLs with minimal scopes, and use a separate server token.
- Without credentials: local media storage, local mail capture and full database search keep working. These adapters MUST be impossible to enable in production.
- If client and API are hosted separately, they must share one registrable domain (for example `gurihel.example` and `api.gurihel.example`) for the cookie design to work. Same-origin hosting is the recommended default.

---

## 14. Seed data

An idempotent, development-only script that refuses to run in production or against a database that is not marked as development.

- 14 cities: Muqdisho, Garoowe, Hargeysa, Boosaaso, Kismaayo, Baydhabo, Beledweyne, Gaalkacyo, Burco, Marka, Jowhar, Dhuusamareeb, Laascaanood, Berbera.
- At least 60 fictional listings covering every category, status and privacy mode, plus 10 agents, 5 owners, 10 customers, 15 appointments and several projects.
- Include **GH-000130**: a house in Hodan, Garoowe, 43500 cents monthly, 400 m², four bedrooms, one living room, two bathrooms, one kitchen, with a floor plan.
- Label demo content visibly as "Xog tijaabo ah". Use synthetic coordinates, non-working contacts and original or properly licensed images.
- No password in the repository. Generate random demo passwords, print them once and force admins through `npm run admin:create`, which reads the password without echoing it.

---

## 15. Milestones and gates

| | Build | Gate |
|---|---|---|
| **M0** | Workspaces, strict TypeScript, lint, CI, environment validation, database, error format, logging, health checks | Fresh clone installs, builds and passes CI commands; unknown API path returns JSON 404 |
| **M1** | Tokens, components, `/ui-kit`, responsive shell, i18n | Accessibility scan clean in both themes; Somali and English complete |
| **M2** | Models, indexes, seed, shared contracts, map, list, filters, preview, details | Guest finds GH-000130 through Garoowe, Kiro, Guri; map and list totals match |
| **M3** | Registration, sessions, CSRF, MFA, roles, policy registry, rate limits, audit log | Authorization matrix, token reuse, CSRF and MFA tests pass |
| **M4** | Secure uploads, wizard, lifecycle, moderation, owner dashboard | Draft to rejected to published to rented works in the browser; metadata removal proven |
| **M5** | Privacy modes, floor plans, directions, contact, WhatsApp, sharing, metadata | Private-location leak scan finds nothing |
| **M6** | Availability, appointments, notifications, sockets | 20 concurrent requests produce exactly one reservation |
| **M7** | Favorites merge, saved searches, comparison, reviews, projects, reports, verification | Ownership and eligibility tests pass |
| **M8** | Full admin area, analytics, exports, settings | Every admin action is permission-checked and audited |
| **M9** | PWA, performance, security review, production build, documentation | Every check in section 16 is run and recorded |

Run lint, typecheck and relevant tests after each milestone, and everything at M9.

---

## 16. Acceptance

**Browser journeys (Playwright, against a real test MongoDB):**

1. The complete seven-step story in section 1.
2. Unauthorized edit attempts by another owner, an unassigned agent, a customer and a guest.
3. Map and list synchronization, stale responses, saved filters, browser back and direct refresh.
4. Expired, suspended and rented listings disappear everywhere, including direct links and the sitemap.
5. Language switch, offline fallback, denied GPS, missing map token and provider failure.
6. Widths 360, 390, 768, 1280 and 1440px, touch, keyboard only, and both themes.

**Security tests that MUST exist and pass:**

- Access control matrix, mass assignment and role escalation
- NoSQL operator injection, regular-expression abuse and stored XSS in every text field
- CSRF with a missing token, wrong origin, `null` origin and cross-site metadata
- Refresh reuse, revoked session, suspended user and concurrent-tab refresh
- Account enumeration by response and by timing
- MFA bypass, code replay and used recovery codes
- Disguised uploads, oversized images, polyglots and GPS metadata removal
- Private-location leaks, including inference through distance, radius and polygon searches
- Unauthorized access to identity documents
- Socket access to another user's room, and disconnection on revocation
- Rate limits, open redirects, CSV formula injection, CSP violations and secrets in the client bundle
- Refusal to start with unsafe production configuration

Then review the whole codebase as an attacker. Record each finding with severity and fix. No known critical or high finding may remain open. State clearly that an independent penetration test is still advised before a public launch.

---

## 17. Documentation and handover

- `README.md`: setup from a fresh clone on Windows, macOS and Linux, commands, demo journey and troubleshooting.
- `docs/API.md` and the generated OpenAPI file.
- `docs/SECURITY.md`: threat model, control-to-test map, accepted risks and secret rotation.
- `docs/DEPLOYMENT.md`: HTTPS, reverse proxy, least-privilege database user, network allowlist, encrypted backups with a tested restore, monitoring, updates, rollback and incident response.
- `docs/PRIVACY.md`: data collected, purpose, retention and deletion. Mark legal pages as drafts that need review by a qualified person.
- `docs/FLUTTER_API.md`: how the future Flutter app will use this same API. Cover endpoints, error codes, pagination, uploads, deep links and push notifications. Specify a separate mobile token flow with secure device storage and short-lived bearer tokens, disabled until the mobile phase. Do not implement Flutter now, and never return tokens in response bodies to browsers.

Finish with an honest report: what works, the commands run and their results, what was tested with mocks, what was verified live, which credentials are missing, incomplete items and remaining risks.

**Begin now with M0.**

# API for the Flutter app

The app uses the same API as the website. The schemas in `shared/src/auth.ts` and `shared/src/listing.ts` are the source of truth, and this page explains them.

- Base path: `/api/v1`. On the development computer: `http://localhost:5000/api/v1`. The Android emulator reaches it as `http://10.0.2.2:5000/api/v1`. A phone on a cable reaches it as `http://localhost:5000/api/v1` after `adb reverse tcp:5000 tcp:5000`.
- Success: `{ "data": …, "meta": {} }`. Failure: `{ "error": { "code", "message", "fields"? }, "requestId" }`. Show a translation of `code`, never `message`.
- Bodies are JSON. Unknown fields are refused with `VALIDATION_FAILED`.

## Signing in

The app gets tokens in the response body. The website gets cookies instead and never sees a token. The two flows are kept apart: the `/auth/mobile` routes refuse any request that has an `Origin`, `Sec-Fetch-Site` or `Cookie` header, so do not send those. The app needs no CSRF token.

`MOBILE_AUTH_ENABLED` turns these routes on. It is on in development and off in production until it is set.

| Request                                 | Body                                                                                 | Answer                                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `POST /auth/mobile/register`            | `name`, `email`, `password`, `role` (`customer` or `owner`), `locale` (`so` or `en`) | 202 `{}`. The same whether or not the account exists. It does not sign in.                          |
| `POST /auth/mobile/login`               | `email`, `password`, `deviceName`                                                    | 200 `{ accessToken, accessExpiresAt, refreshToken, user }`, or `{ mfaRequired: true, challengeId }` |
| `POST /auth/mobile/mfa`                 | `challengeId`, `code` (six digits, or a recovery code)                               | The same as a finished login. Five tries, five minutes.                                             |
| `POST /auth/mobile/refresh`             | `refreshToken`                                                                       | `{ accessToken, accessExpiresAt, refreshToken }`                                                    |
| `POST /auth/mobile/resend-verification` | `email`                                                                              | 202 `{}`, always the same                                                                           |
| `POST /auth/mobile/forgot-password`     | `email`                                                                              | 202 `{}`, always the same                                                                           |

These routes need `Authorization: Bearer <accessToken>` and are shared with the website:

| Request                      | Body                          | Answer                                                                                              |
| ---------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------- |
| `GET /auth/me`               |                               | `user`                                                                                              |
| `PATCH /auth/me`             | `name` and/or `locale`        | `user`                                                                                              |
| `POST /auth/logout`          |                               | 204                                                                                                 |
| `GET /auth/sessions`         |                               | List of `{ id, device, channel, current, createdAt, lastSeenAt }`                                   |
| `DELETE /auth/sessions/:id`  |                               | 204. Signs out one device.                                                                          |
| `DELETE /auth/sessions`      |                               | 204. Signs out every other device.                                                                  |
| `POST /auth/change-password` | `currentPassword`, `password` | 204. Signs out every other device.                                                                  |
| `POST /auth/reauthenticate`  | `password`, `code`?           | 204. Needed when an action answers `REAUTH_REQUIRED`.                                               |
| `POST /auth/mfa/setup`       |                               | `{ secret, otpauthUrl }`                                                                            |
| `POST /auth/mfa/enable`      | `code`                        | `{ recoveryCodes, tokens }`. The codes are shown once. Save `tokens`, because the old session ends. |
| `POST /auth/mfa/disable`     |                               | 204. Not possible for staff.                                                                        |
| `GET /admin/users`           | query `role`, `cursor`        | Staff only                                                                                          |
| `GET /admin/audit-logs`      | query `cursor`                | Staff only                                                                                          |

`user` is `{ id, name, email, emailVerified, role, locale, mfaEnabled, mfaSetupRequired }`. Roles are `customer`, `owner`, `agent`, `admin`, `super_admin`.

An unverified person can sign in. Show a notice while `emailVerified` is false. Email links open the website.

A new password needs 12 to 128 characters, and 15 for staff. There are no symbol rules.

## Test accounts

`npm run demo:accounts` makes one account for each role in the development database and prints new random passwords. It also saves them in `.local/demo-accounts.txt`, which Git ignores. Running it again replaces the passwords.

Staff accounts start without a second step, so `mfaSetupRequired` is true and the `/admin` routes answer `MFA_SETUP_REQUIRED` until it is set up.

To run the server: `npm install`, `npm run env:init`, `npm run db:up`, `npm run seed`, `npm run dev`. Emails are not sent in development. Each one is saved as a text file in `.local/mail`.

Five wrong passwords in a row start a wait of 30 seconds that doubles each time. A correct password clears it.

## Token rules for the app

1. Keep the refresh token in secure device storage (Android Keystore). Keep the access token in memory. Never log either.
2. The access token lives for 10 minutes. On `UNAUTHENTICATED`, refresh once and repeat the request.
3. Run only one refresh at a time. Every refresh returns a new refresh token, so save it before using the access token.
4. A repeated refresh within 10 seconds returns `refreshToken: null` with a working access token: keep the refresh token you already saved. Later reuse of an old token ends the session, because it looks like theft.
5. On `SESSION_EXPIRED`, delete both tokens and show the sign-in page.
6. A session lasts at most 30 days, or 14 days without use. For staff it is 12 hours, or 30 minutes without use.

## Error codes

| Code                  | Status | Meaning                                                                |
| --------------------- | ------ | ---------------------------------------------------------------------- |
| `VALIDATION_FAILED`   | 422    | See `fields`                                                           |
| `WEAK_PASSWORD`       | 422    | Too short for the role, common, or contains the person's name or email |
| `INVALID_CREDENTIALS` | 401    | Wrong email or password. It never says which.                          |
| `ACCOUNT_SUSPENDED`   | 403    | Sent only after a correct password, or when a session is used          |
| `MFA_CODE_INVALID`    | 401    | Wrong or expired code or challenge                                     |
| `MFA_SETUP_REQUIRED`  | 403    | Staff must set up the second step first                                |
| `REAUTH_REQUIRED`     | 403    | Enter the password again                                               |
| `UNAUTHENTICATED`     | 401    | Missing or expired access token: refresh                               |
| `SESSION_EXPIRED`     | 401    | The refresh token no longer works: sign in                             |
| `FORBIDDEN`           | 403    | The role does not allow this                                           |
| `NOT_FOUND`           | 404    | Missing, or not yours                                                  |
| `RATE_LIMITED`        | 429    | Wait for the seconds in the `Retry-After` header                       |

## Listings

These are public and need no token.

- `GET /cities`, `GET /cities/:slug/districts`
- `GET /properties` with the filters of `listQuerySchema`. `meta.nextCursor` is opaque; send it back as `cursor`.
- `GET /properties/map` with `bbox=west,south,east,north` and `zoom`. Returns pins or clusters.
- `GET /properties/:code`, for example `GH-000130`

`priceMinor` is whole cents. Coordinates are `[longitude, latitude]`. When `approximate` is true, show an area and not an exact point.

## Not built yet

Uploads, publishing, favorites, appointments, deep links and push notifications arrive in later milestones.

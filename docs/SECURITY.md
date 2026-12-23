# Security

The working standard is OWASP ASVS 5.0 Level 2. This is a build target, not a certification claim. An independent penetration test is still advised before a public launch.

## Assets

| Asset                                 | Why it matters                                       |
| ------------------------------------- | ---------------------------------------------------- |
| Exact home locations and addresses    | A leak can put people in danger; treated as critical |
| Identity and ownership documents      | Identity theft                                       |
| Accounts, sessions and MFA secrets    | Takeover, fraud                                      |
| Phone numbers and email addresses     | Harassment, scams                                    |
| Listing status and verification marks | False trust, fraud                                   |
| Audit log                             | Evidence after an incident                           |

## Actors

Guest, customer, owner, agent, admin and super admin, plus outside attackers, scrapers, fraudulent sellers, and an insider who misuses staff access.

## Trust boundaries

1. Browser to API: everything from the browser is untrusted.
2. API to MongoDB: only validated primitive values enter a query.
3. API to providers (media, mail, routing): fixed hosts, timeouts and size limits.
4. Staff to private data: second factor, permission check and audit entry.

## Abuse cases

- Repeating distance or polygon searches to find a hidden home.
- Changing an id in a request to read or edit someone else's record.
- Sending `role`, `status` or `ownerId` in an ordinary update.
- Guessing passwords, or learning which emails have accounts.
- Uploading a script disguised as a photo, or a photo that still holds GPS data.
- Harvesting phone numbers.
- Copying another owner's listing to collect deposits.

## Controls and tests

Only controls that exist in the code are listed. Later milestones extend this table.

| Control                                                                        | Code                                                                                | Test                                                                  |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Production refuses unsafe settings                                             | `server/src/config/env.ts`                                                          | `server/src/config/env.test.ts`                                       |
| Errors reveal no internals                                                     | `server/src/middleware/errors.ts`                                                   | `server/test/app.test.ts`                                             |
| Logs redact personal data and leave out query strings                          | `server/src/config/logger.ts`, `server/src/middleware/request-log.ts`               | `server/src/config/logger.test.ts` (redaction)                        |
| Content Security Policy and other headers                                      | `server/src/middleware/security-headers.ts`                                         | `server/test/app.test.ts`                                             |
| 100 KB JSON body limit                                                         | `server/src/app.ts`                                                                 | `server/test/app.test.ts`                                             |
| Query operators from a request become plain values; ours are marked one by one | `server/src/config/database.ts`, `server/src/modules/properties/property.search.ts` | `server/test/properties.test.ts` (hostile input)                      |
| Only published, unexpired listings are public, decided at query time           | `publiclyVisible` in `property.search.ts`                                           | `server/test/properties.test.ts`                                      |
| Restricted homes show one stable point, 300 to 800 m away                      | `server/src/modules/properties/public-location.ts`                                  | `public-location.test.ts` and the leak checks in `properties.test.ts` |
| Public answers name every field, and private fields are not loaded             | `property.serializer.ts`, `property.model.ts`                                       | `server/test/properties.test.ts`                                      |
| The seed runs only on development databases                                    | `server/src/scripts/seed-run.ts`                                                    | `server/test/properties.test.ts`                                      |
| Client build holds no secrets, source maps or development code                 | `scripts/check-client-build.mjs`, `client/vite.config.ts`                           | Runs in every `npm run build`                                         |
| Client cannot import server code                                               | `eslint.config.js`                                                                  | `npm run lint`                                                        |
| Dependencies wait 7 days and run no install scripts                            | `.npmrc`                                                                            | `npm ci` in CI                                                        |
| Every API route names its access policy, or the server does not start          | `server/src/middleware/policy.ts`                                                   | `server/test/access.test.ts` (registry)                               |
| Roles, checked for every private route and every kind of person                | `shared/src/permissions.ts`, `policy.ts`                                            | `access.test.ts` (matrix)                                             |
| Staff routes stay closed without a second step                                 | `policy.ts`                                                                         | `access.test.ts`                                                      |
| Role changes and suspension count at once, and one super admin always remains  | `server/src/modules/users/admin.routes.ts`                                          | `access.test.ts`                                                      |
| Argon2id, a limited number of hashes at once, easy passwords refused           | `server/src/modules/auth/password.ts`                                               | `auth-parts.test.ts`                                                  |
| Registration, reset and resend answer the same for known and unknown emails    | `auth.service.ts`, `server/src/jobs/outbox.ts`                                      | `server/test/auth.test.ts`                                            |
| Email links are random, stored as a hash, used once and expire                 | `outbox.ts`, `auth.service.ts`                                                      | `auth.test.ts`                                                        |
| Refresh tokens change on every use, and reuse ends the session                 | `session.service.ts`                                                                | `auth.test.ts`                                                        |
| HttpOnly cookies on the website, no token in an answer to a browser            | `cookies.ts`, `auth.routes.ts`                                                      | `auth.test.ts`                                                        |
| CSRF: exact origin, fetch metadata and a signed token bound to the session     | `policy.ts`                                                                         | `auth.test.ts`                                                        |
| Encrypted second-step secrets, each code used once, hashed recovery codes      | `mfa.service.ts`, `keys.ts`, `totp.ts`                                              | `auth.test.ts`, `auth-parts.test.ts`                                  |
| Limits kept in MongoDB, with a growing wait and no permanent lockout           | `server/src/middleware/rate-limit.ts`                                               | `auth.test.ts` (limits)                                               |
| Audit log that refuses changes in the application                              | `server/src/modules/audit/audit.ts`                                                 | `access.test.ts`                                                      |

## Known limits of the account system

- Someone who registers an email can then try to sign in with their own new password, and so learn whether the address was free. Closing this would mean refusing sign-in before the email is verified. Registration is limited to 10 per hour per address instead.
- The sign-in wait applies to one account from one address. An account also has a wide limit of 60 tries in 15 minutes from everywhere, so an attacker can delay its owner for at most that time.
- The audit log is protected in the application. A person with direct database access can still change it.
- Not built yet: changing the email, deleting the account, alerts for unusual sign-ins, a CAPTCHA adapter, and limits on public search.

## Changing a secret

Move the old value of `JWT_ACCESS_SECRET`, `CSRF_SECRET` or `MFA_ENCRYPTION_KEY` to the setting with `_PREVIOUS` at the end and set a new one. Old access and CSRF tokens end within a session. Second-step secrets are not encrypted again by themselves, so keep the previous MFA key until everyone has set up a new secret.

## Password length

NIST SP 800-63B-4 asks for 15 characters when a password is the only factor. Staff will always need 15. Others need `PASSWORD_MIN_LENGTH`, default 12, so 15 is the stricter setting.

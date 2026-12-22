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

## Password length

NIST SP 800-63B-4 asks for 15 characters when a password is the only factor. Staff will always need 15. Others need `PASSWORD_MIN_LENGTH`, default 12, so 15 is the stricter setting.

# Rail Egypt — Security Document

| | |
|---|---|
| Requirements | SRS v1.7: NFR-S01..S14, C-02, C-03, C-04, C-06, C-07 |
| Related | `docs/ARCHITECTURE.md` (ADR-06 cookie JWT, ADR-07 server pricing, ADR-08 double booking, ADR-09 error handling), `docs/testing/TEST_CASES.md` (UT-AUTH, UT-SEC, UT-ERR, IT-02, IT-08, IT-09, ST-01 … 23), `docs/testing/SECURITY_TEST_REPORT.md` (attack suite, OWASP ZAP scan, dependency audit) |
| Code baseline | branch `dev`, December 2026 |
| Status | Course project / demo deployment. Not hardened for production — see §11. |

This document states what the system protects, against whom, how each control is implemented (with file references), how it is
tested, and which risks remain. Statements describe the code as it is; weaknesses are listed, not hidden.

---

## 1. Assets

| Asset | Where it lives | Why it matters |
|---|---|---|
| User credentials | `users.password_hash` (bcrypt) | Account takeover. |
| Session tokens | `accessToken` cookie (JWT, HS256) | Impersonation of any user/role. |
| JWT signing secret | `JWT_ACCESS_SECRET` env var | Whoever holds it can mint admin tokens. |
| Personal data (PII) | `users` (name, email, phone, birth date, national ID, passport, address); `ticket.passenger_name`, `passenger_national_id` | Privacy; Egyptian national IDs are sensitive. |
| One-time codes | `users.OTPCode`, `OTPCodeExpiryDate` | Email verification and password reset. |
| Booking integrity | `booking`, `ticket` tables | Double booking, price tampering, cancelling others' trips. |
| Network/fleet data | stations, routes, trains, carriages, journeys | Only admins may change it (C-06). |
| Third-party credentials | `BREVO_API_KEY`, DB passwords | Abuse of the email account; DB compromise. |
| Availability | API, DB | Booking service for all users. |

## 2. Actors

| Actor | Trust | Capabilities |
|---|---|---|
| Anonymous internet user | Untrusted | Public endpoints: register, login, forgot/reset password, station list, health. |
| Passenger | Authenticated, untrusted input | Own profile, search, seat maps, own bookings/tickets, Smart Route. |
| Admin | Authenticated, trusted for operations | Network/fleet CRUD (no train delete, no journey update/delete), all bookings/tickets, delete passengers. |
| Super Admin | Most trusted | Everything, incl. deleting trains/journeys/admins. Created only by seed data or `backend/scripts/seedSuperAdmin.js`; no API grants roles. |
| Operator / developer | Trusted | Holds `.env`, Docker host, DB root password. |
| Brevo, AI service | Semi-trusted services | Brevo receives recipient addresses and email bodies; AI service receives route features only (no PII). |

## 3. Trust boundaries

```mermaid
flowchart LR
    subgraph Client["Untrusted: user's browser"]
        SPA[React SPA]
    end
    subgraph Edge["Boundary 1: HTTP entry"]
        NGX[nginx :5173 → /api proxy]
    end
    subgraph App["Trusted: application"]
        API["Express API<br/>helmet · CORS · rate limit · protect · role guards · validation"]
    end
    subgraph Data["Trusted: data tier"]
        DB[(MySQL)]
    end
    subgraph Ext["External services"]
        BREVO[[Brevo API]]
        AI[AI service :8000]
    end
    SPA -- TB1 --> NGX --> API
    SPA -. "TB1' direct :5000 (published port)" .-> API
    API -- TB2 --> DB
    API -- TB3 HTTPS --> BREVO
    API -- TB4 HTTP --> AI
```

- **TB1 browser → API**: all input is untrusted; every rule (auth, role, ownership, price, booking window) is enforced in the API. The
  SPA's guards (`ProtectedRoute`, `AdminRoute`) and client-side validation are UX only.
- **TB1′**: the backend port 5000 is also published, but only on `127.0.0.1` (developer machine), so remote clients must go through nginx.
- **TB2 API → DB**: only the API talks to MySQL, through parameterised queries, with an application user (`railway`), not root.
- **TB3/TB4**: outbound only. AI responses are treated as untrusted numbers (`Number.isFinite` checks, timeout, fallback in
  `backend/src/services/aiDelay.service.js`).

---

## 4. STRIDE threat model

| # | Category | Threat | Mitigation | Where in code |
|---|---|---|---|---|
| S1 | Spoofing | Password guessing / credential stuffing | bcrypt (cost 10), generic login error, 20 auth requests/hour per IP | `controllers/auth.controller.js` (`BCRYPT_COST`, `login`), `middlewares/rateLimiters.js` (`authLimiter`), `routes/auth.route.js` |
| S2 | Spoofing | Forged or tampered JWT | HMAC signature verified with algorithm pinned to HS256; user re-loaded from DB, deleted users rejected | `middlewares/authMiddleware.js` |
| S3 | Spoofing | Token theft via XSS | Token only in `HttpOnly` cookie; React escapes output; no `dangerouslySetInnerHTML` in `frontend/src` | `utils/auth.js` (`cookieOptions`), `frontend/src/api/axios.js` (`withCredentials`) |
| S4 | Spoofing | Brute-forcing OTP / reset code | 6-digit code from `crypto.randomInt`, 3-min (OTP) / 10-min (reset) expiry, code cleared after use, `authLimiter` | `utils/auth.js` (`generateCode`), `config/constants.js`, `auth.controller.js` (`resetPassword`) — residual risk §11 |
| T1 | Tampering | Client sets its own ticket price / amount | Request money fields ignored; price computed from route distance | `controllers/booking.controller.js` (`createBookingHandler`), `config/pricing.js` |
| T2 | Tampering | SQL injection | `?` placeholders everywhere; dynamic SQL only from fixed allow-lists | `queries/*.repository.js`, `config/db.js`, `users.repository.js` (`PROFILE_FIELDS`) |
| T3 | Tampering | Mass assignment (e.g. `role`, `is_verified`) | Registration sets `role: passenger`, `is_verified: false` server-side; profile update writes only `PROFILE_FIELDS` | `auth.controller.js` (`register`), `users.repository.js` (`updateUserProfile`) |
| T4 | Tampering | Double booking under concurrency | Transaction + `SELECT … FOR UPDATE` + `UNIQUE(seat_id, journey_id, active_flag)` | `queries/booking.repository.js` (`createBookingWithTickets`), `queries/schema.sql`, `migrations/005_*.sql` |
| T5 | Tampering | Booking seats of another train / past or cancelled journey | Seats must belong to the journey's train (checked under lock); journey must be `scheduled` and in the future | `booking.repository.js`, `booking.controller.js` |
| T6 | Tampering | CSRF on state-changing requests | `SameSite=Strict` cookie; JSON bodies; CORS allow-list with credentials | `utils/auth.js`, `index.js` (`cors`) — no CSRF token, §11 |
| R1 | Repudiation | User denies having booked/cancelled | Bookings/tickets are never hard-deleted on cancel (status + timestamps kept); `booking_date` recorded | `booking.repository.js` (`cancelBooking`), `schema.sql` — no audit log of admin actions, §11 |
| I1 | Information disclosure | Stack traces / SQL errors in responses | Central handler: generic `500`, known DB errors mapped to neutral 4xx messages | `middlewares/errorHandler.js` |
| I2 | Information disclosure | Password hash / OTP returned by the API | `toPublicUser` strips `password_hash`, `OTPCode`, `OTPCodeExpiryDate` for every user response | `utils/auth.js`, `auth.controller.js`, `users.controller.js` |
| I3 | Information disclosure | IDOR: reading/cancelling another user's booking or ticket | Ownership checked in handler; same `404` for "missing" and "not yours" | `booking.controller.js` (`getBookingById`, `cancelBookingHandler`), `ticket.controller.js` (`getTicketById`), `booking.repository.js` (`retrieveBookingTickets` owner filter) |
| I4 | Information disclosure | Account enumeration | Generic login error; forgot-password always returns the same message | `auth.controller.js` (`login`, `forgotPassword`) — registration still reveals existing emails (409), §11 |
| I5 | Information disclosure | Guests browsing schedules/seat maps | All `/api/journeys`, `/api/seats`, `/api/routes` behind `protect` (FR-20) | `routes/journey.route.js`, `seat.route.js`, `route.route.js` |
| D1 | Denial of service | Request floods | Global limiter 1000 req/15 min per IP; route-planner limiter 600/15 min; journey assistant 30 messages/min per user; JSON body limit (Express default 100 kB) | `middlewares/rateLimiters.js`, `index.js` |
| D2 | Denial of service | Expensive bookings / carriages | Max 10 seats per booking; carriage capacity ≤ 500; route-planner trace ≤ 300 steps, ≤ 2 transfers | `booking.controller.js`, `config/constants.js`, `config/routePlanner.config.js` |
| D3 | Denial of service | AI service slow/down blocks requests | 1.5 s timeout, cached predictions, SQL fallback | `services/aiDelay.service.js` |
| E1 | Elevation of privilege | Passenger calls admin endpoints | Role middleware at router level before controllers (NFR-S04) | `middlewares/roleMiddleware.js`, `routes/*.route.js` |
| E2 | Elevation of privilege | Admin performs super-admin actions | `superAdminOnly` on train delete, journey update/delete; handler check for deleting admin accounts | `routes/train.route.js`, `routes/journey.route.js`, `users.controller.js` (`deleteUserById`) |
| E3 | Elevation of privilege | Stale role in token after demotion/deletion | Role read from the DB row on every request, not from the token | `authMiddleware.js` (`retrieveUser`) |

---

## 5. Authentication and session design

| Aspect | Design | Code |
|---|---|---|
| Credential storage | bcrypt via `bcryptjs`, cost 10 (C-02, NFR-S01); seed hashes are bcrypt `$2b$10$`; `seedSuperAdmin.js` also uses cost 10. Plaintext never stored or logged. | `auth.controller.js`, `docker/seed.sql`, `backend/scripts/seedSuperAdmin.js` |
| Login | Email normalised (trim, lower-case); unknown email and wrong password give the identical `401 Invalid email or password`. | `auth.controller.js` (`login`) |
| Token | JWT HS256, claims `user_id`, `email`, `role`; lifetime `JWT_EXPIRES_IN` (default 30 min), cookie `maxAge` derived from the same value. | `utils/auth.js` (`startSession`) |
| Transport | Cookie `accessToken`: `HttpOnly`, `SameSite=Strict`, `Secure` when `NODE_ENV=production` or `COOKIE_SECURE=true`; Docker Compose sets both (C-03, NFR-S02). A `Bearer` header is also accepted for API clients/tests. | `utils/auth.js`, `authMiddleware.js` |
| Verification | `jwt.verify(..., { algorithms: ['HS256'] })`; then `SELECT` of the user; missing user → 401. | `authMiddleware.js` |
| Logout | Server clears the cookie (`endSession`); the SPA then clears its store. | `auth.controller.js` (`logout`), `frontend/src/store/authStore.js` (`signOut`) |
| Expiry handling in UI | Any 401 outside the auth endpoints → store cleared, toast, redirect to `/login`. | `frontend/src/api/axios.js` |
| Client storage | Only the **public** profile (`toPublicUser`) and `isAuthenticated` are persisted (zustand `persist`, `localStorage` key `railway-auth`); never the token. Re-validated with `GET /auth/is-authenticated` on app start. | `authStore.js`, `App.jsx` |

### 5.1 Password policy (NFR-S06)

`validator.isStrongPassword` defaults: ≥ 8 characters, ≥ 1 lower-case, ≥ 1 upper-case, ≥ 1 digit, ≥ 1 symbol
(`backend/src/utils/validate.js`, `assertStrongPassword`). Enforced on register, change password and reset password. The SPA shows
the same five rules live (`frontend/src/utils/password.js`, `components/ui/PasswordRules.jsx`); the server is authoritative. Change
password also requires the current password.

### 5.2 OTP and password-reset codes

| Property | Email verification (FR-04) | Password reset |
|---|---|---|
| Generator | `crypto.randomInt(100000, 1000000)` (CSPRNG, 6 digits) | same |
| Lifetime | 3 minutes (`OTP_TTL_MS`) | 10 minutes (`PASSWORD_RESET_TTL_MS`) |
| Storage | `users.OTPCode`, `OTPCodeExpiryDate` (ms) — plaintext | same columns |
| Delivery | Email (Brevo); never in an API response | Email link `FRONTEND_URL/reset-password?email=…&code=…` |
| Single use | Cleared by `markVerified` | Cleared after a successful reset |
| Wrong guess | Code is burned (one attempt per code); compared with `crypto.timingSafeEqual` | same |
| Resend throttling | Refused (`429`) while a valid code exists | — |
| Request throttling | `authLimiter` (shared 20/hour per IP across register, login, forgot, reset, verify, resend) | same |
| Enumeration | — | Same response whether or not the email exists |

An unverified account is usable (FR-04 explicitly allows this); verification only sets `is_verified`.

---

## 6. Authorisation matrix

Enforced in `backend/src/routes/*.route.js` with `protect` (authentication) and `adminOnly` / `superAdminOnly` (`authorizeRoles`) **before**
the controller runs (NFR-S04, C-06). "Own" = ownership check inside the controller (404 if not owner).

| Capability | Guest | Passenger | Admin | Super Admin | Enforced at |
|---|:-:|:-:|:-:|:-:|---|
| Register, login, forgot/reset password | ✓ | ✓ | ✓ | ✓ | `auth.route.js` (+ `authLimiter`) |
| List / view stations | ✓ | ✓ | ✓ | ✓ | `station.route.js` (public GET) |
| Profile, change password, OTP, delete own account | – | ✓ | ✓ | ✓ | `auth.route.js` `protect` |
| Search journeys, view journey, seat map, seat availability | – | ✓ | ✓ | ✓ | `journey.route.js`, `seat.route.js` `router.use(protect)` |
| Routes list/details, Smart Route, delay heatmap, AI status | – | ✓ | ✓ | ✓ | `route.route.js`, `ai.route.js` `protect` (+ `routePlannerLimiter`) |
| Create booking | – | ✓ | ✓ | ✓ | `booking.route.js` `protect` |
| View booking/ticket, cancel booking | – | own | any | any | `booking.controller.js`, `ticket.controller.js` (`isAdmin` or owner); passengers only before departure |
| All bookings, update/delete booking | – | – | ✓ | ✓ | `booking.route.js` `adminOnly` |
| Tickets list, update status, delete | – | – | ✓ | ✓ | `ticket.route.js` `adminOnly` |
| Trains: list/filter/create/update | – | – | ✓ | ✓ | `train.route.js` `router.use(protect, adminOnly)` |
| Trains: delete | – | – | – | ✓ | `train.route.js` `superAdminOnly` |
| Carriages: list/create/delete; seat admin reports | – | – | ✓ | ✓ | `carriage.route.js`, `seat.route.js` `adminOnly` |
| Stations create/update/delete, station report | – | – | ✓ | ✓ | `station.route.js` `adminOnly` |
| Routes create/delete | – | – | ✓ | ✓ | `route.route.js` `adminOnly` |
| Journeys create, reports, counts | – | – | ✓ | ✓ | `journey.route.js` `adminOnly` |
| Journeys update/delete | – | – | – | ✓ | `journey.route.js` `superAdminOnly` |
| Users list/view/report | – | – | ✓ | ✓ | `users.route.js` `router.use(protect, adminOnly)` |
| Delete passenger account | – | – | ✓ | ✓ | `users.route.js` + `users.controller.js` |
| Delete admin / super-admin account | – | – | – | ✓ | `users.controller.js` (`deleteUserById`); nobody deletes themselves via this endpoint |
| Assign roles | – | – | – | – | No endpoint; roles only via seed or `seedSuperAdmin.js` |

The SPA mirrors this with `ProtectedRoute` and `AdminRoute` (`frontend/src/router/`), and hides super-admin buttons, but those are not
security controls.

---

## 7. Input validation

| Layer | Mechanism |
|---|---|
| Generic helpers | `utils/validate.js`: `requireFields` (missing/blank → 400 listing fields), `oneOf` (enum allow-lists from `config/constants.js`), `positiveNumber` (finite, > 0, optional integer/max), `validDate`, `assertEmail` (`validator.isEmail`), `assertNationalId` (exactly 14 digits), `assertStrongPassword`. |
| Booking | Seats array required, de-duplicated by `seat_id`, ≤ 10, each with name and 14-digit national ID; payment method from allow-list; seats verified to belong to the journey's train inside the transaction. |
| Journeys | Future departure, arrival after departure (also a DB `CHECK`), status from allow-list. |
| Route planner | Strict parsing of CSV id lists (`/^\d+$/`), non-negative custom weights, valid priority (`routePlanner.controller.js`). |
| Database | `NOT NULL`, `UNIQUE`, FKs, `CHECK`, column lengths; violations mapped to 400/409 by `errorHandler`. |
| Output encoding | React escapes all interpolated values; no raw HTML rendering in the SPA. |
| AI service | Pydantic models with ranges (`hour` 0–23, `month` 1–12, …) in `ai-service/app.py`. |

---

## 8. Platform controls

### 8.1 HTTP security headers
`helmet()` (v8) is the first middleware in `backend/src/index.js`; API responses therefore carry `Content-Security-Policy`
(restrictive default), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`,
`Referrer-Policy: no-referrer`, `Cross-Origin-*` policies, and `X-Powered-By` is removed. The SPA itself is served by nginx
(`frontend/nginx.conf`) with its own CSP (`default-src 'self'`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy`, and hides its version (`server_tokens off`). The last four were added after the OWASP ZAP scan (DEF-31).

### 8.2 CORS
`cors({ origin: CORS_ORIGIN list (default http://localhost:5173), credentials: true })`. Only listed origins may make credentialed
cross-origin calls. In the Docker setup the SPA calls `/api` on its own origin through nginx, so CORS is not involved. The AI service
has its own CORS list (`CORS_ORIGINS`).

### 8.3 CSRF
No anti-CSRF token. Protection relies on `SameSite=Strict` (the browser does not attach the cookie to requests initiated by another
site), on JSON request bodies (`express.json` ignores form-encoded bodies, so HTML-form CSRF cannot deliver parameters), and on PUT/DELETE
needing a CORS pre-flight. Note that "same-site" covers other ports of the same host (e.g. any app on `localhost:*`).

### 8.4 Rate limiting
`express-rate-limit` v8, keyed by client IP (`trust proxy = 1` so nginx's `X-Forwarded-For` is honoured):

| Limiter | Window | Max | Applied to |
|---|---|---|---|
| `globalLimiter` | 15 min | 1000 | every request |
| `authLimiter` | 60 min | 20 | register, login, forgot-password, reset-password, verify-otp, generate-otp (one shared counter) |
| `routePlannerLimiter` | 15 min | 600 | `/api/routes/recommend`, `/api/routes/delay-heatmap`, `/api/ai/*` |
| `passwordChangeLimiter` | 15 min | 10 | `PUT /api/auth/change-password`, keyed by **user** (added after security testing, DEF-29) |

Responses use the standard envelope and `RateLimit-*` headers; the SPA shows a toast on 429.

### 8.5 Secrets and configuration (NFR-M03)
- All secrets come from environment variables: `JWT_ACCESS_SECRET`, `DB_*`/`MYSQL_*`, `BREVO_API_KEY`, `SUPER_ADMIN_PASSWORD`.
- `.env` files are ignored by git (`*.env` in `.gitignore`); only `*.env.example` templates with placeholders are committed.
- `docker-compose.yml` reads `JWT_SECRET`, `DB_PASSWORD`, `DB_ROOT_PASSWORD`, `BREVO_API_KEY` from the shell/`.env`. The database
  passwords have **development defaults** (`railway123`, `root123`) so the demo starts with zero configuration; they must be
  overridden for any non-local deployment (§11).
- `JWT_SECRET` has **no** default. If it is missing, equal to the old public demo value or shorter than 32 characters, the backend
  signs with a random secret created at start-up (`config/jwtSecret.js`); sessions then end when the backend restarts. Until
  security testing this was a public default, which let anyone forge tokens (DEF-28).
- The API connects as the restricted `railway` user, not root.
- Seeded demo accounts and their passwords are documented in `docker/seed.sql` and `TRACKER.md`, and the login page has one-click
  demo-login buttons (`frontend/src/pages/auth/LoginPage.jsx`) — intentional for the course demonstration; they perform a normal login.

### 8.6 Logging
- `errorHandler` logs unexpected errors (`METHOD URL failed:` + error) server-side only; clients get `Internal server error`.
- Failed emails are logged with subject and recipient, never with the code or link body (`utils/emails.js`).
- Passwords, OTP codes, tokens and request bodies are not logged anywhere in `backend/src`.
- No persistent audit log of admin actions (§11).

---

## 9. OWASP Top 10 (2021) mapping

| ID | Category | What the system does | Gaps |
|---|---|---|---|
| A01 | Broken Access Control | Route-level `protect` + role guards (§6); ownership checks with uniform 404 for bookings/tickets; roles re-read from DB each request; no role-assignment endpoint. | SPA guards are UX only (by design). No per-object checks needed elsewhere — admin data is admin-wide. |
| A02 | Cryptographic Failures | bcrypt cost 10; HS256 JWT; CSPRNG codes; `Secure` cookie in production; no secrets in responses. | Compose serves plain HTTP on localhost (the Secure cookie is still accepted there; put TLS in front for a real deployment); OTP/reset codes stored in plaintext (short-lived). |
| A03 | Injection | Parameterised SQL in every repository (NFR-S03); dynamic fragments only from fixed allow-lists; React output escaping; Pydantic validation in the AI service. | — (email templates HTML-escape user names since the hardening fix). |
| A04 | Insecure Design | Server-side pricing (C-04); DB-level double-booking guard; transactional booking/cancel; booking window and seat-ownership rules; generic auth errors. | Payments simulated (C-07); unverified accounts can book (FR-04 choice); no per-account lockout. |
| A05 | Security Misconfiguration | helmet, CORS allow-list, `trust proxy` hop count, `X-Powered-By` removed, generic 500s, DB user not root. | Demo default DB passwords (ports are bound to `127.0.0.1` only). |
| A06 | Vulnerable and Outdated Components | Lockfiles committed; `npm ci` in Docker builds; audited and updated on 13 Dec 2026 (§9.1). | React Router 6 advisories remain (major upgrade needed, not reachable); no automated dependency scanning in CI. |
| A07 | Identification and Authentication Failures | Strong password policy (NFR-S06); rate-limited auth endpoints; HttpOnly SameSite=Strict cookie; expiring tokens; generic errors. | No token revocation on logout/password change;  login timing differs for unknown emails; registration reveals existing emails. |
| A08 | Software and Data Integrity Failures | Server ignores client price/amount/status fields; booking status set by server; images built from lockfiles. | No image signing / SRI (not applicable at this scale); `payment_transaction_id` is client-generated (simulated payment). |
| A09 | Security Logging and Monitoring Failures | Server-side error logging; health endpoint. | `console` logging only; no audit trail of admin changes, no alerting on repeated auth failures. |
| A10 | Server-Side Request Forgery | Outbound URLs are fixed configuration (`BREVO_API_URL`, `AI_SERVICE_URL`); no user-supplied URLs are fetched. | — |

### 9.1 Dependency audit (`npm audit --omit=dev`)

**Status after 13 Dec 2026 (DEF-30).** `npm audit fix` was applied to both packages. The backend now has **no** advisory in its production dependencies. The frontend still has `react-router` / `@remix-run/router` (React Router 7 needed; see the [Security Test Report](testing/SECURITY_TEST_REPORT.md) §5 for why it is not reachable). The tables below are the audit of 12 Dec 2026, **before** the fix.

**Backend** — 4 advisories (1 critical, 1 high, 2 moderate), all with non-breaking fixes (`npm audit fix`):

| Package (installed) | Severity | Advisory | Applicability |
|---|---|---|---|
| `proxy-addr` 2.0.7 (via Express) | critical | IP spoofing via IPv4-mapped IPv6 *trust subnet* (GHSA-jqcg-44mw-7w3h) | We configure `trust proxy` as a hop count (`1`), not subnets; impact limited, but it touches client-IP rate limiting → update. |
| `body-parser` 2.2.2 | high | DoS when an invalid `limit` disables size checks; DoS via trailing bytes after compressed body | We use the default limit; compressed bodies are accepted by default → update. |
| `mysql2` 3.22.3 | moderate | Decompression bomb in compressed MySQL protocol | Compression is not enabled in `config/db.js`; low. |
| `qs` 6.15.1 | moderate | DoS / array-limit bypass | Express 5 uses the "simple" query parser by default; low. |

**Frontend (runtime dependencies)** — 6 advisories (4 high, 2 moderate), all with fixes available:

| Package (installed) | Severity | Notes |
|---|---|---|
| `axios` 1.16.0 | high | Prototype-pollution gadgets, header injection, DoS in form serialisation, proxy issues — mostly Node-adapter paths; the browser bundle uses the XHR adapter. Update. |
| `follow-redirects` 1.16.0, `form-data` 4.0.5 | high | Transitive Node-only deps of axios; not part of the browser bundle. |
| `react-router` / `react-router-dom` 6.30.3, `@remix-run/router` 1.23.2 | high / moderate | Open-redirect and ReDoS issues; the app navigates only to internal paths, but `AuthLayout` redirects to `location.state.from` → update. |

Including dev dependencies the frontend has 15 advisories (adds `vite` 5.4.21/`esbuild` dev-server issues, `postcss`, `nanoid`,
`browserslist`, `@babel/core`); these affect only the developer machine and build, not the nginx image that serves the built files.
The `vite`/`esbuild` fix requires a major upgrade. The AI service's Python dependencies were not audited (no lockfile; `requirements.txt`
uses `>=` ranges).

---

## 10. Requirement traceability (security)

| Req. | Requirement (short) | Implementation | Verification |
|---|---|---|---|
| NFR-S01 / C-02 | bcrypt cost ≥ 10, no plaintext stored/logged | `auth.controller.js` (`BCRYPT_COST = 10`, `hashPassword`), `toPublicUser` strips hash, seed hashes `$2b$10$` UT-AUTH-08, IT-02 and ST-20 (no hash or code in any response, admin user lists included); bcrypt cost by inspection of `auth.controller.js` and the seed hashes. |
| NFR-S02 / C-03 | JWT in HttpOnly, SameSite=Strict cookie | `utils/auth.js` (`startSession`, `cookieOptions`) | UT-AUTH-06; IT-02 (JWT never in the JSON body); ST-07 (`HttpOnly`, `Secure`, `SameSite=Strict`, `Max-Age` on the live stack); ST-06 (forged, tampered, `alg: none`, expired and public-secret tokens refused); UT-SEC-01 … 03 (signing secret). |
| NFR-S03 | Parameterised queries | All `queries/*.repository.js` use `?` placeholders; allow-listed dynamic SQL | Code inspection (13 Dec 2026): every value is passed as a `?` parameter; the only text put into SQL is column names from the fixed `PROFILE_FIELDS` list and fixed filter conditions (`users`, `journey`, `chatbot` repositories); plus ST-01 … 03 (SQL injection attempts in the login form, search filters and URL ids); see [TRACEABILITY_MATRIX.md](testing/TRACEABILITY_MATRIX.md) |
| NFR-S04 / C-06 | Role middleware at route level for admin endpoints | `roleMiddleware.js`; `router.use(protect, adminOnly)` / per-route guards | IT-09; UT-AUTH-09; ST-12 (18 admin actions as a passenger → 403); ST-13 (Super-Admin actions as an admin → 403); ST-05 (13 routes without a session → 401). |
| NFR-S05 / C-04 | Server-only prices; client price ignored | `booking.controller.js` + `config/pricing.js` | IT-05 (sends `total_amount: 1`; expects `max(10, distance_km × 0.50)`); ST-15 (price, payment status and `user_id` sent by the client are ignored). |
| NFR-S06 | Strong password rule | `utils/validate.js` (`assertStrongPassword`), client mirror `utils/password.js` | UT-VAL-06 (BVA: 7 vs 8 characters), UT-VAL-07 (EP: one class per missing character type), IT-03 (weak password → 400), ST-10 (register and change password) |
| NFR-S07 | No internal details in errors | `middlewares/errorHandler.js` | UT-ERR-01 … 04: client errors keep their message, MySQL errors become 4xx without SQL text, unexpected errors return a generic 500, unknown routes 404; ST-19 on the live stack (malformed JSON, oversized body, wrong types, huge ids) |
| NFR-R02 / C-05 | No double booking | Unique key + row lock (ADR-08) | Integration test "double booking 409"; cancellation test re-books a freed seat. |
| — | Ownership (IDOR) | `booking.controller.js`, `ticket.controller.js` | IT-08; ST-11 (another passenger's booking, ticket and cancel → 404, booking unchanged). |
| NFR-S08 | Rate limits | `middlewares/rateLimiters.js` | ST-23 (login blocked after 20 tries an hour, forged `X-Forwarded-For` does not help behind nginx); ST-22 (change password blocked after 10 tries). |
| NFR-S09 | Security headers | `helmet` in `index.js`; `frontend/nginx.conf` | ST-16 (API), ST-17 (front end), OWASP ZAP baseline scan (0 failures). |
| NFR-S12 / S13 / S14 | Uniform answers, CORS, one-time codes | `auth.controller.js`, `index.js` | ST-08 (reset answers the same for known and unknown e-mails), ST-18 (foreign origin gets no CORS header), ST-09 (one wrong guess burns the OTP and the reset code). |

Test commands are in `docs/testing/TEST_SUMMARY_REPORT.md` §9.

---

## 11. Residual risks and known weaknesses

Ordered by estimated severity for a real deployment. File references point at the current code.

| # | Risk | Detail | Recommendation |
|---|---|---|---|
| RR1 | Default JWT secret — **fixed** after security testing (DEF-28): a missing, public or short secret is replaced by a random one (`config/jwtSecret.js`); compose has no default. The earlier warning alone had not been enough: the running stack used the public value | `docker-compose.yml:39` falls back to `change-me-in-production`; anyone who knows it can forge a super-admin token. The backend does not refuse to start with a missing/weak secret (`utils/auth.js:25-29`). | Require `JWT_SECRET` (no default) and fail fast at startup if it is short or missing. |
| RR2 | Rate-limit bypass via direct port — **fixed** (ports bound to `127.0.0.1` in `docker-compose.yml`) | `index.js:27` trusts one proxy hop, but port 5000 is also published (`docker-compose.yml:49`). A client calling `:5000` directly controls `X-Forwarded-For`, so each request can appear to come from a new IP, defeating `authLimiter`. | Do not publish 5000 (keep it on the compose network) or bind it to 127.0.0.1; limit per account too. |
| RR3 | Reset/OTP brute force — **fixed** (constant-time compare; a wrong guess burns the code, so each code allows one attempt — `auth.controller.js`) | 6-digit code, 10-min window, only per-IP limiting (shared 20/h) and no per-account attempt counter (`auth.controller.js:33-34`, `:144-154`). Combined with RR2, guessing is feasible. Comparison is not constant-time. | Per-account attempt counter (invalidate code after ~5 failures), hash stored codes, `crypto.timingSafeEqual`. |
| RR4 | Sessions not revocable (accepted; Security Test Report R2) | Logout only clears the cookie (`auth.controller.js:90-93`); password change/reset (`:151`, `:163`) leave issued tokens valid until expiry (default 30 min). | `token_version` column checked in `protect`, incremented on password change/reset/logout-all. |
| RR5 | HTML injection in emails — **fixed** (all user names HTML-escaped in `utils/templates.js`) | User-chosen first/last names are interpolated unescaped into email HTML (`utils/templates.js:139, 176, 194, 209`). Because accounts can be created for any email without verification, an attacker can register a victim's address with a crafted name and trigger a password-reset email containing attacker HTML/links. | HTML-escape all template parameters; consider requiring verification before sending non-OTP mail. |
| RR6 | No security headers on the SPA — **fixed** (CSP, X-Frame-Options DENY, nosniff, Referrer-Policy in `frontend/nginx.conf`) | `frontend/nginx.conf` sets no CSP, `X-Frame-Options`, `X-Content-Type-Options` → clickjacking of the SPA is possible; no CSP backstop against XSS. | Add `add_header` directives (CSP, frame-ancestors 'none', nosniff, Referrer-Policy). |
| RR7 | Exposed infrastructure ports with default credentials — **partly fixed** (ports bound to `127.0.0.1`; default passwords remain for the demo) | MySQL `3307` with `railway123`/`root123` defaults (`docker-compose.yml:11-15`), AI service `8000` unauthenticated with unbounded batch size (`ai-service/app.py:64`). | Bind to localhost or remove port mappings outside development; strong DB passwords; cap batch size. |
| RR8 | Plain HTTP in the compose setup | No TLS termination. Compose sets `NODE_ENV=production` and `COOKIE_SECURE=true`, so the cookie is `Secure` (browsers accept it on `localhost`; ST-07). | TLS at nginx (or a fronting proxy) and `NODE_ENV=production`. |
| RR9 | No CSRF token | Relies on `SameSite=Strict` + JSON + CORS (§8.3); a sibling app on the same site (e.g. another `localhost` port) is not cross-site. | Acceptable for this scope; add a double-submit token if deployed alongside other apps on the same site. |
| RR10 | Dependency advisories — **mostly fixed** (DEF-30; only React Router 6 remains, §9.1) | §9.1 — critical `proxy-addr`, high `body-parser`, `axios`, `react-router`. | `npm audit fix` in both packages; add `npm audit` to CI. |
| RR11 | PII in browser storage | The persisted public profile (incl. national ID, phone, birth date) stays in `localStorage` (`frontend/src/store/authStore.js:42`) until logout or the next failed session check. | Persist only `user_id`, name and role; fetch the rest on demand. |
| RR12 | Account squatting / enumeration | Accounts are usable without email verification (FR-04 decision), so an email address can be registered by someone else; `register` returns 409 for existing emails (`auth.controller.js:51-52`); login skips bcrypt for unknown emails (timing difference, `:82`). | Require verification before booking; generic registration response; dummy bcrypt compare. |
| RR13 | Reset code in URL | Link `…/reset-password?email=…&code=…` (`auth.controller.js:137`) can end up in browser history and logs. | Short-lived opaque token in the fragment, or code entry only. |
| RR14 | Simulated payments | `payment_transaction_id` is generated by the client (`BookingPage.jsx`), card/wallet bookings are marked `paid` immediately (C-07). | Real gateway integration before any production use. |
| RR15 | Limited audit/monitoring — **partly fixed** (error log now prints the stack only, no SQL parameters) | `console` logs only; admin deletions/updates are not recorded; errors log full error objects, which for failed SQL may include parameter values (`middlewares/errorHandler.js:28`). | Structured audit log for admin actions; redact `err.sql` in logs. |
| RR16 | Demo credentials | Seeded accounts with known passwords and one-click demo-login buttons (`LoginPage.jsx`) — intentional for the course demo. | Remove `docker/seed.sql` users and the buttons for any real deployment. |
| RR17 | Minor robustness — **fixed** for names and other user text fields (DEF-26) and URL ids (DEF-27) | Non-string JSON values for names (`auth.controller.js:56-57` `.trim()`) or repeated query keys (arrays) reach code expecting strings and produce a generic 500 instead of a 400. No data exposure (mysql2 3.22 stringifies objects; arrays cause SQL syntax errors). | Type-check inputs in `validate.js` (e.g. `typeof v === 'string'`). |
| RR18 | Wrong expiry text in reset email — **fixed** (text generated from the TTL constants) | Template says the link expires in 30 minutes (`utils/templates.js:177`); the code actually expires after 10 (`config/constants.js:20`). | Generate the text from `PASSWORD_RESET_TTL_MS`. |

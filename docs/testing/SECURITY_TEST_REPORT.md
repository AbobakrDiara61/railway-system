# Rail Egypt — Security Test Report

| | |
|---|---|
| **Identifier** | RE-STR-1.0 |
| **Test plan** | [RE-TP-2.0](TEST_PLAN.md), §3 and §5.1 (security testing) |
| **Date** | 13 December 2026 |
| **Build under test** | Branch `dev` at `f65fd39`; the fixes are in `4b6bbef` and were re-tested on that build |
| **Related** | [SECURITY.md](../SECURITY.md) (threat model and controls), [TEST_CASES.md §5](TEST_CASES.md#5-security-test-cases), [DEFECT_LOG.md](DEFECT_LOG.md) (DEF-26 … 31) |

## 1. Summary

The system was attacked in three ways:

1. **A scripted attack suite** (23 cases, ST-01 … ST-23) against the running Docker stack, one case per control in SECURITY.md, grouped by the OWASP Top 10 (2021).
2. **An automated scan** of the web front end with OWASP ZAP (baseline, passive scan).
3. **A dependency audit** with `npm audit` for the backend, the front end and the E2E project.

Security testing found **6 defects**:

- one **critical** (DEF-28): the Docker stack signed sessions with a public default secret, so anyone could forge a Super-Admin token;
- two **major** (DEF-29, DEF-30);
- three **minor** (DEF-26, DEF-27, DEF-31).

All six are fixed in `4b6bbef` and re-tested. After the fixes:

- all **23 attack cases pass**;
- ZAP reports **no failures** and 5 warnings, each explained in §4;
- the backend has **no known vulnerability** in its production dependencies.

Five residual risks remain; they are listed in §6. None of them is reachable by a remote attacker in the deployed configuration.

## 2. Scope and method

| | |
|---|---|
| **In scope** | REST API (`/api/*`), the web front end behind nginx, session handling, access control, input handling, configuration, third-party packages |
| **Out of scope** | The AI delay container (not part of the graded system), denial-of-service by traffic volume, the host operating system and Docker itself, social engineering |
| **Environment** | Docker Compose stack on Windows + WSL2: `rail-frontend` (nginx, :5173), `rail-backend` (Node 20, :5000 on 127.0.0.1 only), `rail-mysql` (MySQL 8). Seeded accounts: passenger, admin, super admin. The backend was restarted before each run so that the auth rate limit started empty |
| **Approach** | Grey box: the tester knows the code and the roles, and attacks only through HTTP, as a client would. Two cases also read the database, to get the real one-time code for a wrong-guess test (ST-09) |
| **Pass rule** | A case passes when the attack **fails**: the expected status code is returned and nothing secret leaks |

**Tools.**
- Node's test runner with `fetch`: `backend/tests/security.test.js` and `security-ratelimit.test.js`.
- `jsonwebtoken`, to forge and tamper with tokens.
- OWASP ZAP 2.x (`zaproxy/zap-stable`), `zap-baseline.py`.
- `npm audit`.

**How to run.**

```bash
docker restart rail-backend                    # empty auth rate limit
docker exec -e API_BASE_URL=http://localhost:5000/api -e FRONTEND_URL=http://frontend \
  -e JWT_ACCESS_SECRET="$JWT_SECRET" rail-backend node --test tests/security.test.js
docker restart rail-backend
docker exec -e FRONTEND_URL=http://frontend rail-backend node --test tests/security-ratelimit.test.js
docker restart rail-backend                    # the rate-limit case uses up the auth budget
docker run --rm --network host zaproxy/zap-stable zap-baseline.py -t http://localhost:5173
(cd backend && npm audit); (cd frontend && npm audit); (cd e2e && npm audit)
```

Without `JWT_ACCESS_SECRET`, the three ST-06 sub-cases that need the real secret (expired token, wrong algorithm, deleted user) are skipped. All other cases still run.

## 3. Attack suite results

Every case passed on the fixed build. The full log is [security-test-run.txt](evidence/security/security-test-run.txt), plus [security-ratelimit-run.txt](evidence/security/security-ratelimit-run.txt).

| OWASP 2021 | Cases | What was tried | Result |
|---|---|---|---|
| **A01** Broken access control | ST-05, 11, 12, 13, 14 | 13 protected routes without a session; another passenger's booking, ticket and cancel (IDOR); 18 admin actions as a passenger; Super-Admin actions as an admin; setting `role`, `is_verified`, `email`, `user_id` or `password_hash` at registration or in a profile update | All refused (401, 403 or 404); the victim's booking is unchanged; mass-assigned fields are ignored |
| **A02** Cryptographic failures | ST-07, 20 | Cookie flags; password hashes or one-time codes in any response, including admin user lists | Cookie is `HttpOnly; Secure; SameSite=Strict` with a lifetime; the token is never in a JSON body; no hash or code in any response |
| **A03** Injection | ST-01 … 04 | SQL injection in the login form (4 payloads), in search filters (5 payloads, including `UNION` and `DROP TABLE`), in URL ids; stored script in a name | No login and no extra rows; no SQL error text; ids such as `1 OR 1=1` are refused with 400 (**DEF-27**); a script is stored as plain text and served only as `application/json` with `nosniff` |
| **A04** Insecure design | ST-15 | A booking with `total_amount: 0.01`, `price_per_seat: 0`, `payment_status: "paid"` and another `user_id` | Server price charged, payment stays `pending`, booking belongs to the caller |
| **A05** Security misconfiguration | ST-16 … 19 | Security headers on the API and the front end; CORS from a foreign origin; malformed JSON, a 200 kB body, objects where text is expected, a 40-digit id | Headers present, no `X-Powered-By`; foreign origin gets no CORS header; errors are generic JSON with no stack or SQL; oversized body gets 413; an object as a name gets 400 (**DEF-26**) |
| **A07** Identification and authentication failures | ST-06, 08, 09, 10, 21, 22, 23 | Tokens signed with a wrong secret or with the public demo secret; a token with a changed role; `alg: none`; an expired token; HS512; a token for a deleted user. Also: e-mail enumeration via password reset; brute-forcing the OTP and reset code; weak passwords; reusing a deleted account's session; guessing the current password; guessing passwords at login with a new `X-Forwarded-For` value each time | All tokens refused (**DEF-28**). Known and unknown e-mails get the same answer. One wrong code burns it, so the real code no longer works. Weak passwords are refused. A deleted account's session is refused at once. Change password stops after 10 tries (**DEF-29**). Login stops after 20 tries an hour, and a forged `X-Forwarded-For` does not reset the count behind nginx |

**A06**, vulnerable and outdated components, is covered by the dependency audit in §5. **A08**, A09 and A10 do not apply:

- **A08, software and data integrity:** the app has no file upload, deserialisation or auto-update.
- **A09, logging and monitoring:** this was reviewed, not tested; see SECURITY.md §8.6.
- **A10, SSRF:** the backend fetches no URL that a user supplies.

### 3.1 First run: what failed

The first run of the suite, before any fix, failed four cases. Each failure became a defect or a test correction:

| Case | First result | Cause | Action |
|---|---|---|---|
| ST-03 | `GET /journeys/1 OR 1=1/seats` → **200** | MySQL turned the text `1 OR 1=1` into the number 1. The value was still a bound parameter, so this was not an injection, but the id was never validated | **DEF-27**: ids must be positive whole numbers (`middlewares/idParam.js`) |
| ST-19 | `first_name: { nested: true }` → **200**, saved as `"[object Object]"` | No type check on text fields | **DEF-26**: `assertTextFields` on register and profile update |
| ST-11 | Status `pending`, expected `confirmed` | Test fault: a card booking is `pending` until payment is confirmed | The test now checks that the status is unchanged and not cancelled |
| ST-14, ST-21 | **429** | Test fault: the suite used more than the 20 auth requests an hour | Fewer registrations; weak passwords are now tried on change password instead |

**DEF-28 was not found by a failing case.** While setting up ST-06, the tester read the container's environment to get the signing secret. It was `change-me-in-production`, the value written in `docker-compose.yml`, which anyone can read in the public repository. A token signed with it and the role `super_admin` would have been accepted.

The earlier security review had listed this default (SECURITY.md, RR1) and judged it *mitigated*, because the server prints a warning when it starts with that value. The test showed that the warning was not enough: the stack really was running with the public value. The backend now refuses that value: a missing, public or short secret is replaced by a random one at start-up. ST-06 now forges a token with the public value and checks that it gets 401.

**DEF-29 was found by reading the route table for the test design.** `change-password` was the only password-checking endpoint without a rate limit.

## 4. OWASP ZAP baseline scan

ZAP crawled the front end at `http://localhost:5173` and ran its passive rules on every response.

| Scan | FAIL | WARN | PASS | Report |
|---|---|---|---|---|
| Before the fixes | 0 | 7 | 61 | [zap-baseline-before.html](evidence/security/zap-baseline-before.html), [console](evidence/security/zap-baseline-before.txt) |
| After the fixes | **0** | **5** | **63** | [zap-baseline-after.html](evidence/security/zap-baseline-after.html), [console](evidence/security/zap-baseline-after.txt) |

| ZAP alert (rule id) | Risk | Before | After | Decision |
|---|---|---|---|---|
| Server leaks version information (10036) | Low | nginx/1.31.11 | Fixed: `server_tokens off` | **DEF-31** |
| Permissions-Policy header not set (10063) | Low | Missing | Fixed: camera, microphone, geolocation, payment and USB are disabled | **DEF-31** |
| Cross-Origin-Opener-Policy / Resource-Policy missing (90004) | Low | Missing | Fixed: both `same-origin` | **DEF-31** |
| Cross-Origin-Embedder-Policy missing (90004) | Low | Missing | Missing | **Accepted.** `require-corp` would block the Google Fonts stylesheet. The app needs no cross-origin isolation (it uses no `SharedArrayBuffer`) |
| CSP: `style-src 'unsafe-inline'` (10055) | Medium | Present | Present | **Accepted.** React writes `style` attributes for the seat map and the charts. Inline *scripts* are still blocked (`script-src` falls back to `'self'`), which is what stops XSS |
| Sub-resource integrity missing (90003) | Medium | Present | Present | **Accepted.** It concerns the Google Fonts stylesheet, whose content differs per browser, so a fixed hash cannot be used. The CSP limits styles and fonts to `fonts.googleapis.com` and `fonts.gstatic.com` |
| Storable and cacheable content (10049) | Info | — | — | No action: the static files are public |
| Modern web application (10109) | Info | — | — | No action: a note that the site is a single-page app |

**The API is not in the ZAP scan.** ZAP only crawls what the front end links to, so the API was tested by the attack suite instead (§3, ST-16 checks its headers).

## 5. Dependency audit (`npm audit`)

| Project | Before (all / production only) | After (all / production only) | Log |
|---|---|---|---|
| `backend` | 4 / 4: `proxy-addr` critical, `body-parser` high, `mysql2` and `qs` moderate | 5 moderate / **0** | [before](evidence/security/npm-audit-backend-before.txt), [after](evidence/security/npm-audit-backend-after.txt) |
| `frontend` | 6 / 6: `axios`, `follow-redirects`, `form-data`, `react-router` high; `@remix-run/router` moderate | 4 / 2: `react-router` high, `@remix-run/router` moderate | [before](evidence/security/npm-audit-frontend-before.txt), [after](evidence/security/npm-audit-frontend-after.txt) |
| `e2e` | 0 | 0 | [log](evidence/security/npm-audit-e2e.txt) |

**Fixes.** `npm audit fix` updated every package that had a fix within its declared version range (**DEF-30**). After the update, the unit, integration, security and E2E suites were run again, and all passed.

**What is left.**
- **Backend, development tools only:** the five moderate findings are `glob` and `minimatch`, used inside `c8` and `nodemon`. They are not in the Docker image (`npm ci --omit=dev`), so they never run in production.
- **Frontend, `react-router` 6:** the fix needs React Router 7, a breaking upgrade. The advisories describe:
  - **open redirects**, but only when a redirect target comes from the user. This app redirects only to fixed paths, and to `location.state.from`, which the app itself sets;
  - **server-side rendering**, which this app does not use;
  - a **ReDoS** in route matching, which would only slow the attacker's own browser.

  None is reachable, so the upgrade is recorded as residual risk R3.
- **Frontend, development tools only:** `esbuild` and `vite`, used by the development server.

## 6. Residual risks

| ID | Risk | Why it is accepted | Evidence |
|---|---|---|---|
| R1 | **The backend port trusts `X-Forwarded-For`.** A client that connects straight to port 5000 can send a new `X-Forwarded-For` with every request and get past the per-IP rate limit (25 wrong logins, no 429). Through nginx the header cannot be forged (ST-23) | Port 5000 is bound to `127.0.0.1`, so only the host machine can reach it. Only nginx is exposed | [xff-direct-port.txt](evidence/security/xff-direct-port.txt) |
| R2 | **A copied token stays valid after sign-out.** Sign-out deletes the cookie, but the token itself stays valid until it expires (30 min). There is no server-side block list | Accepted design (SRS NFR-S10). The token is in an `HttpOnly` cookie, so page scripts cannot read it, and a deleted account is refused at once (ST-21) | SECURITY.md §11, RR4 |
| R3 | **React Router 6 advisories** (§5) | Not reachable in this app. Upgrade to React Router 7 recommended after submission | npm audit log |
| R4 | **CSP allows inline styles; Google Fonts are loaded without SRI** (§4) | Inline *scripts* are blocked; the style sources are limited to two Google hosts | ZAP report |
| R5 | **No HTTPS in the Compose stack** | Local deployment. The cookie is `Secure`, so a real deployment must put TLS in front of nginx | ST-07, SECURITY.md §11, RR8 |

## 7. Conclusion

Every control in SECURITY.md now has at least one passing attack case. The scan and the audit leave no failure and no reachable known vulnerability.

The most important result is **DEF-28**. The code review had seen the default secret but rated it harmless, because the server warned about it. Testing the running system as an attacker showed that the warning changed nothing: the stack was signing real sessions with a public secret.

The security suite now runs as part of every system test cycle (`npm run test:security`) and guards all six fixes against regression.

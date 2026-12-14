# Rail Egypt — Defect Log

This log lists every defect found by testing, review or audit that has a fix commit in the repository, from the first integrated build (11 Dec 2026) to the end of the test cycle (13 Dec 2026), plus one regression found on 14 Dec (DEF-32).

- **Severity:**
  - **Critical:** security hole or data corruption.
  - **Major:** a requirement does not work.
  - **Minor:** a requirement works with a visible flaw.
  - **Trivial:** cosmetic or tooling.
- **Found by:**
  - **Audit:** reading the code against the SRS (static testing).
  - **Review:** code review of a branch.
  - **Manual/E2E:** browser testing; "Playwright sweep" means a scripted browser walk-through with screenshots.
  - **Integration:** the API suite.
  - **Security testing:** the security suite (ST cases), the OWASP ZAP baseline scan and `npm audit` (see the [Security Test Report](SECURITY_TEST_REPORT.md)).
- **Status:** all defects below are **Closed**. A fix is closed when its commit is merged into `dev` and the test case in the last column passes.

## 1. Defects

| ID | Found | Found by | Severity | Requirement | Defect (observed behaviour) | Fix commit | Verified by |
|---|---|---|---|---|---|---|---|
| DEF-01 | 11 Dec | Manual/E2E | Major | FR-10 | `/my-bookings` returned 500: wrong letter case in table aliases (`r`/`R`) fails on Linux MySQL. Upcoming trips had no Cancel button because the status came from the payment status | `b6b7f05` | IT-07, E2E-06 |
| DEF-02 | 11 Dec | Audit | Major | FR-01, FR-02, FR-06 | New accounts were created verified; unverified seeded users were blocked at login with 403; change-password accepted weak passwords | `74dd1ce` | IT-03, UT-VAL-06, 07 |
| DEF-03 | 11 Dec | Manual/E2E | Major | FR-13, FR-20 | `GET /api/trains` was missing (admin pages got 404); delete permissions did not match FR-20; guests could list journeys | `e59f8e0` | IT-04, IT-09 |
| DEF-04 | 11 Dec | Manual/E2E | Major | FR-14 | A new carriage had no seats, so its seat map was empty | `8d2f1db` | PERF-01 (500-seat carriage created via the API) |
| DEF-05 | 11 Dec | Manual/E2E | Major | FR-17 | Journey "Delete" only removed the row on screen (it came back on reload); journey updates accepted a past departure | `128cd35` | IT-09 |
| DEF-06 | 11 Dec | Manual/E2E | Major | FR-12 | The ticket showed only the first passenger; Print did nothing; admins could not open other users' tickets | `ea22a56` | IT-08, E2E-05 |
| DEF-07 | 11 Dec | Manual/E2E | Minor | FR-07, FR-09 | Journey pages showed a made-up price breakdown that differed from the server price; the train-type filter did not match database values; refreshing the booking page lost the selected seats | `8624df4` | E2E-03, E2E-04, UT-PRC-05 |
| DEF-08 | 12 Dec | Audit | Critical | NFR-S07 | 500 responses returned the raw error message (SQL text) to the client | `8e87c28` | UT-ERR-02, 03 |
| DEF-09 | 12 Dec | Audit | Major | FR-09 | Card and wallet bookings were stored as `pending` instead of `paid` | `8e87c28` | IT-05 |
| DEF-10 | 12 Dec | Review | Critical | NFR-S05 | `POST /api/tickets` trusted the client's `price_paid` and status | `16cc13e` | IT-09 (passenger refused), UT-PRC-05 |
| DEF-11 | 12 Dec | Review | Critical | NFR-S01 | `GET /api/users` returned password hashes and OTP fields | `16cc13e` | UT-AUTH-08, IT-02 |
| DEF-12 | 12 Dec | Review | Major | NFR-S08 | The auth rate limiter covered the whole `/api/auth` router, so loading any page counted towards the login limit | `16cc13e` | Observed during this cycle (the limit counts sign-ins only) |
| DEF-13 | 12 Dec | Integration | Minor | NFR-M05 | The integration suite skipped every test even when `API_BASE_URL` was set (its skip flag was always truthy) | `3638303` | IT-01 … IT-09 run |
| DEF-14 | 12 Dec | Manual/E2E (Playwright sweep) | Major | FR-16 | The Route Management table was always empty (it read the wrong JSON field) | `c07ac47` | UAT-10 |
| DEF-15 | 12 Dec | Review | Major | NFR-R06 | Deleting a station, route, carriage or journey still in use returned 500, or falsely reported success | `32788d1`, `65a7fa1` | UT-ERR-02, UAT-09 |
| DEF-16 | 12 Dec | Review | Major | FR-09, NFR-S05 | A seat listed twice in one request was charged twice but booked once | `fc084c2`, `693dc57` | UT-BKG-02 |
| DEF-17 | 12 Dec | Review | Major | FR-11 | The "no cancelling after departure" rule never ran, because the booking row has no departure time | `75447c3` | UT-BKG-08, 09 |
| DEF-18 | 12 Dec | Review | Major | FR-05 | An account with bookings could not be deleted (foreign key) | `693dc57` | IT-03, E2E suite clean-up |
| DEF-19 | 12 Dec | Review | Critical | NFR-S01, FR-04, FR-21 | OTP and reset codes could be guessed many times and were compared in a way that leaks timing; user names were not escaped in e-mails; the server started without a JWT secret | `307547f` | UT-AUTH-03, 04, 05 |
| DEF-20 | 12 Dec | Audit | Major | FR-08, FR-09, FR-17 | Seat map of an unknown journey returned 200; trains in maintenance could be booked; one train could run two overlapping journeys | `61ed479` | UT-BKG-06, IT-09 |
| DEF-21 | 12 Dec | Review | Minor | FR-22 | The route planner skipped delayed trains, although they still run | `ba02721` | UT-RP-15 |
| DEF-22 | 13 Dec | Audit | Major | FR-04, FR-21 | Asking for a password reset overwrote a pending e-mail verification code (both used one column) | `f81f42c` | UT-AUTH-02, 04 |
| DEF-23 | 13 Dec | Audit | Major | FR-17 | Restoring a cancelled journey skipped the overlap check | `8cd789e` | UAT-11 |
| DEF-24 | 13 Dec | Audit | Minor | FR-12 | The ticket QR code held only internal IDs, so it could not be checked at a gate | `53a5a8a` | E2E-05 |
| DEF-25 | 13 Dec | Audit | Major | FR-17, FR-23 | Journeys never became `completed` after arrival, so the delay history used only seeded runs | `2d2b6fc` | UT-JRN-01, 02 |
| DEF-26 | 13 Dec | Security testing | Minor | FR-01, FR-05, NFR-S07 | A name sent as a JSON object was saved as the text "[object Object]" (register and profile update accepted any type) | `4b6bbef` | ST-19, UT-VAL-11 |
| DEF-27 | 13 Dec | Security testing | Minor | NFR-S03, NFR-S07 | A URL id such as `1 OR 1=1` was not rejected: MySQL read the text as the number 1 and answered for record 1. Not an injection (the value was still a `?` parameter), but the input was not validated | `4b6bbef` | ST-03, UT-VAL-12 |
| DEF-28 | 13 Dec | Security testing | Critical | NFR-S02, NFR-S10 | `docker-compose.yml` fell back to the JWT secret `change-me-in-production`, which is public in the repository, and the running stack used it: anyone could sign a Super-Admin token. The server only printed a warning | `4b6bbef` | ST-06, UT-SEC-01 … 03 |
| DEF-29 | 13 Dec | Security testing | Major | NFR-S08 | `PUT /auth/change-password` had no rate limit, so a stolen session could be used to guess the current password without limit | `4b6bbef` | ST-22 |
| DEF-30 | 13 Dec | Security testing | Major | NFR-S08, NFR-S13 | `npm audit` found known vulnerabilities in production dependencies: backend `proxy-addr` (critical), `body-parser` (high), `mysql2`, `qs`; frontend `axios`, `follow-redirects`, `form-data` (high), `@remix-run/router` | `4b6bbef` | `npm audit` after the fix: backend 0 in production dependencies; frontend see the Security Test Report §5 |
| DEF-31 | 13 Dec | Security testing | Minor | NFR-S09 | The web server sent its nginx version in the `Server` header and had no `Permissions-Policy`, `Cross-Origin-Opener-Policy` or `Cross-Origin-Resource-Policy` header (OWASP ZAP baseline scan) | `4b6bbef` | ZAP re-scan, ST-17 |
| DEF-32 | 14 Dec | Manual/E2E | Major | NFR-A02, NFR-R05 | Regression from DEF-30: the newer `mysql2` driver no longer fetched MySQL 8's public key over plain TCP. After the MySQL container restarted, every login and every query answered 500 "Internal server error" (the demo-login buttons stopped working) | `37856dc` | Manual: sign-in works after `docker restart rail-mysql`; IT-01 … 09 and ST-01 … 23 pass |

## 2. Summary

| Severity | Found | Closed | Open |
|---|---|---|---|
| Critical | 5 | 5 | 0 |
| Major | 20 | 20 | 0 |
| Minor | 7 | 7 | 0 |
| **Total** | **32** | **32** | **0** |

| Found by | Count |
|---|---|
| Review (code review) | 9 |
| Audit (SRS against code) | 8 |
| Manual/E2E testing | 8 |
| Integration suite | 1 |
| Security testing | 6 |

Defects were caught mostly by reviews and audits (17 of 32). Running the system found 9, mostly through the UI. Security testing found 6 (DEF-26 … 31), one of them critical (DEF-28): attacking the running system found what reading the code had not, because the weak secret was in the deployment configuration, not in the code. The unit tests added in this cycle found no new defect. They now guard the fixed behaviour of DEF-08, 10, 11, 16, 17, 19, 22, 26, 27 and 28 against regression.

DEF-32 is a regression caused by a fix: the dependency upgrade for DEF-30 changed how the database driver logs in. It only appeared after the database restarted, which no test run did. Lesson: after a dependency upgrade, restart the whole stack before re-testing.

## 3. Issues found during this test cycle that are not defects

| ID | Observation | Decision |
|---|---|---|
| OBS-01 | A ticket for a seat in a *First* carriage costs the economy price | Intended: the SRS has one flat rate per km (constraint C-09, Appendix B) |
| OBS-02 | The third E2E run in an hour stopped at sign-in with 429 | Intended: NFR-S08 allows 20 auth requests per hour per IP. Test plan §7.1 now requires a backend restart before E2E and load runs |
| OBS-03 | Running the unit tests with no database configured failed in four test files: their clean-up hook closed a connection pool that had never connected | Test fault, fixed in this cycle: the hooks now ignore a pool that never connected, so unit tests need no database |
| OBS-04 | After the security fixes, E2E-02 failed in every full run: the browser was still signed in when it opened `/login` | Test fault, fixed: the test waited for the URL to match `/login` *or* `/`, and `/` matched at once, before sign-out had finished. It now waits for the sign-in form. Two full runs then passed (9/9). The sign-out code itself was correct |

## 4. Bug report template

```
ID: DEF-nn          Date:            Reporter:
Severity: Critical / Major / Minor / Trivial
Requirement: FR-.. / NFR-..
Environment: commit, browser, account used
Steps to reproduce: 1. … 2. … 3. …
Expected:
Actual:            (attach screenshot; Network tab status of the failing request)
Fix commit:        Verified by test case:
```

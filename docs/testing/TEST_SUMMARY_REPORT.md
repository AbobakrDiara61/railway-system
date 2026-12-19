# Rail Egypt — Test Summary Report

| | |
|---|---|
| **Identifier** | RE-TSR-1.2 (1.1 added security testing; 1.2 adds white-box testing) |
| **Test plan** | [RE-TP-2.0](TEST_PLAN.md) |
| **Test cycle** | 13 December 2026, with a white-box cycle and a full re-run on 19 December 2026 (final runs before submission) |
| **Build under test** | Branch `dev` (based on commit `ba58637`) plus the test work in this cycle, which added the `utils/codes` and `services/bookingRules` modules, and the fixes from security testing (`4b6bbef`). Docker images rebuilt on 13 Dec 2026 and again on 19 Dec 2026, after the white-box tests were added; on 19 Dec every suite was run again on that build |

## 1. Summary

All **157** automated test cases passed: 113 unit (23 of them white-box), 9 integration, 9 end-to-end in the browser, 23 security and 3 performance cases. One more white-box test, WB-P6, is marked *ignored* on purpose: it waits for the planned per-class pricing (EV-09) and is not counted. All four performance requirements (NFR-P01 … P04) are met with a wide margin. The unit, integration and security suites together cover **88.8 %** of the backend lines and **84.1 %** of its branches. The defect log records **32** defects, all closed. None is open.

**Security testing** (attack suite, OWASP ZAP scan, `npm audit`) found 6 of these defects. One was critical: the Docker stack signed sessions with a secret that is public in the repository. All six are fixed and re-tested. Details: [SECURITY_TEST_REPORT.md](SECURITY_TEST_REPORT.md).

Six of the seven exit criteria are met. The seventh, UAT sign-off, is waiting for the team's UAT session ([UAT_CHECKLIST.md](UAT_CHECKLIST.md)). **Recommendation:** the system is ready for acceptance testing. When UAT is signed, testing is complete.

## 2. What was tested

| Level | Cases | Passed | Failed | Log |
|---|---|---|---|---|
| Unit (`backend/tests`, `node:test`), white-box WB-… included | 113 | 113 | 0 | [unit-test-run.txt](evidence/unit-test-run.txt) |
| Integration (live API + MySQL) | 9 | 9 | 0 | [integration-test-run.txt](evidence/integration-test-run.txt) |
| System: E2E (Playwright, Chromium) | 9 | 9 | 0 | [e2e-test-run.txt](evidence/e2e-test-run.txt), [screenshots](evidence/e2e/) |
| System: security (OWASP Top 10 attacks) | 23 | 23 | 0 | [security-test-run.txt](evidence/security/security-test-run.txt), [security-ratelimit-run.txt](evidence/security/security-ratelimit-run.txt) |
| System: performance (load script; PERF-03 is E2E-09) | 3 | 3 | 0 | [nfr-results.md](evidence/performance/nfr-results.md) |
| **Total** | **157** | **157** | **0** | |

Every case, with its technique and requirement, is listed in [TEST_CASES.md](TEST_CASES.md).

**New on 19 Dec: white-box testing.** 23 test cases (WB-C1 … C9, WB-T1 … T6, WB-P1 … P5, WB-M1 … M3) derived from the control-flow graphs of `assertCancellable`, `assertTextFields` and `pricePerSeat`: statement coverage first, then branch coverage, loop coverage and independent paths, plus mocks (`mock.fn`, `mock.method`, mocked clock). Details: [WHITE_BOX_TESTING.md](WHITE_BOX_TESTING.md).

**New in the 13 Dec cycle.**
- **38 unit tests for validation, codes, pricing, booking rules and errors:**
  - UT-VAL-01 … 10 (input validation);
  - UT-AUTH-01 … 09 (codes, cookie and roles);
  - UT-PRC-01 … 06 (pricing);
  - UT-BKG-01 … 09 (booking rules);
  - UT-ERR-01 … 04 (error handling).
- **Designed with named techniques:** 24 cases use equivalence partitioning, 11 use boundary values and 3 use decision tables.
- **The Playwright E2E suite** (E2E-01 … E2E-09).
- **The load test** for NFR-P01, P02 and P04.
- **The coverage reports.**
- **Security testing:**
  - the attack suite ST-01 … ST-23;
  - an OWASP ZAP baseline scan, before and after the fixes;
  - `npm audit` of all three npm projects;
  - 5 unit tests for the fixes: UT-VAL-11, 12 and UT-SEC-01 … 03.

## 3. Coverage (white-box)

Measured with c8 (V8 coverage) over all 65 files in `backend/src`; files that no test loads count as 0 %. The statement and branch coverage of single functions, worked by hand from their control-flow graphs, is in [WHITE_BOX_TESTING.md](WHITE_BOX_TESTING.md).

| Run | Lines | Branches | Functions | Report |
|---|---|---|---|---|
| Unit tests only (`npm run test:coverage`) | 59.5 % (3,445 / 5,790) | 81.1 % (849 / 1,047) | 69.5 % | [coverage/unit/index.html](coverage/unit/index.html) |
| Unit + integration + security, with the server under c8 (`npm run test:coverage:system`) | **88.8 %** (5,143 / 5,790) | **84.1 %** (1,060 / 1,260) | 68.7 % | [coverage/system/index.html](coverage/system/index.html) |

![Coverage report, unit + integration + security](evidence/coverage-system.png)

*Coverage report summary, unit + integration + security run (`coverage/system/index.html`). The unit-only summary is [evidence/coverage-unit.png](evidence/coverage-unit.png).*

**Business-rule modules (unit tests alone).**

| Module | Lines | Branches |
|---|---|---|
| `utils/validate.js` | 100 % | 97.7 % |
| `config/pricing.js` | 100 % | 100 % |
| `services/bookingRules.js` | 100 % | 100 % |
| `utils/codes.js` | 100 % | 100 % |
| `config/jwtSecret.js` | 100 % | 100 % |
| `middlewares/roleMiddleware.js` | 100 % | 100 % |
| `middlewares/errorHandler.js` | 100 % | 90 % |
| `services/routing/paretoRaptor.js` | 97.0 % | 92.6 % |

**Lowest system coverage.** The least-covered files are the administration controllers for carriages, routes, stations and trains (55–71 % lines). The automated suites do not drive these screens; they are checked by UAT-07 … UAT-12.

The function percentage is lower than the line percentage for two reasons:
- V8 also counts small callbacks inside SQL helpers and route files as functions;
- files that no test loads add their functions to the total.

## 4. Performance (NFR-P01 … P04)

**Environment.** Run of 19 Dec 2026. The Docker stack ran on an AMD Ryzen 7 9800X3D, with the client on the same machine. The fixture was a 500-seat carriage and ten passenger sessions.

| Req. | Measurement | Median | p95 | Worst | Limit | Result |
|---|---|---|---|---|---|---|
| NFR-P01 | Seat availability, 500 seats, 1 session | 4.3 ms | 4.9 ms | 5.4 ms | 2,000 ms | Pass |
| NFR-P01 | Same, 10 sessions at once | 19.5 ms | 61.2 ms | 84.8 ms | 2,000 ms | Pass |
| NFR-P02 | Create booking, 1 seat | 6.4 ms | 7.4 ms | 9.6 ms | 3,000 ms | Pass |
| NFR-P02 | Create booking, 10 seats | 6.6 ms | 7.1 ms | 7.1 ms | 3,000 ms | Pass |
| NFR-P03 | Search page render after the data arrives (5 loads, 2,514 results) | — | — | 31 ms | 2,000 ms | Pass |
| NFR-P04 | 10 sessions booking different seats at once (100 bookings) | 33.8 ms | 49 ms | 53.7 ms | 3,000 ms | Pass |

![Measured time against each performance limit](evidence/performance/nfr-limits.png)

**NFR-P04, correctness under load.**
- **Different seats:** 100 of 100 concurrent bookings succeeded.
- **Same-seat races:** in 10 races of 10 sessions for one seat, exactly one booking won each time (10 × 201, 90 × 409).
- **No server errors or deadlocks.**
- **Slowdown:** latency under ten sessions rose about 6.6× at p95 (7.4 → 49 ms), still about 60× below the limit.

**NFR-P03, client-side work.** Filtering, sorting, the search box and paging sent **no** API request.

## 5. Defects

| Severity | Found | Closed | Open |
|---|---|---|---|
| Critical | 5 | 5 | 0 |
| Major | 20 | 20 | 0 |
| Minor | 7 | 7 | 0 |

- **Who found them:** code reviews and SRS audits found 17 of the 32 defects; running the system found 8, the integration suite 1, and security testing 6 (DEF-26 … 31). DEF-32 (14 Dec) was a regression from the DEF-30 dependency upgrade: after a database restart the backend could not log in to MySQL.
- **Regression guard:** each closed defect names the test case that now guards it.
- **Not defects:** four observations from this cycle are recorded as such (OBS-01 … 04).
- Details: [DEFECT_LOG.md](DEFECT_LOG.md).

## 6. Deviations and incidents

1. **Rate limit during repeated runs.** The third E2E run in one hour stopped at sign-in with HTTP 429. This is NFR-S08 working as specified (20 auth requests per hour per IP). The test plan now restarts the backend before E2E and load runs (§7.1).
2. **Unit tests needed a database.** Four test files failed their clean-up hook when no database was configured (OBS-03). Fixed in this cycle: the hooks now ignore a pool that never connected, so the unit suite runs without a database.
3. **Code refactored to make it testable.** To unit-test the code checks and booking rules without a database, two pure modules were taken out of the controllers. The controllers keep the same behaviour, which the unchanged integration and E2E suites confirm:
   - `utils/codes.js` (code generation, expiry and comparison);
   - `services/bookingRules.js` (seat parsing, booking window, price quote, cancellation rule).
4. **Seed data and time of day.** The first E2E search, for *today*, found no journeys late in the evening. E2E-03 now searches for tomorrow.
5. **Code changed by security testing.** The six security fixes (`4b6bbef`) changed the backend, `nginx.conf`, `docker-compose.yml` and the package lockfiles. Every suite was therefore run again on the fixed build, the load test included; all figures in this report come from that run.
6. **A flaky E2E case.** After the fixes, E2E-02 failed in every full run (OBS-04). The cause was in the test, not in the system: it accepted the home page URL as "signed out", so it continued before sign-out had finished. The test was corrected, and two full runs then passed 9/9.

## 7. Exit criteria

| # | Criterion (Test plan §7.2) | Target | Actual | Met |
|---|---|---|---|---|
| X1 | Automated cases passed | 100 % | 157 / 157 | Yes |
| X2 | Every *Must* FR has a passing test or UAT item | 100 % | 25 / 25 FRs traced | Yes |
| X3 | NFR-P01 … P04 measured and within limits | 4 / 4 | 4 / 4 | Yes |
| X4 | Open Critical or Major defects | 0 | 0 | Yes |
| X5 | Business-rule modules, line coverage | 100 % | 100 % (six modules) | Yes |
| X6 | Backend line coverage, unit + integration | ≥ 80 % | 88.8 % (unit + integration + security) | Yes |
| X7 | UAT checklist signed by two or more members | Signed | Pending | **No** (scheduled) |

## 8. Residual risks

| Risk | Note |
|---|---|
| Administration screens (FR-13 … FR-16, FR-19) are verified by UAT only | Covered by UAT-07 … UAT-13; low business risk, because the same API is used by the load-test fixture |
| E-mail flows (FR-04, FR-21) are not tested end-to-end | The code logic is unit-tested (UT-AUTH-01 … 05); the e-mail steps need a Brevo key (UAT-03, UAT-04) |
| AI delay service container | Out of scope; the backend's fallback is tested (UT-RP-08, UT-RPC-06) |
| Only Chromium is automated | Firefox and Edge are covered by UAT-17 |
| Security residual risks R1 … R5 | Direct backend port trusts `X-Forwarded-For` (bound to 127.0.0.1); tokens valid until expiry after sign-out; React Router 6 advisories; inline styles in the CSP; no HTTPS in Compose. See [SECURITY_TEST_REPORT.md §6](SECURITY_TEST_REPORT.md#6-residual-risks) |
| Performance measured on one strong machine | Every margin is at least 20×, so a slower server still meets the limits |

## 9. How to reproduce

```bash
docker compose up -d --build                         # stack with seeded data
docker exec rail-backend npm test                    # unit
docker exec -e API_BASE_URL=http://localhost:5000/api rail-backend npm run test:integration
docker restart rail-backend                          # reset the auth rate limit (NFR-S08)
docker exec -e API_BASE_URL=http://localhost:5000/api -e FRONTEND_URL=http://frontend \
  -e JWT_ACCESS_SECRET="$JWT_SECRET" rail-backend npm run test:security      # security (restart before E2E)
docker run --rm --network host zaproxy/zap-stable zap-baseline.py -t http://localhost:5173
docker restart rail-backend
cd e2e && npm install && npx playwright install chromium && npm test     # E2E + NFR-P03
cd ../backend && npm install && npm run load         # NFR-P01, P02, P04
npm run test:coverage && npm run test:coverage:system                    # coverage (needs MySQL on :3307)
```

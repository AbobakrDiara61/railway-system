# Rail Egypt — Test Summary Report

| | |
|---|---|
| **Identifier** | RE-TSR-1.0 |
| **Test plan** | [RE-TP-2.0](TEST_PLAN.md) |
| **Test cycle** | 13 December 2026 (final cycle before submission) |
| **Build under test** | Branch `dev` (based on commit `ba58637`) plus the test work in this cycle, which added the `utils/codes` and `services/bookingRules` modules. Docker images rebuilt on 13 Dec 2026 |

## 1. Summary

All **104** automated test cases passed: 83 unit, 9 integration, 9 end-to-end in the browser, and 3 performance cases. All four performance requirements (NFR-P01 … P04) are met with a wide margin. Unit plus integration tests cover **86.7 %** of the backend lines and **82.3 %** of its branches. The defect log records **25** defects, all closed. None is open.

Six of the seven exit criteria are met. The seventh, UAT sign-off, is waiting for the team's UAT session ([UAT_CHECKLIST.md](UAT_CHECKLIST.md)). **Recommendation:** the system is ready for acceptance testing. When UAT is signed, testing is complete.

## 2. What was tested

| Level | Cases | Passed | Failed | Log |
|---|---|---|---|---|
| Unit (`backend/tests`, `node:test`) | 83 | 83 | 0 | [unit-test-run.txt](evidence/unit-test-run.txt) |
| Integration (live API + MySQL) | 9 | 9 | 0 | [integration-test-run.txt](evidence/integration-test-run.txt) |
| System: E2E (Playwright, Chromium) | 9 | 9 | 0 | [e2e-test-run.txt](evidence/e2e-test-run.txt), [screenshots](evidence/e2e/) |
| System: performance (load script; PERF-03 is E2E-09) | 3 | 3 | 0 | [nfr-results.md](evidence/performance/nfr-results.md) |
| **Total** | **104** | **104** | **0** | |

Every case, with its technique and requirement, is listed in [TEST_CASES.md](TEST_CASES.md).

**New in this cycle.**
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

## 3. Coverage (white-box)

Measured with c8 (V8 coverage) over all 62 files in `backend/src`; files that no test loads count as 0 %.

| Run | Lines | Branches | Functions | Report |
|---|---|---|---|---|
| Unit tests only (`npm run test:coverage`) | 58.1 % (3,214 / 5,531) | 79.2 % (753 / 951) | 68.5 % | [coverage/unit/index.html](coverage/unit/index.html) |
| Unit + integration, with the server under c8 (`npm run test:coverage:system`) | **86.7 %** (4,798 / 5,531) | **82.3 %** (915 / 1,112) | 61.7 % | [coverage/system/index.html](coverage/system/index.html) |

![Coverage report, unit + integration](evidence/coverage-system.png)

*Coverage report summary, unit + integration run (`coverage/system/index.html`). The unit-only summary is [evidence/coverage-unit.png](evidence/coverage-unit.png).*

**Business-rule modules (unit tests alone).**

| Module | Lines | Branches |
|---|---|---|
| `utils/validate.js` | 100 % | 97.3 % |
| `config/pricing.js` | 100 % | 100 % |
| `services/bookingRules.js` | 100 % | 100 % |
| `utils/codes.js` | 100 % | 100 % |
| `middlewares/roleMiddleware.js` | 100 % | 100 % |
| `middlewares/errorHandler.js` | 100 % | 90 % |
| `services/routing/paretoRaptor.js` | 98.2 % | 94.4 % |

**Lowest system coverage.** The least-covered files are the administration controllers for carriages, routes, stations, trains and users (54–72 % lines). The automated suites do not drive these screens; they are checked by UAT-07 … UAT-12.

The function percentage is lower than the line percentage for two reasons:
- V8 also counts small callbacks inside SQL helpers and route files as functions;
- files that no test loads add their functions to the total.

## 4. Performance (NFR-P01 … P04)

**Environment.** The Docker stack ran on an AMD Ryzen 7 9800X3D, with the client on the same machine. The fixture was a 500-seat carriage and ten passenger sessions.

| Req. | Measurement | Median | p95 | Worst | Limit | Result |
|---|---|---|---|---|---|---|
| NFR-P01 | Seat availability, 500 seats, 1 session | 5.8 ms | 7.6 ms | 10.8 ms | 2,000 ms | Pass |
| NFR-P01 | Same, 10 sessions at once | 26.8 ms | 61.4 ms | 87.1 ms | 2,000 ms | Pass |
| NFR-P02 | Create booking, 1 seat | 7.8 ms | 9.7 ms | 10.1 ms | 3,000 ms | Pass |
| NFR-P02 | Create booking, 10 seats | 8.7 ms | 9.8 ms | 9.8 ms | 3,000 ms | Pass |
| NFR-P03 | Search page render after the data arrives (5 loads, 408 results) | — | — | 43.5 ms | 2,000 ms | Pass |
| NFR-P04 | 10 sessions booking different seats at once (100 bookings) | 45.7 ms | 63.6 ms | 70.6 ms | 3,000 ms | Pass |

**NFR-P04, correctness under load.**
- **Different seats:** 100 of 100 concurrent bookings succeeded.
- **Same-seat races:** in 10 races of 10 sessions for one seat, exactly one booking won each time (10 × 201, 90 × 409).
- **No server errors or deadlocks.**
- **Slowdown:** latency under ten sessions rose about 6.6× at p95 (9.7 → 63.6 ms), still about 47× below the limit.

**NFR-P03, client-side work.** Filtering, sorting, the search box and paging sent **no** API request.

## 5. Defects

| Severity | Found | Closed | Open |
|---|---|---|---|
| Critical | 4 | 4 | 0 |
| Major | 17 | 17 | 0 |
| Minor | 4 | 4 | 0 |

- **Who found them:** code reviews and SRS audits found 17 of the 25 defects; running the system found 7, and the integration suite 1.
- **Regression guard:** each closed defect names the test case that now guards it.
- **Not defects:** three observations from this cycle are recorded as such (OBS-01 … 03).
- Details: [DEFECT_LOG.md](DEFECT_LOG.md).

## 6. Deviations and incidents

1. **Rate limit during repeated runs.** The third E2E run in one hour stopped at sign-in with HTTP 429. This is NFR-S08 working as specified (20 auth requests per hour per IP). The test plan now restarts the backend before E2E and load runs (§7.1).
2. **Unit tests needed a database.** Four test files failed their clean-up hook when no database was configured (OBS-03). Fixed in this cycle: the hooks now ignore a pool that never connected, so the unit suite runs without a database.
3. **Code refactored to make it testable.** To unit-test the code checks and booking rules without a database, two pure modules were taken out of the controllers. The controllers keep the same behaviour, which the unchanged integration and E2E suites confirm:
   - `utils/codes.js` (code generation, expiry and comparison);
   - `services/bookingRules.js` (seat parsing, booking window, price quote, cancellation rule).
4. **Seed data and time of day.** The first E2E search, for *today*, found no journeys late in the evening. E2E-03 now searches for tomorrow.

## 7. Exit criteria

| # | Criterion (Test plan §7.2) | Target | Actual | Met |
|---|---|---|---|---|
| X1 | Automated cases passed | 100 % | 104 / 104 | Yes |
| X2 | Every *Must* FR has a passing test or UAT item | 100 % | 25 / 25 FRs traced | Yes |
| X3 | NFR-P01 … P04 measured and within limits | 4 / 4 | 4 / 4 | Yes |
| X4 | Open Critical or Major defects | 0 | 0 | Yes |
| X5 | Business-rule modules, line coverage | 100 % | 100 % (six modules) | Yes |
| X6 | Backend line coverage, unit + integration | ≥ 80 % | 86.7 % | Yes |
| X7 | UAT checklist signed by two or more members | Signed | Pending | **No** (scheduled) |

## 8. Residual risks

| Risk | Note |
|---|---|
| Administration screens (FR-13 … FR-16, FR-19) are verified by UAT only | Covered by UAT-07 … UAT-13; low business risk, because the same API is used by the load-test fixture |
| E-mail flows (FR-04, FR-21) are not tested end-to-end | The code logic is unit-tested (UT-AUTH-01 … 05); the e-mail steps need a Brevo key (UAT-03, UAT-04) |
| AI delay service container | Out of scope; the backend's fallback is tested (UT-RP-08, UT-RPC-06) |
| Only Chromium is automated | Firefox and Edge are covered by UAT-17 |
| Performance measured on one strong machine | Every margin is at least 20×, so a slower server still meets the limits |

## 9. How to reproduce

```bash
docker compose up -d --build                         # stack with seeded data
docker exec rail-backend npm test                    # unit
docker exec -e API_BASE_URL=http://localhost:5000/api rail-backend npm run test:integration
docker restart rail-backend                          # reset the auth rate limit (NFR-S08)
cd e2e && npm install && npx playwright install chromium && npm test     # E2E + NFR-P03
cd ../backend && npm install && npm run load         # NFR-P01, P02, P04
npm run test:coverage && npm run test:coverage:system                    # coverage (needs MySQL on :3307)
```

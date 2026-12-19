# Rail Egypt — Test Plan

| | |
|---|---|
| **Identifier** | RE-TP-2.0 |
| **Version** | 2.0 (December 2026). Replaces the manual checklist v1.0 |
| **Follows** | IEEE 829 test plan outline (adapted for a course project) |
| **Related** | [SRS v1.7](../SRS_Rail_Egypt.md) · [Test cases](TEST_CASES.md) · [Traceability matrix](TRACEABILITY_MATRIX.md) · [Defect log](DEFECT_LOG.md) · [Test summary report](TEST_SUMMARY_REPORT.md) · [UAT checklist](UAT_CHECKLIST.md) |

## 1. Introduction

This plan states how Rail Egypt is tested, at which levels, with which techniques, and when testing is finished. It covers the backend API, the React frontend as a user sees it, and the performance requirements in SRS §9.1. Results are in the [Test Summary Report](TEST_SUMMARY_REPORT.md).

## 2. Test items

| Item | Version under test |
|---|---|
| Backend (Express 5, Node 20, `backend/src`) | Git branch `dev`, Docker image `rail-backend` |
| Frontend (React 18 + Vite, `frontend/src`) | Docker image `rail-frontend` (nginx) |
| Database (MySQL 8, `schema.sql` + migrations 004–006 + `docker/seed.sql`) | Docker container `rail-mysql` |
| Optional AI delay service (`ai-service/`) | Not under test (see §4.2) |

## 3. Features to be tested

All functional requirements FR-01 … FR-25 and the measurable non-functional requirements (performance NFR-P01 … P04, security NFR-S01 … S14, reliability NFR-R02 … R06, NFR-M04). The [traceability matrix](TRACEABILITY_MATRIX.md) maps each one to its test cases.

**Security testing** attacks every control in [SECURITY.md](../SECURITY.md) on the running stack, grouped by the OWASP Top 10 (2021). It also scans the web front end with OWASP ZAP (baseline, passive) and audits third-party packages with `npm audit`. Out of scope: load-based denial of service, the host and Docker, and the AI container. Method and results: [SECURITY_TEST_REPORT.md](SECURITY_TEST_REPORT.md).

## 4. Features not to be tested

1. **The Python AI service.** It is optional. The backend's fallback to historical averages is tested instead (UT-RP-08, UT-RPC-06).
2. **Real email delivery.** It is off without a Brevo key. Because of this, the full OTP and password-reset flow by email is checked in UAT (UAT-03, UAT-04), and the code logic is unit-tested.
3. **Real payments.** Payment is simulated (constraint C-07); only the card-format checks and payment status are tested.
4. **Browsers other than Chromium**, and phone layouts. These are part of UAT only.

## 5. Approach

### 5.1 Test levels (V-model)

| Level | Checks against | Tool | Where | How to run |
|---|---|---|---|---|
| **Unit** | Detailed design: one function or module, no database or network | `node:test` | `backend/tests/*.test.js` | `cd backend && npm test` |
| **Integration** | Architecture: HTTP → route → middleware → controller → repository → MySQL | `node:test` + `fetch` | `backend/tests/api.integration.test.js` | `API_BASE_URL=http://localhost:5000/api npm run test:integration` |
| **System (E2E)** | SRS functional requirements, through the real browser UI | Playwright 1.66 (Chromium) | `e2e/tests/*.spec.js` | `cd e2e && npm install && npx playwright install chromium && npm test` |
| **System (performance)** | SRS NFR-P01 … P04 | Load script (`fetch`) + Playwright | `backend/benchmarks/nfr-load.js`, `e2e/tests/performance.spec.js` | `cd backend && npm run load` |
| **System (security)** | SRS NFR-S01 … S14 and the controls in SECURITY.md, by attacking them | `node:test` + `fetch`, OWASP ZAP, `npm audit` | `backend/tests/security.test.js`, `security-ratelimit.test.js` | `npm run test:security` with `API_BASE_URL`, `FRONTEND_URL` and `JWT_ACCESS_SECRET` set; restart the backend before and after |
| **Acceptance (UAT)** | User objectives and SRS scenarios, by people | Checklist | [UAT_CHECKLIST.md](UAT_CHECKLIST.md) | Team members, signed |
| **Regression** | Everything above, after each change | Same suites | — | Run all suites before every merge into `dev` |

### 5.2 Test design techniques

Each test name starts with its case ID, and, where a technique was used to choose the inputs, a tag:

| Tag | Technique | Example |
|---|---|---|
| **[EP]** | Equivalence partitioning: one value from each valid and invalid class | UT-VAL-07 has one invalid class for each password rule it breaks (no uppercase, no number …) |
| **[BVA]** | Boundary value analysis: values on and next to each limit | UT-BKG-01 books 0 / 1 / 10 / 11 seats; UT-VAL-09 uses national IDs of 13 / 14 / 15 digits; UT-AUTH-03 checks a code 1 ms before, at and after expiry |
| **[DT]** | Decision table: every combination of conditions is one rule | UT-BKG-06 combines journey status × departure × train status; UT-BKG-08 combines booking state × requester × departure; UT-AUTH-09 combines role × guard |
| **[ST]** | State transition: allowed and refused status changes | UT-JRN-01 (scheduled/active → completed; cancelled stays); IT-07 (confirmed → cancelled, and cancelling twice is refused) |
| **[B2B]** | Back-to-back testing: two independent implementations must agree | UT-RAP-01 checks that McRAPTOR and the reference Time-Expanded Dijkstra find the same best cost |
| **[WB]** | White-box: control-flow graph, V(G), one test per independent path; a statement-coverage set first, then a branch-coverage set; loops run 0, 1 and many times. Mocks (`mock.fn`, `mock.method`, mocked clock) replace dependencies | WB-C1 … C9 (`assertCancellable`), WB-T1 … T6 (a loop), WB-P1 … P5, WB-M1 … M3; see [WHITE_BOX_TESTING.md](WHITE_BOX_TESTING.md) |
| *(coverage)* | Statement and branch coverage of the whole backend measured with c8 (V8 coverage) | `npm run test:coverage`, `npm run test:coverage:system` → [coverage/](coverage/) |
| *(static)* | Code review of every branch before merging; the SRS-against-code audits (see [DEFECT_LOG.md](DEFECT_LOG.md)) | — |

### 5.3 Test data

- **Seed data** (`docker/seed.sql`):
  - accounts `admin@rail.eg` (super admin), `manager@rail.eg` (admin) and `passenger@rail.eg`;
  - 767 journeys whose dates are relative to today.
- **Accounts created by the tests.** Each automated suite creates its own accounts and fixtures with unique e-mails and national IDs, and deletes them at the end:
  - integration: `it-*@test.eg`;
  - E2E: `e2e-*@test.eg`;
  - load test: `load-*@test.eg`, plus a temporary `LOAD-*` train with one 500-seat carriage.
- **No leftover data.** After a run, a database query finds no leftover test accounts, trains or carriages (checked on 13 Dec 2026).

## 6. Pass/fail criteria for a test item

- **Automated case:** it passes when every assertion holds, and fails on any failed assertion, error or timeout.
- **Performance case:** it passes when the worst measured time is below the SRS limit and the stated correctness checks hold (no 5xx; exactly one winner in a seat race).
- **UAT item:** it passes when the tester ticks it and signs.

## 7. Entry and exit criteria

### 7.1 Entry criteria (before a test cycle starts)

1. The code is merged into `dev` and builds: `docker compose up -d --build` starts all three containers, and `GET /api/health` returns 200.
2. The database holds a fresh seed, or one cleaned by the suites themselves.
3. Unit tests pass locally before the integration, E2E and load suites run.
4. The backend has been restarted within the last hour before the E2E and load suites. The auth rate limit (NFR-S08) allows 20 sign-ins or registrations per hour per IP.

### 7.2 Exit criteria (testing is complete)

| # | Criterion | Target |
|---|---|---|
| X1 | Automated test cases passed | 100 % (no failing case) |
| X2 | Every *Must* functional requirement has at least one passing test case or a UAT item | 100 % |
| X3 | Performance requirements NFR-P01 … P04 measured and within their limits | 4 / 4 |
| X4 | Open defects of severity *Critical* or *Major* | 0 |
| X5 | Line coverage of the unit-tested business-rule modules (`validate`, `pricing`, `bookingRules`, `codes`, `roleMiddleware`, `errorHandler`) | 100 % |
| X6 | Line coverage of the backend under unit + integration tests | ≥ 80 % |
| X7 | UAT checklist signed by at least two team members | Signed |

## 8. Suspension and resumption

- **Suspension.** Stop a cycle when:
  - the stack does not start; or
  - more than 20 % of the cases fail for one shared cause (for example, the database is down or a seed is missing); or
  - the auth rate limit is reached (429 on sign-in).
- **Resumption.** Fix the cause, restart the backend, and re-run the whole cycle from unit tests upwards.

## 9. Test deliverables

| Deliverable | File |
|---|---|
| Test plan | this document |
| Test case specification with results | [TEST_CASES.md](TEST_CASES.md) |
| Requirements traceability matrix | [TRACEABILITY_MATRIX.md](TRACEABILITY_MATRIX.md) |
| Defect log | [DEFECT_LOG.md](DEFECT_LOG.md) |
| Test summary report | [TEST_SUMMARY_REPORT.md](TEST_SUMMARY_REPORT.md) |
| Security test report, scan reports and audit logs | [SECURITY_TEST_REPORT.md](SECURITY_TEST_REPORT.md), [evidence/security/](evidence/security/) |
| UAT checklist and sign-off | [UAT_CHECKLIST.md](UAT_CHECKLIST.md) |
| Execution logs | [evidence/unit-test-run.txt](evidence/unit-test-run.txt), [evidence/integration-test-run.txt](evidence/integration-test-run.txt), [evidence/e2e-test-run.txt](evidence/e2e-test-run.txt), [evidence/coverage-system-run.txt](evidence/coverage-system-run.txt) |
| E2E screenshots | [evidence/e2e/](evidence/e2e/) |
| Performance results | [evidence/performance/](evidence/performance/) |
| White-box analysis and figures | [WHITE_BOX_TESTING.md](WHITE_BOX_TESTING.md), [evidence/white-box/](evidence/white-box/) |
| Coverage reports (HTML, with summary screenshots) | [coverage/unit/index.html](coverage/unit/index.html), [coverage/system/index.html](coverage/system/index.html), [evidence/coverage-unit.png](evidence/coverage-unit.png), [evidence/coverage-system.png](evidence/coverage-system.png) |

## 10. Environment

| Part | Value |
|---|---|
| Host | AMD Ryzen 7 9800X3D (16 threads), Windows + WSL2 (Linux 6.18), Docker |
| Containers | `rail-mysql` (MySQL 8, TZ Africa/Cairo), `rail-backend` (node:20-alpine), `rail-frontend` (nginx serving the Vite build) |
| Test runners | Node 20.20 inside `rail-backend`, and Node 24.15 on the host for coverage and the load test |
| Browser | Chromium (Playwright build 1259), 1400 × 900, headless |

## 11. Responsibilities

| Role | Duty |
|---|---|
| Developer of a change | Writes or updates its unit and integration tests; runs the regression suites before merging |
| Test lead | Keeps this plan, the traceability matrix and the defect log; runs the E2E and performance cycles; writes the summary report |
| Team members (testers) | Run the UAT checklist and sign it |

## 12. Schedule

| Activity | When |
|---|---|
| Unit and integration tests written with each feature | May – Dec 2026 |
| SRS-against-code audits (static testing) | 12–13 Dec 2026 |
| Unit tests for auth, codes, booking rules and validators; E2E suite; coverage; load test | 13 Dec 2026 |
| Security testing (attack suite, ZAP scan, dependency audit), fixes and full regression run | 13 Dec 2026 |
| White-box tests (CFG, statement and branch coverage, mocks); full re-run of every suite | 19 Dec 2026 |
| UAT session | Before the final submission |

## 13. Risks and contingencies

| Risk | Mitigation |
|---|---|
| The suites share one database, so tests could interfere | Each suite creates its own data with unique keys and removes it; Playwright runs one worker |
| Seed journeys are relative to today, so a search late in the day finds nothing left | E2E-03 searches for tomorrow |
| The auth rate limit stops repeated runs | Restart the backend before E2E and load runs (§7.1) |
| Load results depend on the machine | The environment is recorded with every result file; the limits have a margin of over 20× |

# Rail Egypt — Requirements Traceability Matrix

This matrix traces every requirement in [SRS v1.7](../SRS_Rail_Egypt.md) to the test cases that verify it.

- **Test cases:** their IDs and results are in [TEST_CASES.md](TEST_CASES.md). Security cases (ST-xx) are explained in the [Security Test Report](SECURITY_TEST_REPORT.md). UAT items are in [UAT_CHECKLIST.md](UAT_CHECKLIST.md).
- **Verification method:** **T** = automated test, **D** = demonstration (UAT by a person), **I** = inspection (code review), **A** = analysis (measurement or benchmark).
- **Status:**
  - **Verified:** automated tests pass.
  - **Partly verified:** automated tests cover part of the requirement; the rest is in UAT.
  - **UAT:** checked by people only.

## 1. Functional requirements

| FR | Requirement | Priority | Unit | Integration | System (E2E) | UAT | Method | Status |
|---|---|---|---|---|---|---|---|---|
| FR-01 | User registration | Must | UT-VAL-01, 03, 05, 08, 09, 10, WB-T1 … T6 | IT-03 | E2E-01 | UAT-01 | T, D | Verified |
| FR-02 | User login | Must | UT-AUTH-06 | IT-02 | E2E-02 | UAT-01 | T | Verified |
| FR-03 | User logout | Must | UT-AUTH-07 | — | E2E-02 | — | T | Verified |
| FR-04 | OTP e-mail verification and resend | Should | UT-AUTH-01 … 05 | IT-03 (wrong code → 400; unverified account usable) | — | UAT-03 | T, D | Partly verified: the e-mail step needs a Brevo key |
| FR-05 | Profile management and account deletion | Must | UT-AUTH-08, UT-VAL-11, WB-T1 … T6 | IT-03 (delete account) | E2E suite clean-up deletes its account; ST-14 (role and e-mail cannot be changed), ST-21 (deleted account's session refused) | UAT-05, UAT-06 | T, D | Partly verified: profile editing in UAT |
| FR-06 | Change password | Must | UT-VAL-06, 07 (password rules) | — | ST-10 (weak password refused), ST-22 (guessing limited) | UAT-05 | T, D | Partly verified |
| FR-07 | Journey search and filtering | Must | — | IT-04 | E2E-03, E2E-09 | UAT-02 | T | Verified |
| FR-08 | Seat availability display | Must | — | IT-04 (free seats listed) | E2E-04 | UAT-02 | T, A (PERF-01) | Verified |
| FR-09 | Booking creation | Must | UT-BKG-01 … 07, UT-PRC-01 … 06, UT-VAL-09, 10, WB-P1 … P5 | IT-05, IT-06 | E2E-04 | UAT-02 | T, A (PERF-02, 04) | Verified |
| FR-10 | Booking history and tracking | Must | — | IT-07 | E2E-06 | UAT-02 | T | Verified |
| FR-11 | Booking cancellation | Must | UT-BKG-08, 09, WB-C1 … C9 | IT-07, IT-08 | E2E-06, ST-11 (cannot cancel another passenger's booking) | — | T | Verified |
| FR-12 | View ticket details | Must | — | IT-07, IT-08 | E2E-05 | UAT-02 (print) | T, D | Verified |
| FR-13 | Admin: train management | Must | — | — | — | UAT-07 | D | UAT (the load test creates and deletes trains through this API as its setup) |
| FR-14 | Admin: carriage management | Must | — | — | — | UAT-08 | D | UAT (the load test creates a 500-seat carriage through this API) |
| FR-15 | Admin: station management | Must | — | — | — | UAT-09 | D | UAT |
| FR-16 | Admin: route management | Must | — | — | — | UAT-10 | D | UAT |
| FR-17 | Admin: journey management | Must | UT-BKG-06, UT-JRN-01, 02 | IT-09 (create, past date refused, Super-Admin-only delete) | E2E-07 | UAT-11 | T, D | Verified |
| FR-18 | Admin: user management | Must | — | IT-09 (passenger refused) | ST-12, ST-13 (an admin cannot delete the Super Admin) | UAT-12 | T, D | Partly verified |
| FR-19 | Admin: dashboard and reporting | Should | — | — | — | UAT-13 | D | UAT |
| FR-20 | Role-based access control | Must | UT-AUTH-09 | IT-04, IT-08, IT-09 | E2E-08, ST-05, ST-12, ST-13 | — | T | Verified |
| FR-21 | Password reset | Should | UT-AUTH-01 … 04 | — | — | UAT-04 | T, D | Partly verified: the e-mail step needs a Brevo key |
| FR-22 | Smart route recommendation | Could | UT-RP-01 … 15, UT-RPC-01 … 04, UT-RAP-01 … 07, WB-M1 … M3 | — | — | UAT-14 | T, A (NFR-P06) | Verified |
| FR-23 | Delay prediction and heatmap | Could | UT-RP-08, UT-RPC-05, 06 | — | — | UAT-14 | T | Verified (fallback path; the AI container is not under test) |
| FR-24 | Admin: booking oversight | Must | — | IT-08 (admin views and cancels any booking), IT-09 | — | UAT-15 | T, D | Partly verified |
| FR-25 | Journey assistant | Could | UT-CHAT-01 … 17 | — | — | UAT-16 | T, D | Verified |

**Summary.**

| Group | Count | Requirements |
|---|---|---|
| All functional requirements | 25 | 25 of 25 have at least one passing test or a UAT item (exit criterion X2) |
| Verified by automated tests | 14 | FR-01, 02, 03, 07, 08, 09, 10, 11, 12, 17, 20, 22, 23, 25 |
| Partly verified | 6 | FR-04, 05, 06, 18, 21, 24 |
| UAT only | 5 | FR-13, 14, 15, 16, 19 (the administration screens) |

## 2. Non-functional requirements

| NFR | Requirement (short) | Verified by | Method | Status |
|---|---|---|---|---|
| NFR-P01 | Seat availability < 2 s for up to 500 seats | PERF-01 | A | Verified: worst 85 ms |
| NFR-P02 | Booking transaction < 3 s | PERF-02 | A | Verified: worst 10 ms |
| NFR-P03 | Search results render < 2 s after data; client-side filtering | PERF-03 / E2E-09 | A, T | Verified: worst 31 ms, 0 requests |
| NFR-P04 | ≥ 10 concurrent booking sessions, no degradation or deadlock | PERF-04 | A | Verified: 100/100 booked, 0 server errors, one winner per seat race |
| NFR-P05 | AI wait ≤ 1.5 s; predictions cached 60 s | UT-RP-08 (fallback when the service is unreachable) | T, I | Partly verified: the timeout value is checked by inspection only |
| NFR-P06 | Route search ≤ 100 ms median at 2,500 stations | Benchmark in [ALGORITHM_ANALYSIS.md](../ALGORITHM_ANALYSIS.md) | A | Verified: 57 ms |
| NFR-S01 | bcrypt hashes, never exposed | UT-AUTH-08, IT-02, ST-20 | T, I | Verified (cost 10 by inspection) |
| NFR-S02 | JWT in an HttpOnly, SameSite=Strict cookie | UT-AUTH-06, IT-02, ST-07, ST-04 | T | Verified |
| NFR-S03 | Parameterised SQL only | ST-01 … 03 (injection in the login form, search filters and URL ids); code review of `backend/src/queries/*`: values always go through `?` placeholders, the only text put into SQL is allow-listed column names and fixed conditions | T, I | Verified |
| NFR-S04 | Role middleware on admin routes | UT-AUTH-09, IT-09, E2E-08, ST-05, ST-12, ST-13, ST-14 | T | Verified |
| NFR-S05 | Prices computed on the server only | UT-PRC-05, IT-05, ST-15 | T | Verified |
| NFR-S06 | Password strength rule | UT-VAL-06, 07, IT-03, ST-10 | T | Verified |
| NFR-S07 | No internal details in errors | UT-ERR-02, 03, ST-19, ST-03 | T | Verified |
| NFR-S08 | Rate limits | ST-23 (login: 20 per hour, forged `X-Forwarded-For` does not help), ST-22 (change password: 10 per 15 min) | T | Verified |
| NFR-S09 | Security headers | ST-16 (API, `helmet`), ST-17 (front end, nginx), OWASP ZAP baseline scan: 0 failures ([report](SECURITY_TEST_REPORT.md#4-owasp-zap-baseline-scan)) | T | Verified |
| NFR-S10 | JWT pinned to HS256, expires; deleted users lose access | ST-06 (forged, tampered, `alg: none`, HS512, expired, public-secret tokens), ST-21 (deleted account), UT-SEC-01 … 03 | T | Verified |
| NFR-S11 | No hashes or codes in responses | UT-AUTH-08, ST-20 | T | Verified |
| NFR-S12 | Same 404 for others' resources; same reset answer for any e-mail | ST-11, IT-08, ST-08 | T | Verified |
| NFR-S13 | CORS only from configured origins | ST-18 | T | Verified |
| NFR-S14 | Secure random codes that expire and burn on the first wrong try | UT-AUTH-01 … 05, ST-09 | T | Verified |
| NFR-R01 | Booking in one transaction, full rollback | IT-06 (a refused booking leaves nothing behind) | T, I | Partly verified |
| NFR-R02 | At most one live ticket per seat and journey | IT-05 (409), PERF-04 (10-way races) | T, A | Verified |
| NFR-R03 | Cancellation updates the booking and its tickets together | E2E-06 | T | Verified |
| NFR-R04 | Cancelled tickets are kept; the seat is re-bookable | IT-07 | T | Verified |
| NFR-R05 | An optional dependency failing does not fail the request | UT-RP-08, UT-RPC-06, UT-JRN-02 | T | Verified |
| NFR-R06 | Deleting a record in use → 409 | UT-ERR-02 | T | Partly verified (UAT-09 checks it on a real station) |
| NFR-A01 | One-command start | Every test cycle starts with `docker compose up -d --build` | D | Verified |
| NFR-A02 | Automatic restart, waits for a healthy database | Inspection of `docker-compose.yml` | I | Verified by inspection |
| NFR-A03 | `GET /api/health` | Polled by `npm run test:coverage:system` before it runs | T | Verified |
| NFR-U01 | Registration within 2 minutes | UAT-01 | D | UAT |
| NFR-U02 | Search and book within 5 minutes | UAT-02 | D | UAT |
| NFR-U03 | Descriptive error messages | UAT-01, UAT-02 | D | UAT |
| NFR-U04 | Booked, available and selected seats look different | E2E-04 (screenshot), UAT-02 | T, D | Verified |
| NFR-M01 … M03 | Layers, migrations, configuration in environment variables | Code review | I | Verified by inspection |
| NFR-M04 | `{ success, message, data }` envelope | IT-01, UT-ERR-01 | T | Verified |
| NFR-M05 | Automated tests with `npm test` and an integration suite | This test cycle | D | Verified |
| NFR-PO01 | Chrome, Firefox, Edge | E2E suite (Chromium); UAT-17 (Firefox, Edge) | T, D | Partly verified |
| NFR-PO02, PO03 | Node 18+ / Docker hosts | Tests ran on Node 20 (container) and Node 24 (host) | D | Verified |

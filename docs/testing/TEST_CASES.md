# Rail Egypt — Test Case Specification and Results

Each row is one test case. The **ID** is also the start of the test name in the code, so a row can be found with a text search. The **Result** column is taken from the recorded run logs in [evidence/](evidence/), not typed by hand. Techniques: **EP** equivalence partitioning, **BVA** boundary value analysis, **Decision table**, **State transition**, **Back-to-back** (two implementations compared), **White-box** (a path of the function's control-flow graph, chosen for statement, branch or loop coverage); *Functional* means a black-box check of the stated behaviour.

**Totals: 157 test cases, 157 passed, 0 failed.** Every suite was run again on 19 Dec 2026, on branch `dev` with the white-box tests. WB-P6 is ignored on purpose and not counted.

| Level | Cases | Passed | Log |
|---|---|---|---|
| Unit (white-box WB-… included) | 113 | 113 | [unit-test-run.txt](evidence/unit-test-run.txt) |
| Integration (API + MySQL) | 9 | 9 | [integration-test-run.txt](evidence/integration-test-run.txt) |
| System, E2E in the browser | 9 | 9 | [e2e-test-run.txt](evidence/e2e-test-run.txt), [screenshots](evidence/e2e/) |
| System, performance (PERF-03 is E2E-09, counted above) | 3 | 3 | [nfr-results.md](evidence/performance/nfr-results.md), [nfr-p03-results.json](evidence/performance/nfr-p03-results.json) |
| System, security (OWASP Top 10) | 23 | 23 | [security-test-run.txt](evidence/security/security-test-run.txt), [security-ratelimit-run.txt](evidence/security/security-ratelimit-run.txt), [report](SECURITY_TEST_REPORT.md) |

## 1. Unit test cases

Run: `cd backend && npm test` (or `docker exec rail-backend npm test`). No database or network is needed.

### UT-VAL — Input validators

Module under test: `utils/validate`

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| UT-VAL-01 | EP | FR-01 | requireFields: blank, whitespace, null and undefined are missing; 0 and "x" are present | **Pass** |
| UT-VAL-02 | EP | FR-01 | oneOf: allowed value in any case is accepted and normalised; others rejected | **Pass** |
| UT-VAL-03 | BVA | FR-01 | positiveNumber: 0 is rejected, the smallest positive and the max are accepted, max+1 rejected | **Pass** |
| UT-VAL-04 | EP | FR-01 | positiveNumber: non-numbers and fractions (when whole is required) are rejected | **Pass** |
| UT-VAL-05 | EP | FR-01 | validDate: ISO dates and date-times are valid; blank and garbage are not | **Pass** |
| UT-VAL-06 | BVA | NFR-S06 | password length: 7 characters rejected, 8 accepted (NFR-S06) | **Pass** |
| UT-VAL-07 | EP | NFR-S06 | password classes: each missing character class is its own invalid partition (NFR-S06) | **Pass** |
| UT-VAL-08 | EP | FR-01 | email: valid address accepted after normalising; malformed ones rejected | **Pass** |
| UT-VAL-09 | BVA | FR-01, FR-09 | national ID length: 13 and 15 digits rejected, 14 accepted | **Pass** |
| UT-VAL-10 | EP | FR-01, FR-09 | national ID content: letters, inner spaces and blanks rejected; surrounding spaces trimmed | **Pass** |
| UT-VAL-11 | EP | FR-01, FR-05, NFR-S07 | text fields: strings and numbers accepted; objects and arrays rejected (DEF-26) | **Pass** |
| UT-VAL-12 | Functional | NFR-S03, NFR-S07 | [EP][BVA] URL ids: positive whole numbers only (DEF-27) | **Pass** |

### UT-AUTH — Authentication: one-time codes, session cookie, public user view, roles

Module under test: `utils/codes`, `utils/auth`, `roleMiddleware`

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| UT-AUTH-01 | BVA | FR-04, FR-21 | generated codes are always 6 digits in 100000–999999 | **Pass** |
| UT-AUTH-02 | EP | FR-04, FR-21 | issued codes expire after the OTP (3 min) and reset (10 min) lifetimes | **Pass** |
| UT-AUTH-03 | BVA | FR-04, FR-21 | code expiry: valid 1 ms before expiry, invalid at and after expiry | **Pass** |
| UT-AUTH-04 | EP | FR-04, FR-21 | code value: wrong code, shorter/longer code, no stored code are all invalid | **Pass** |
| UT-AUTH-05 | EP | FR-04, FR-21 | constant-time comparison handles equal, different and different-length inputs | **Pass** |
| UT-AUTH-06 | EP | FR-02, NFR-S02 | session cookie: HttpOnly, SameSite=Strict JWT holding id, email and role (NFR-S02) | **Pass** |
| UT-AUTH-07 | EP | FR-03 | logout clears the same cookie | **Pass** |
| UT-AUTH-08 | EP | NFR-S01, FR-05 | the public user view never contains the hash or any code (NFR-S01) | **Pass** |
| UT-AUTH-09 | Decision table | FR-20, NFR-S04 | role checks: decision table of user role × required role (FR-20, NFR-S04) | **Pass** |

### UT-SEC — Session signing secret

Module under test: `config/jwtSecret`

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| UT-SEC-01 | EP | NFR-S02, NFR-S10 | a strong configured secret is used as it is | **Pass** |
| UT-SEC-02 | EP | NFR-S02, NFR-S10 | a missing, empty or public demo secret is replaced by a random one, with a warning | **Pass** |
| UT-SEC-03 | BVA | NFR-S02, NFR-S10 | secret length: 31 characters replaced, 32 kept | **Pass** |

### UT-PRC — Pricing

Module under test: `config/pricing`, `bookingRules.quoteBooking`

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| UT-PRC-01 | BVA | FR-09, NFR-S05 | minimum fare: just below, at and just above the floor distance | **Pass** |
| UT-PRC-02 | BVA | FR-09, NFR-S05 | zero, missing and invalid distance cost the minimum fare (never 0 or NaN) | **Pass** |
| UT-PRC-03 | EP | FR-09, NFR-S05 | seat class partitions: economy, business, first, and unknown/missing → economy | **Pass** |
| UT-PRC-04 | EP | FR-09, NFR-S05 | prices are rounded to 2 decimal places (piastres) | **Pass** |
| UT-PRC-05 | EP | FR-09, NFR-S05 | booking quote: Cairo → Alexandria (208 km), 2 seats = 104.00 per seat, 208.00 total | **Pass** |
| UT-PRC-06 | BVA | FR-09, NFR-S05 | booking quote at the seat-count limits: 1 seat and 10 seats | **Pass** |

### UT-BKG — Booking rules

Module under test: `services/bookingRules`

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| UT-BKG-01 | BVA | FR-09 | seat count: 0 rejected, 1 and 10 accepted, 11 rejected | **Pass** |
| UT-BKG-02 | EP | FR-09 | a seat listed twice counts once, so 11 entries with one duplicate is valid | **Pass** |
| UT-BKG-03 | EP | FR-09 | seat list type: missing, null and non-array are invalid partitions | **Pass** |
| UT-BKG-04 | EP | FR-09 | passenger fields: missing name, bad national ID, bad seat id are rejected | **Pass** |
| UT-BKG-05 | EP | FR-09 | valid seats are normalised (numbers, trimmed text) | **Pass** |
| UT-BKG-06 | Decision table | FR-09, FR-17 | journey open for booking: journey status × departure time × train status | **Pass** |
| UT-BKG-07 | BVA | FR-09 | booking closes exactly at departure: 1 minute before is open, at departure is closed | **Pass** |
| UT-BKG-08 | Decision table | FR-11 | cancellation: booking state × who asks × departure (FR-11, UO-10) | **Pass** |
| UT-BKG-09 | BVA | FR-11 | passenger cancellation closes at departure time | **Pass** |

### UT-ERR — Error handling

Module under test: `middlewares/errorHandler`, `utils/httpError`

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| UT-ERR-01 | EP | NFR-S07, NFR-M04 | client errors keep their status and message | **Pass** |
| UT-ERR-02 | EP | NFR-S07, NFR-R06 | known MySQL errors become clear 4xx responses without SQL text | **Pass** |
| UT-ERR-03 | EP | NFR-S07 | unexpected errors return a generic 500 with no stack trace (NFR-S07) | **Pass** |
| UT-ERR-04 | EP | NFR-M04 | unknown routes and empty lookups give 404 | **Pass** |

### UT-JRN — Journey completion job

Module under test: `services/journeyLifecycle`

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| UT-JRN-01 | State transition | FR-17 | Arrived scheduled or active journeys are marked completed; cancelled ones are not touched | **Pass** |
| UT-JRN-02 | Functional | FR-17, NFR-R05 | The job logs a database failure instead of crashing the server | **Pass** |

### UT-RP — Route planner service

Module under test: `services/routePlanner`

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| UT-RP-01 | Functional | FR-22 | MinHeap pops items in ascending cost order | **Pass** |
| UT-RP-02 | Functional | FR-22 | Direct route: selects valid scheduled direct journey and emits trace | **Pass** |
| UT-RP-03 | Functional | FR-22 | Route with transfer: connects Cairo -> Asyut -> Aswan with valid >=15m wait | **Pass** |
| UT-RP-04 | Functional | FR-22 | Impossible & tight connections (<15m or departing before arrival) are rejected | **Pass** |
| UT-RP-05 | Functional | FR-22 | No route found returns found: false cleanly | **Pass** |
| UT-RP-06 | Functional | FR-22 | Cancelled, maintenance-train, full-seat, and excluded journeys are ignored | **Pass** |
| UT-RP-07 | Functional | FR-22 | Fastest, cheapest, and safest produce genuinely different routes | **Pass** |
| UT-RP-08 | Functional | FR-23, NFR-R05 | Fallback delay provider activates cleanly when Python AI service is unreachable | **Pass** |
| UT-RP-09 | Functional | FR-22 | Validation errors & trace cap are enforced cleanly | **Pass** |
| UT-RP-10 | Functional | FR-22 | A trace that ran out of room still ends with the final route | **Pass** |
| UT-RP-11 | Functional | FR-22 | An impossible calendar date is refused like a badly formatted one | **Pass** |
| UT-RP-12 | Functional | FR-22 | Explanations state when priorities share a route and nothing beats it | **Pass** |
| UT-RP-13 | Functional | FR-22 | Explanations recognise the same itinerary on a different date | **Pass** |
| UT-RP-14 | Functional | FR-22 | No "no cheaper alternative" claim when a cheaper route exists but was not selected | **Pass** |
| UT-RP-15 | Functional | FR-22 | delayed trains are still routable; trains in maintenance are not | **Pass** |

### UT-RPC — Route planner controller

Module under test: `routePlanner.controller`

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| UT-RPC-01 | Functional | FR-22 | recommendRoutesHandler returns 200 with meta, recommendations, and trace | **Pass** |
| UT-RPC-02 | Functional | FR-22 | recommendRoutesHandler parses excludeTrainIds and replans cleanly | **Pass** |
| UT-RPC-03 | Functional | FR-22 | recommendRoutesHandler supports custom weights (time, price, delay, transfers) | **Pass** |
| UT-RPC-04 | Functional | FR-22 | recommendRoutesHandler rejects invalid query params with clear 400 error codes | **Pass** |
| UT-RPC-05 | Functional | FR-23 | getDelayHeatmapHandler returns predicted delays for given hour and month | **Pass** |
| UT-RPC-06 | Functional | FR-23, NFR-R05 | getAiStatusHandler returns 200 fallback payload when Python service is down | **Pass** |

### UT-RAP — McRAPTOR Pareto search

Module under test: `services/routing/paretoRaptor`

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| UT-RAP-01 | Back-to-back | FR-22 | Pareto search gives the same best cost as Time-Expanded Dijkstra for every weighting | **Pass** |
| UT-RAP-02 | Functional | FR-22 | No option in the Pareto set is beaten on all four criteria by another | **Pass** |
| UT-RAP-03 | Functional | FR-22 | Changes of train respect the wait window, the transfer limit and the no-U-turn rule | **Pass** |
| UT-RAP-04 | Functional | FR-22 | Target pruning changes the work, not the answer | **Pass** |
| UT-RAP-05 | Functional | FR-22 | weightedCost scores the four criteria linearly | **Pass** |
| UT-RAP-06 | Back-to-back | FR-22 | The replay Dijkstra stops at the same best score as McRAPTOR, and ends on its route | **Pass** |
| UT-RAP-07 | Functional | FR-22 | Every replay step explains itself, and the search stops at the destination | **Pass** |

### UT-CHAT — Journey assistant

Module under test: `services/chatbot/*`, `chatbot.controller`

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| UT-CHAT-01 | Functional | FR-25 | station names match by city, station name and common spellings | **Pass** |
| UT-CHAT-02 | Functional | FR-25 | dates, priorities and hours are read from plain phrases | **Pass** |
| UT-CHAT-03 | Functional | FR-25 | one station takes the other end from the previous question | **Pass** |
| UT-CHAT-04 | Functional | FR-25 | phrases map to the intended tool | **Pass** |
| UT-CHAT-05 | Functional | FR-25 | a route question answers from the planner and links to it | **Pass** |
| UT-CHAT-06 | Functional | FR-25 | a follow-up reuses the stations and date of the previous question | **Pass** |
| UT-CHAT-07 | Functional | FR-25 | "why" explains the recommended option with the planner explanation | **Pass** |
| UT-CHAT-08 | Functional | FR-25 | schedule answers list direct trains with status and expected delay | **Pass** |
| UT-CHAT-09 | Functional | FR-25 | a delay question without stations uses the heatmap | **Pass** |
| UT-CHAT-10 | Functional | FR-25 | bookings shown are the signed-in passenger's own only | **Pass** |
| UT-CHAT-11 | Functional | FR-25 | a passenger is warned about delays and cancellations on upcoming trips | **Pass** |
| UT-CHAT-12 | Functional | FR-25 | system figures are refused to passengers and given to administrators | **Pass** |
| UT-CHAT-13 | Functional | FR-25 | general questions and unrecognised messages get useful answers | **Pass** |
| UT-CHAT-14 | Functional | FR-25 | what the planner refuses is passed on as its own message | **Pass** |
| UT-CHAT-15 | Functional | FR-25 | a tool that changes data runs only after an explicit confirmation | **Pass** |
| UT-CHAT-16 | Functional | FR-25 | one passenger's conversation is not visible to another | **Pass** |
| UT-CHAT-17 | Functional | FR-25 | the chat handler validates the request before the assistant sees it | **Pass** |

### WB — White-box tests (control-flow graph paths)

Module under test: `services/bookingRules.assertCancellable`, `utils/validate.assertTextFields`, `config/pricing.pricePerSeat`, `routePlanner.controller` (with a mocked planner). File: `backend/tests/whitebox.test.js`. The CFGs, V(G) and the coverage of each set are in [WHITE_BOX_TESTING.md](WHITE_BOX_TESTING.md).

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| WB-C1 | White-box: statement set | FR-11, UO-10 | path 1-2-3-4-5-7-9-10-11-12-13: no `now` given (mocked clock), owner, train left 1 h ago → 400 | **Pass** |
| WB-C2 | White-box: statement set | FR-11 | path 1-3-6-13: booking not found → 404 | **Pass** |
| WB-C3 | White-box: statement set | FR-11 | path 1-3-4-5-7-8-13: owner, booking already cancelled → 400 | **Pass** |
| WB-C4 | White-box: branch set | FR-11, NFR-S04 | path 1-3-4-5-6-13 (edge 5→6): a passenger cancels someone else's booking → 404 | **Pass** |
| WB-C5 | White-box: branch set | FR-11, UO-10 | path 1-3-4-7-9-13 (edges 4→7, 9→13): an admin cancels a journey that already left → allowed | **Pass** |
| WB-C6 | White-box: branch set | FR-11 | path 1-3-4-5-7-9-10-13 (edge 10→13): owner, departure unknown → allowed | **Pass** |
| WB-C7 | White-box: branch set | FR-11, UO-10 | path 1-3-4-5-7-9-10-11-13 (edge 11→13): owner, train leaves in 1 h → allowed | **Pass** |
| WB-C8 | White-box: basis path | FR-11 | path 1-3-4-7-8-13: an admin cancels an already cancelled booking → 400 | **Pass** |
| WB-C9 | White-box: basis path | FR-11 | path 1-3-4-5-7-9-10-11-12-13: owner, departure equal to `now` → 400 | **Pass** |
| WB-T1 | White-box: statement set | FR-01, FR-05 | path 1-2-3-4-5-6: one field holding an object → 400 | **Pass** |
| WB-T2 | White-box: branch, loop 0 times | FR-01, FR-05 | path 1-6: no fields to check → passes | **Pass** |
| WB-T3 | White-box: branch, loop once | FR-01, FR-05 | path 1-2-1-6: an empty (null) field is skipped | **Pass** |
| WB-T4 | White-box: branch, loop once | FR-01, FR-05 | path 1-2-3-1-6: a string is accepted | **Pass** |
| WB-T5 | White-box: branch, loop once | FR-01, FR-05 | path 1-2-3-4-1-6: a number is accepted | **Pass** |
| WB-T6 | White-box: loop many times; timeout | FR-01, FR-05 | 4 fields, the 4th an array → 400; 10 000 text fields → passes within 100 ms | **Pass** |
| WB-P1 | White-box: statement set | FR-09, NFR-S05 | path 1-2-3-5-6-8-9-11-12: 100 km economy → 50.00 | **Pass** |
| WB-P2 | White-box: branch set | FR-09, NFR-S05 | path 1-3-4-6-8-9-11-12: no class → economy rate | **Pass** |
| WB-P4 | White-box: branch set | FR-09, NFR-S05 | path 1-2-3-5-6-7-9-10-12: no distance, first class → minimum fare | **Pass** |
| WB-P3 | White-box: basis path | FR-09, NFR-S05 | path 1-2-3-4-6-8-9-11-12: unknown class "Sleeper" → economy rate | **Pass** |
| WB-P5 | White-box: basis path | FR-09, NFR-S05 | path 1-2-3-5-6-8-9-10-12: 10 km, class in capitals → minimum fare | **Pass** |
| WB-M1 | White-box: mock (verify once) | FR-22 | valid query → the mocked planner is called once with the parsed input; 200 | **Pass** |
| WB-M2 | White-box: mock (verify never) | FR-22 | bad `excludeTrainIds` → the planner is never called; 400 | **Pass** |
| WB-M3 | White-box: mock and spy | FR-22, NFR-S07 | the planner throws → 500 with a generic message; the error is logged once | **Pass** |

WB-P6 (*a first-class seat is charged the first-class rate*) is marked `skip`, the `node:test` form of `@Ignore`. It waits for EV-09, so it is not counted as a test case.

## 2. Integration test cases

Run against the live API and the seeded MySQL: `API_BASE_URL=http://localhost:5000/api npm run test:integration`. Each case goes through the HTTP route, the authentication and role middleware, the controller, the repository and the database.

| ID | Technique | Requirement | Test case: input → expected result | Result |
|---|---|---|---|---|
| IT-01 | Functional | NFR-M04 | every response uses the { success, message, data } envelope (NFR-M04) | **Pass** |
| IT-02 | Functional | FR-02, NFR-S02 | login: wrong email and wrong password give the same generic 401, no token in the body | **Pass** |
| IT-03 | Functional | FR-01, FR-04, FR-05, NFR-S06 | register: validates input, stores names, account unverified but usable (FR-01/FR-04) | **Pass** |
| IT-04 | Functional | FR-07, FR-20 | search: guests are rejected, filters are optional, only future journeys (FR-07) | **Pass** |
| IT-05 | Functional | FR-09, NFR-S05, NFR-R02 | booking: server price, client money fields ignored, double booking 409 (FR-09) | **Pass** |
| IT-06 | Functional | FR-09, NFR-R01 | booking: rejects seats from another train and missing passenger details | **Pass** |
| IT-07 | State transition | FR-10, FR-11, NFR-R04 | cancel: cancelled booking stays in history after its seat is re-booked (FR-10/FR-11) | **Pass** |
| IT-08 | Decision table | FR-11, FR-12, FR-20 | ownership: a passenger cannot view or cancel someone else's booking | **Pass** |
| IT-09 | Decision table | FR-17, FR-18, FR-20, NFR-S04 | rbac: passengers blocked from admin APIs; journey delete is Super-Admin only (FR-17/FR-20) | **Pass** |

## 3. System test cases (end-to-end, in the browser)

Run: `cd e2e && npm test` with the Docker stack up (see [e2e/playwright.config.js](../../e2e/playwright.config.js)). E2E-01 … E2E-06 run in order in one browser session: they are one passenger journey through the system. Every step saves a screenshot.

| ID | Requirement | Steps → expected result | Time | Result | Evidence |
|---|---|---|---|---|---|
| E2E-01 | FR-01 | Four-step form with a unique e-mail and national ID → home page and "Account created!" message | 4.1s | **Pass** | [a-register-form](evidence/e2e/E2E-01a-register-form.jpg), [b-registered](evidence/e2e/E2E-01b-registered.jpg) |
| E2E-02 | FR-02, FR-03 | Sign Out from the profile menu, then sign in with the new account → signed in, name in the navigation bar | 5.3s | **Pass** | [signed-in](evidence/e2e/E2E-02-signed-in.jpg) |
| E2E-03 | FR-07 | Home page: Cairo → Alexandria, tomorrow → results page with "Select Seats" buttons | 2.1s | **Pass** | [search-results](evidence/e2e/E2E-03-search-results.jpg) |
| E2E-04 | FR-08, FR-09, NFR-U04 | Pick the first free seat (it turns amber), enter the passenger, pay by card → confirmation with booking number | 3.6s | **Pass** | [a-seat-selected](evidence/e2e/E2E-04a-seat-selected.jpg), [b-payment](evidence/e2e/E2E-04b-payment.jpg), [c-booking-confirmed](evidence/e2e/E2E-04c-booking-confirmed.jpg) |
| E2E-05 | FR-12 | "View Ticket" → ticket page with "Present this QR code at the gate" and a QR code | 1.0s | **Pass** | [ticket-qr](evidence/e2e/E2E-05-ticket-qr.jpg) |
| E2E-06 | FR-10, FR-11, NFR-R03 | My Trips → Cancel → confirm → "Booking cancelled"; the API shows the booking and all its tickets cancelled | 1.8s | **Pass** | [a-my-trips](evidence/e2e/E2E-06a-my-trips.jpg), [b-cancelled](evidence/e2e/E2E-06b-cancelled.jpg) |
| E2E-07 | FR-17 | Admin → Journeys → ADD JOURNEY (train, route, departure, arrival) → 201, "Journey created", stored as scheduled; then deleted | 4.8s | **Pass** | [a-add-journey-form](evidence/e2e/E2E-07a-add-journey-form.jpg), [b-journey-added](evidence/e2e/E2E-07b-journey-added.jpg) |
| E2E-08 | FR-20, NFR-S04 | Passenger opens /admin/journeys → access denied page; GET /api/users → 403 | 1.9s | **Pass** | [access-denied](evidence/e2e/E2E-08-access-denied.jpg) |
| E2E-09 | NFR-P03 | Search page loaded 5 times; time from the API response to the first result; then filters, sort, search box and paging used → no API request | 4.7s | **Pass** | [search-client-side](evidence/e2e/E2E-09-search-client-side.jpg) |

## 4. Performance test cases

Run: `cd backend && npm run load` (NFR-P01, P02, P04) and E2E-09 (NFR-P03). Full numbers: [nfr-results.md](evidence/performance/nfr-results.md).

| ID | Requirement | Test case | Measured | Limit | Result |
|---|---|---|---|---|---|
| PERF-01 | NFR-P01 | Seat availability of a 500-seat journey (BVA: the largest journey the SRS names): 30 requests alone, 100 with 10 sessions at once | worst 84.8 ms (median 4.3 ms alone, 19.5 ms under load) | 2,000 ms | **Pass** |
| PERF-02 | NFR-P02 | Create a booking: 30 × 1 seat, 5 × 10 seats (BVA: maximum per booking) | worst 9.6 ms (median 6.4 ms) | 3,000 ms | **Pass** |
| PERF-03 | NFR-P03 | = E2E-09: render time after the data arrives; requests while filtering, sorting and paging | worst 31 ms; 0 requests | 2,000 ms; 0 requests | **Pass** |
| PERF-04 | NFR-P04, NFR-R02 | 10 sessions book different seats at the same moment (10 rounds); 10 sessions race for one seat (10 rounds) | 100/100 booked, p95 49 ms; race: 10 × 201 and 90 × 409, one winner every round; 0 server errors | no 5xx or deadlock; p95 < 3,000 ms | **Pass** |


## 5. Security test cases

Run against the live stack: `API_BASE_URL=… FRONTEND_URL=… JWT_ACCESS_SECRET=… npm run test:security` (the rate-limit case ST-23 runs last, on a freshly restarted backend). Each case is an attack on one control; it passes when the attack fails. The OWASP Top 10 (2021) category is in brackets. Scans (OWASP ZAP baseline, `npm audit`) and the findings are in the [Security Test Report](SECURITY_TEST_REPORT.md).

| ID | Technique | Requirement | Attack → expected result | Result |
|---|---|---|---|---|
| ST-01 | EP | NFR-S03, FR-02 | [A03] SQL injection in the login form does not log in | **Pass** |
| ST-02 | EP | NFR-S03, FR-07 | [A03] SQL injection in search filters returns no extra data and no error | **Pass** |
| ST-03 | EP | NFR-S03, NFR-S07 | [A03] SQL injection in URL ids is rejected without a server error | **Pass** |
| ST-04 | Functional | NFR-S02, NFR-S09 | [A03] Stored script in a name is kept as plain text and served as JSON only | **Pass** |
| ST-05 | Decision table | NFR-S04, FR-20 | [A07] Every protected endpoint refuses a request without a session | **Pass** |
| ST-06 | EP | NFR-S10 | [A07] Forged, tampered, "none"-algorithm and expired tokens are refused | **Pass** |
| ST-07 | Functional | NFR-S02 | [A07] Session cookie is HttpOnly, SameSite=Strict and Secure; the token never appears in a body | **Pass** |
| ST-08 | EP | NFR-S12 | [A07] Login and password reset do not reveal which e-mails exist | **Pass** |
| ST-09 | State transition | NFR-S14 | [A07] One wrong OTP or reset code burns the code, so 6 digits cannot be brute-forced | **Pass** |
| ST-10 | EP | NFR-S06 | [A07] Weak passwords are refused on register and on change password (NFR-S06) | **Pass** |
| ST-11 | Functional | NFR-S12, FR-11 | [A01] A passenger cannot read or cancel another passenger's booking or ticket (IDOR) | **Pass** |
| ST-12 | Decision table | NFR-S04, FR-20 | [A01] A passenger is refused every administration action (decision table of role × action) | **Pass** |
| ST-13 | Decision table | NFR-S04, FR-17, FR-20 | [A01] An admin cannot do Super-Admin actions or delete another admin | **Pass** |
| ST-14 | EP | FR-01, FR-05, NFR-S04 | [A01] Mass assignment: registration and profile updates cannot set role, e-mail, verification or hash | **Pass** |
| ST-15 | Functional | NFR-S05, FR-09 | [A04] Price and payment status sent by the client are ignored (NFR-S05) | **Pass** |
| ST-16 | Functional | NFR-S09 | [A05] API responses carry the security headers (NFR-S09) and no framework banner | **Pass** |
| ST-17 | Functional | NFR-S09 | [A05] The web front end sends CSP, anti-framing and nosniff headers | **Pass** |
| ST-18 | EP | NFR-S13 | [A05] CORS allows only the configured front-end origin | **Pass** |
| ST-19 | EP | NFR-S07 | [A05] Bad input never exposes stack traces or SQL (NFR-S07) | **Pass** |
| ST-20 | Functional | NFR-S01, NFR-S11 | [A02] No endpoint returns password hashes or one-time codes (NFR-S01) | **Pass** |
| ST-21 | State transition | NFR-S10 | [A07] A deleted account's session stops working at once | **Pass** |
| ST-22 | BVA | NFR-S08 | [A07] Guessing the current password on change password is stopped after 10 tries (DEF-29) | **Pass** |
| ST-23 | BVA | NFR-S08 | [A07] Password guessing is stopped after 20 attempts an hour, and a forged X-Forwarded-For does not reset the count | **Pass** |

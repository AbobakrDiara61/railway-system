# Performance test results (NFR-P01, P02, P04)

Run 2026-12-19T14:46:47.584Z against `http://localhost:5000/api` — AMD Ryzen 7 9800X3D 8-Core Processor (16 threads), Node v24.15.0. Docker stack (backend + MySQL 8) on one machine; client and server share it.

| Req. | Measurement | Requests | Median (ms) | p95 (ms) | Max (ms) | Limit (ms) | Result |
|---|---|---|---|---|---|---|---|
| NFR-P01 | Seat availability, 500 seats, 1 session | 30 | 4.3 | 4.9 | 5.4 | < 2000 | Pass |
| NFR-P01 | Seat availability, 500 seats, 10 sessions at once | 100 | 19.5 | 61.2 | 84.8 | < 2000 | Pass |
| NFR-P02 | Create booking, 1 seat | 30 | 6.4 | 7.4 | 9.6 | < 3000 | Pass |
| NFR-P02 | Create booking, 10 seats (maximum) | 5 | 6.6 | 7.1 | 7.1 | < 3000 | Pass |
| NFR-P04 | 10 sessions booking different seats at once | 100 | 33.8 | 49 | 53.7 | < 3000 | Pass |

**NFR-P04 details.** Distinct seats: {"201":100} (status → count). Same-seat race, 10 rounds of 10: {"201":10,"409":90}; exactly one winner every round: yes. Server errors (5xx / deadlocks): 0. p95 under 10 sessions is 6.62× the one-session p95. Result: **Pass**.

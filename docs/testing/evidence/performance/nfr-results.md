# Performance test results (NFR-P01, P02, P04)

Run 2026-12-13T16:23:39.748Z against `http://localhost:5000/api` — AMD Ryzen 7 9800X3D 8-Core Processor (16 threads), Node v24.15.0. Docker stack (backend + MySQL 8) on one machine; client and server share it.

| Req. | Measurement | Requests | Median (ms) | p95 (ms) | Max (ms) | Limit (ms) | Result |
|---|---|---|---|---|---|---|---|
| NFR-P01 | Seat availability, 500 seats, 1 session | 30 | 5.8 | 7.6 | 10.8 | < 2000 | Pass |
| NFR-P01 | Seat availability, 500 seats, 10 sessions at once | 100 | 26.8 | 61.4 | 87.1 | < 2000 | Pass |
| NFR-P02 | Create booking, 1 seat | 30 | 7.8 | 9.7 | 10.1 | < 3000 | Pass |
| NFR-P02 | Create booking, 10 seats (maximum) | 5 | 8.7 | 9.8 | 9.8 | < 3000 | Pass |
| NFR-P04 | 10 sessions booking different seats at once | 100 | 45.7 | 63.6 | 70.6 | < 3000 | Pass |

**NFR-P04 details.** Distinct seats: {"201":100} (status → count). Same-seat race, 10 rounds of 10: {"201":10,"409":90}; exactly one winner every round: yes. Server errors (5xx / deadlocks): 0. p95 under 10 sessions is 6.56× the one-session p95. Result: **Pass**.

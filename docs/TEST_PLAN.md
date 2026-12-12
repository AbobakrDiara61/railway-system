# Rail Egypt — Testing Plan

> For: manual tester (friend). Plain English. Every case = steps → expected result.
> Tick Pass/Fail in the results table at the bottom. Report bugs with the template in §6.

## 1. Setup (do this first)

```bash
docker compose up -d --build     # wait ~1 min, all 3 containers Up
```
Open http://localhost:5173

| Account | Email | Password | Role |
|---|---|---|---|
| Super Admin | `admin@rail.eg` | `Admin123!` | super_admin |
| Admin | `manager@rail.eg` | `Admin123!` | admin |
| Passenger | `passenger@rail.eg` | `Passenger123!` | passenger |

Reset everything (fresh database + seed): `docker compose down -v && docker compose up -d --build`
Optional AI service: `docker compose --profile ai up -d` (delay predictions; app works without it via fallback).

## 2. Test types — what exists in this repo

| Type | What it means | Status here | How to run |
|---|---|---|---|
| **Unit** | Test one function alone, no DB/browser | ✅ Exists: `backend/tests/routePlanner*.test.js` (15 tests) | `docker compose exec backend npm test` |
| **Integration** | Test real API endpoints against real DB | 🟡 Manual via curl/Postman (cases in §4G–H + curl below) | Use commands in §5 |
| **E2E** | Full user journey in the real browser | 🟡 Manual browser flows (§4A–F). No automated Playwright/Cypress yet | Follow steps in browser |
| **Manual / Dynamic** | Click around, try bad inputs, edge cases | ✅ This whole document | Browser + DevTools (F12 → Network tab shows API calls) |

Rule: unit tests prove the route-planner math. Integration proves API+DB. E2E/manual proves the user experience. All three are needed.

## 3. Priority legend

- **P0** = must pass before demo/submission (golden path + money + security)
- **P1** = important PDF requirement
- **P2** = nice to have / edge case

---

## 4. Test cases

### A. Auth & Account (E2E/manual)

| ID | Case | Steps | Expected | Pri |
|---|---|---|---|---|
| A1 | Register happy path | Register with valid data (strong password e.g. `Test123!`) | Account created, lands on Home, name shows correctly in profile | P0 |
| A2 | Register weak password | Password `123` or `password` | Error message, no account created | P0 |
| A3 | Register duplicate email | Register twice with same email | “User already exists”, only one account | P1 |
| A4 | Register bad email | Email `abc` | Validation error (not server crash) | P1 |
| A5 | Login correct | Login `passenger@rail.eg` | Lands on Home | P0 |
| A6 | Login wrong password | Wrong password | Error shown, stays on login | P0 |
| A7 | Login wrong email | Non-existent email | Error shown (note exact wording for comparison with A6) | P1 |
| A8 | Demo buttons | Click “Passenger View”, log out, click “Admin Dashboard” | Lands on Home / Admin dashboard, stays logged in after refresh (F5) | P0 |
| A9 | Logout | Navbar → Sign Out → press Back / type `/profile` in address bar | Redirected to login, cannot see profile | P0 |
| A10 | Session expiry | Login, wait/delete cookie (DevTools → Application → Cookies → delete `accessToken`), refresh | Redirect to login, no crash loop | P1 |
| A11 | Change password OK | Profile → old correct + new strong (`New123!x`) → login with new | Password changed, new login works, old fails | P0 |
| A12 | Change password wrong old | Old password wrong | Error “current password incorrect” | P1 |
| A13 | Change password weak new | New password `12345678` | Rejected | P1 |
| A14 | Update profile | Change name/phone → Save → F5 | New values still there | P1 |
| A15 | Reload loop check | Open `/login` while logged out, wait 10s, watch Network tab | `is-authenticated` called once, **no repeating requests**, no flashing/reloading | P0 |

### B. Search & Seat Map (E2E/manual)

| ID | Case | Steps | Expected | Pri |
|---|---|---|---|---|
| B1 | Search city/date | Home: Cairo → Alexandria, tomorrow’s date → Search | Only Cairo→Alex journeys on that date, future times only | P0 |
| B2 | Search no results | Cairo → Aswan on a random far date | “No journeys found” empty state, no crash | P1 |
| B3 | Search by date filter | Pick date with no trains | Empty result (proves date filter works, yesterday’s trains not shown) | P0 |
| B4 | Guest cannot search | Logged out, open `/trains/search` directly | Redirect to login | P1 |
| B5 | Open journey seat map | Click a journey → Book Now | Carriage tabs on top, seats green=available, red+X=booked, amber=selected | P0 |
| B6 | Select/deselect seats | Click seats in 2 carriages | Selection panel lists seats; switching carriage **keeps** previous selection (check!) | P1 |
| B7 | Booked seat cannot click | Click red seat | “Seat already taken” toast | P1 |

### C. Booking & Pricing (E2E + Integration) ⭐ money path

| ID | Case | Steps | Expected | Pri |
|---|---|---|---|---|
| C1 | **Server-side price** | Book Cairo→Alexandria (208 km) 1 seat, complete booking | Charged **104.00 EGP** (208 × 0.50). **Try to cheat:** ignore frontend total — backend must still charge 104 | P0 |
| C2 | Multi-seat price | Book 3 seats same journey | Total = 3 × per-seat price | P0 |
| C3 | Minimum price | Shortest route available | Price never below 10 EGP/seat | P2 |
| C4 | Passenger details required | Booking step 2: leave name or national ID empty → Continue | Blocked with error per seat | P0 |
| C5 | Card payment | Choose credit card, fill any card numbers → Confirm | Booking created, confirmation screen, appears in My Bookings | P0 |
| C6 | Wallet + Cash | Repeat with wallet, then cash | Both succeed; check payment status in My Bookings/API (cash should be pending) | P1 |
| C7 | Double-booking prevention | Book seat X as passenger. Logout, login as Admin/other user, try to book **same seat same journey** | Rejected **409** “Seat already reserved” — seat can never be sold twice | P0 |
| C8 | Two users race | Two browsers/two accounts select same seat at same time, both confirm fast | Exactly one succeeds, other gets 409 | P1 |
| C9 | Refresh on booking page | On booking step 2/3 press F5 | Note behavior (known issue K4 — report if it silently loses seats) | P2 |

### D. My Bookings, Ticket, Cancel (E2E)

| ID | Case | Steps | Expected | Pri |
|---|---|---|---|---|
| D1 | History loads | Book a journey → open `/my-bookings` | Booking card shows route, date/time. **No error toasts, no 500 in Network tab** | P0 |
| D2 | Status = Upcoming | Booking with future departure | Status badge “Upcoming”, Cancel button **visible** | P0 |
| D3 | Status = Completed | (Ask dev for a past-journey booking or check logic) booking whose departure already passed | Badge “Completed”, no Cancel button | P1 |
| D4 | Cancel booking | Upcoming booking → Cancel → confirm | Status becomes Cancelled (tab “Cancelled”), seat becomes available again (re-open seat map) | P0 |
| D5 | Cancel twice | Cancel same booking again via API/second click | Error “already cancelled”, no crash | P1 |
| D6 | Cancel someone else’s | As passenger, call cancel on another user’s booking (API §5) | 404/not allowed | P0 |
| D7 | Filter tabs | Click All / Upcoming / Completed / Cancelled | List filters correctly each time | P1 |
| D8 | Ticket page | My Bookings → View Details | Styled ticket: route, date, times, passenger, booking ID, total, QR, payment badge | P0 |
| D9 | Print ticket | Click Print | Browser print dialog opens; print preview shows ticket only | P1 |
| D10 | Ticket of multi-seat booking | Book 2 seats → open ticket | Both passengers/seats shown (known issue K5 if only 1 shows) | P1 |

### E. Admin (E2E, login as Admin + Super Admin)

| ID | Case | Steps | Expected | Pri |
|---|---|---|---|---|
| E1 | Dashboard counts | Open `/admin/dashboard` | Trains/journeys/bookings/users numbers match DB (compare with Admin pages lists) | P1 |
| E2 | Train create/edit | Add train (unique number) → edit driver → try duplicate number | Created 201, duplicate rejected 409 | P1 |
| E3 | Train delete role | As **Admin** try delete train; as **Super Admin** delete | Admin denied (403/explains), Super Admin succeeds | P0 |
| E4 | Carriage create | Add carriage to a train | Appears in list; **check its seats exist** on seat map for a journey using that train | P0 |
| E5 | Station/Route CRUD | Create station, create route with distance, delete test station | Works; deleting station used by a route must not crash server (409/500 note) | P1 |
| E6 | Journey create | Create journey tomorrow, arrival after departure | Created, findable in search | P0 |
| E7 | Journey validation | Create journey with departure in the **past** or arrival before departure | Rejected 400 (known issue K6 if accepted) | P1 |
| E8 | Journey edit/delete role | As Admin: Edit/Delete buttons; as Super Admin same | Admin cannot edit/delete journeys; Super Admin can (UI + API 403 both) | P0 |
| E9 | Users list + delete | Admin → Users: list loads with real names/emails → delete a disposable test user | List not empty; delete works, user can no longer log in | P0 |
| E10 | Passenger blocked from admin | Logged in as passenger, open `/admin/dashboard` + call admin API (§5) | Access Denied page / 403, no data leaked | P0 |

### F. Smart Route Recommendation + AI (Integration + E2E-ish)

| ID | Case | Steps | Expected | Pri |
|---|---|---|---|---|
| F1 | Direct route | `GET /api/routes/recommend?from=Cairo&to=Alexandria` (logged in) | `found:true`, direct segment, price = distance×0.50 | P0 |
| F2 | Transfer route | `from=Cairo&to=Aswan` | Route with 1 transfer via Luxor/Asyut, wait ≥15 min between legs | P1 |
| F3 | No route | `from=Cairo&to=<nonsense>` or impossible date | `found:false` clean message, no 500 | P1 |
| F4 | Priorities differ | Same pair with `priority=fastest|cheapest|safest` | Different cost ordering/route choice explained in response | P1 |
| F5 | Custom weights | Add `time=1&price=0&delay=2&transfers=10` | `custom` recommendation returned | P2 |
| F6 | Bad params | `from=` empty; `excludeTrainIds=abc`; negative weight | 400 with clear code (`MISSING_PARAMS`, `INVALID_FILTER_IDS`, `INVALID_WEIGHTS`) | P1 |
| F7 | Exclude/replan | Recommend, then repeat with `excludeTrainIds=<train id from result>` | Different route without that train | P2 |
| F8 | AI fallback | AI service OFF (default): recommend again | Still works, response shows `delaySource: historical_average` + `fallbackReason` (not an error) | P0 |
| F9 | AI on | `docker compose --profile ai up -d` + `AI_SERVICE_URL=http://ai:8000 docker compose up -d backend` → recommend | `delaySource: model`, `fallbackReason` gone, expected delays > 0 | P1 |
| F10 | AI status/info | `GET /api/ai/status`, `GET /api/ai/model-info` | 200 both with AI on and off (off = fallback payload, not 500) | P2 |
| F11 | Delay heatmap | `GET /api/routes/delay-heatmap?hour=8` | Hourly delay predictions returned | P2 |

### G. Security & Error Handling (Integration/manual)

| ID | Case | Steps | Expected | Pri |
|---|---|---|---|---|
| G1 | Passwords hashed | Register new user → ask dev/DB check (`SELECT password_hash FROM users`) | Hash starts `$2b$10$…`, never plain text | P0 |
| G2 | No internal errors leaked | Trigger any 400/404 (e.g. D6) | Message is friendly, **no SQL/stack trace** in response | P1 |
| G3 | Auth rate limit | Login wrong password 11+ times quickly | After limit: “Too many auth attempts” (429). Note: limit is 10/hour per IP — do this test **last** | P2 |
| G4 | SQL injection smoke | Search `from=' OR 1=1 --` | No data dump, no 500 (parameterized queries) | P1 |
| G5 | Cookie flags | DevTools → Application → Cookies | `accessToken` cookie exists; note HttpOnly/SameSite values | P2 |

### H. Unit tests (automated — just run them)

```bash
docker compose exec backend npm test
```
Expected: **15 pass, 0 fail** (route planner: heap order, direct/transfer routes, tight-connection rejection, cancelled/full/maintenance filtering, priority differences, AI fallback, validation + trace cap; controller: param parsing, weights, heatmap, AI-status fallback).
If you change planner code, re-run. Report any failure with the test name.

---

## 5. API integration quick commands (copy-paste)

```bash
# 1) Login and save cookie
curl -c cookies.txt -X POST http://localhost:5173/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"passenger@rail.eg","password":"Passenger123!"}'

# 2) Search (cookie auth)
curl -b cookies.txt "http://localhost:5173/api/journeys/search?from=Cairo&to=Alexandria"

# 3) Book seat 1 on journey 1 with a FAKE price (server must recompute)
curl -b cookies.txt -X POST http://localhost:5173/api/bookings \
  -H "Content-Type: application/json" \
  -d '{"journey_id":1,"seats":[{"seat_id":1,"passenger_name":"Test","passenger_national_id":"29901011234567"}],"payment_method":"credit_card","total_amount":1,"payment_transaction_id":"TXN-TEST"}'
# Expected total_amount = 104.00 (208 km x 0.50), payment_status stays server-set

# 4) My bookings
curl -b cookies.txt http://localhost:5173/api/bookings/history/user

# 5) Recommend route
curl -b cookies.txt "http://localhost:5173/api/routes/recommend?from=Cairo&to=Aswan&priority=cheapest"
```

## 6. Bug report template (send one per bug)

```
Title: [area] short problem
Severity: Blocker / Major / Minor
Steps: 1... 2... 3...
Expected:
Actual:
Account used: passenger/admin/super_admin
Screenshot/video: (attach)
Network tab: Status of failing request (e.g. GET /api/bookings/history/user → 500)
```

## 7. Known issues — already tracked, do NOT report again

See `TRACKER.md` in repo root. Quick list:
- **K1** Frontend journey/booking pages show fake price breakdown (1200+150+120) while backend charges the correct server price — totals differ between screens.
- **K2** “Download PDF” button on ticket page does nothing (Print works via browser).
- **K3** New registrations are auto-verified (`is_verified=true`) so OTP email arrives but verification is unnecessary; login blocks unverified seeded/manual accounts with 403.
- **K4** Refreshing the booking page mid-flow loses selected seats (no guard yet).
- **K5** Ticket page may show only the first passenger for multi-seat bookings.
- **K6** Journey creation may accept past departure dates.
- **K7** Search filters: train-type list (Express/Economy/…) may not match DB values (express/normal); price filter only works if price present.
- **K8** Home page `/` requires login (guests redirected) — PDF says guests should see home.
- **K9** Without `BREVO_API_KEY`, emails silently fail (check backend logs) — expected locally.
- **K10** Bookings start as `payment_status: pending` even for card/wallet (PDF expects card/wallet = paid).

## 8. Results record (fill in)

| Date | Tester | Environment (docker commit) | Cases run | Pass | Fail | Bugs filed |
|---|---|---|---|---|---|---|
| | | | | / | | |

Smoke checklist (5 min, after every fix): A15 login no-loop → A8 demo buttons → B1 search → B5 seat map → C1 book 1 seat (104 EGP) → D1/D2 my bookings Upcoming → D4 cancel → E10 passenger blocked from admin.

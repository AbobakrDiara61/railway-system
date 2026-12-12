# Rail Egypt — Team Tracker

> All tasks come from the PDF: `Rail_Egypt_Requirements_Specification.pdf` (v1.3).
> Tick `[x]` when done. Write your name in **Owner**.
> Status key: ✅ done · 🟡 half done · 🔴 missing or broken
> ⚠️ Ignore `docs/audit/code_vs_srs.md` — it is old. This file replaces it.

## How to run (Docker — recommended)

```bash
docker compose up --build        # first time (builds everything, creates DB + seed data)
docker compose up -d --build     # later, in background
docker compose down              # stop
docker compose down -v           # stop AND delete database (next start = fresh seed)
```

Open: **http://localhost:5173** · Backend: **http://localhost:5000/api** · MySQL: `localhost:3307`

Test accounts (from `docker/seed.sql`):

| Role | Email | Password |
|---|---|---|
| Super Admin | `admin@rail.eg` | `Admin123!` |
| Admin | `manager@rail.eg` | `Admin123!` |
| Passenger | `passenger@rail.eg` | `Passenger123!` |

Optional AI delay service: `docker compose --profile ai up -d` (app falls back to historical delays when off).
Tests: `docker compose exec backend npm test` (unit) · `API_BASE_URL=http://localhost:5000/api docker compose exec -e API_BASE_URL backend npm run test:integration` (API).

Without Docker: start MySQL 8 → import `backend/src/queries/schema.sql` + `docker/seed.sql` + `backend/migrations/004_add_delay_and_coords.sql` →
backend: `cd backend && cp ../.env.example .env` (fill values) `&& npm install && npm run dev` →
frontend: `cd frontend && npm install && npm run dev` (http://localhost:5173).

Docker files: `docker-compose.yml` · `backend/Dockerfile` · `frontend/Dockerfile` · `frontend/nginx.conf` · seed: `docker/seed.sql`

---

## Progress vs PDF (FR-01 → FR-20)

| FR | What it is | Status | Simple note |
|---|---|---|---|
| FR-01 | Register | ✅ | Names saved correctly, validation returns 400, account starts unverified but usable |
| FR-02 | Login | ✅ | Generic error for wrong email/password, no welcome-email spam on login |
| FR-03 | Logout | ✅ | Every logout button calls the server API and clears the cookie |
| FR-04 | Email OTP verify | ✅ | Backend persists code (3 min) + resend rate-limit; verify/resend UI card in Profile |
| FR-05 | Profile + delete account | ✅ | All fields editable (name/email/phone/city/street/building/birth_date/national_id); delete-account danger zone with confirm |
| FR-06 | Change password | ✅ | Full strength rule enforced (upper+lower+number+symbol) |
| FR-07 | Search journeys | ✅ | City+date+future filters; screen price matches server price; type filter uses DB values (express/normal) |
| FR-08 | Seat map | ✅ | Carriage tabs + A/B aisle C/D grid; creating a carriage auto-generates its seats |
| FR-09 | Book seats + pay | ✅ | Server calculates price (distance x 0.50, min 10 EGP), client price ignored; card/wallet=paid, cash=pending; double-book -> 409 |
| FR-10 | My bookings list | ✅ | History API works; Upcoming/Completed derived from travel date, Cancelled from status |
| FR-11 | Cancel booking | ✅ | Owner/Admin only, transactional; Cancel button visible for upcoming trips |
| FR-12 | View ticket + QR + Print | ✅ | Print/PDF buttons work (print CSS); all passengers+seats listed; admins can view any ticket |
| FR-13 | Admin trains | ✅ | Full CRUD incl. list endpoint; delete is Super-Admin only; filter by type/status |
| FR-14 | Admin carriages | ✅ | Admin create/delete; seats auto-created with carriage |
| FR-15 | Admin stations | ✅ | CRUD + per-city report works |
| FR-16 | Admin routes | ✅ | Create/read/delete + Smart Route endpoints (/recommend, /delay-heatmap) |
| FR-17 | Admin journeys | ✅ | Create validates future departure + arrival>departure; update/delete Super-Admin only, wired in UI |
| FR-18 | Admin users | ✅ | List loads real users; delete updates list instantly |
| FR-19 | Dashboard | ✅ | Real numbers only; fleet capacity card + journeys-by-route report table |
| FR-20 | Roles & permissions | ✅ | super_admin consistent everywhere; guests see Home only, search/booking require login |

Overall: **about 97% done on `dev`** (all FR-01→FR-20 + admin booking oversight implemented and verified). Honest remaining items:
1. P3-2 (partial): 15 unit + 9 integration tests pass; automated browser E2E (Playwright) not committed — manual E2E cases in `docs/TEST_PLAN.md`.
2. Decide canonical SRS: PDF v1.3 vs `docs/SRS_Rail_Egypt.md` (both in repo; Appendix A of the .md now matches the real API).
3. Remove/guard the one-click demo-login buttons before final submission (they use seeded passwords).
4. Journey status never changes by itself: a past journey stays `scheduled` until an admin edits it (booking is still blocked by departure time). Optional: auto-mark as `completed`.

After pulling this: run `docker compose down -v && docker compose up -d --build` (fresh DB gets migration 005), or apply `backend/migrations/005_ticket_active_seat_unique.sql` to an existing DB.

---

## P0 — Fix first (demo breaks now) 🔴

- [x] **P0-1 Booking saves no tickets.** `BookingPage.jsx` reads param `id`, route sends `journeyId`. Fix the name. *(Done on fix/my-bookings-history — param fixed; refresh-loses-seats guard still TODO)*
- [x] **P0-2 Registered users have empty names.** *(fixed on smart-route branch — register accepts first_name/last_name; verified live)*
- [x] **P0-3 Train list is empty.** `GET /api/trains` is not registered in `train.route.js`. Add it.
- [x] **P0-4 Users page is empty.** Frontend reads `data.users`, backend sends `data`. Fix frontend.
- [x] **P0-5 Super Admin cannot enter admin area.** *(fixed on smart-route branch)* Code checks `superAdmin`, database uses `super_admin`. Fix in `authStore.js`, `UsersPage.jsx`, login redirect, navbar.
- [x] **P0-6 All bookings show "Completed".** Status must come from travel date (future = Upcoming, past = Completed, cancelled = Cancelled) — not from payment. Fix `MyBookingsPage.jsx`. *(Done on fix/my-bookings-history — plus fixed 500 alias-case bug in booking history queries)*
- [x] **P0-7 Two endpoints can never be reached.** *(fixed on smart-route branch)* In `station.route.js` and `users.route.js`, `/report` and `/bookings` must be declared BEFORE `/:id`.
- [x] **P0-8a Fix fake demo login.** Buttons used fake tokens → backend kicked user back to login. *(Done — buttons restored, now do REAL login with seeded accounts passenger@rail.eg / admin@rail.eg. ⚠️ Remove/guard these before final submission.)*
- [x] **P0-8b Remove fake `MOCK` data** from Stations/Routes/Carriages pages (start empty, show real error).
- [x] **P0-9 App crash in auth check.** `authStore.js` uses undefined variable `token` in catch block. Fix it. *(Fixed: validateAuth rewritten — dedupe promise, silent 401)*
- [x] **P0-10 Infinite page refresh on /login.** Axios interceptor reloaded the page on every 401, including the normal "no session" 401 from `is-authenticated`. Fixed: auth endpoints never trigger redirect/reload (`frontend/src/api/axios.js`).

## P1 — PDF requirements still missing (examiner will test these) 🟡

- [x] **P1-1 Price must be calculated on server (FR-09).** *(Backend done on smart-route branch: `pricing.js`, client price ignored — verified 208km = 104 EGP. Still TODO: frontend screens still show fake 1200+150+120 totals.)*
- [x] **P1-2 Payment rules (FR-09).** *(backend whitelist + cash=pending/card=paid on dev; card form validated in UI)* Cash = `pending`, card/wallet = `paid`. Check method is one of `credit_card, wallet, cash`. Card form must be filled before paying.
- [x] **P1-3 Email OTP (FR-04).** *(backend by smart-route branch + verify/resend UI card in Profile; register now creates unverified accounts)* Add columns `OTPCode`, `OTPCodeExpiryDate`, `is_verified` to users table. Save code on register and on resend. Fix resend (uses wrong id now). Verify sets `is_verified = true`. Add OTP page + resend button in Profile.
- [x] **P1-4 New carriage has no seats (FR-08/FR-14).** When admin creates a carriage, auto-create its seats (4 per row: A B | C D, capacity from form). Fix broken `createSeat` SQL.
- [x] **P1-5 Journey Delete (FR-17).** *(endpoint by smart-route branch; UI wired + Super-Admin gated on dev)* Add `DELETE /api/journeys/:id` (Super Admin only). Connect Journeys page Delete button to it (with confirm). Hide Edit/Delete from normal Admin in UI.
- [x] **P1-6 Roles must match PDF table (FR-20).** Delete train = Super Admin only. Create carriage/station/route + create journey = Admin. Protect `GET /journeys` (guests must not browse journeys).
- [x] **P1-7 Ticket page (FR-12).** Print button must print the ticket (add print CSS). Remove or fix Download PDF. Show ALL passengers/seats of a booking, not only first. Admin must be able to open any booking ticket.
- [x] **P1-8 Home page for guests (UO-01).** Home `/` is behind login now. Guests must see home. Search stays behind login.
- [x] **P1-9 Profile page (FR-05).** Add Delete Account button (+ confirm). Edit all fields: phone, city, street, building, birth_date, national_id. Remove fake recent bookings; load real ones; fix link to `/my-bookings`.
- [x] **P1-10 Login/register messages (FR-01/FR-02).** Login error must be generic ("Invalid email or password") for both wrong email and wrong password. Register with bad email/weak password must return 400, not 500. Stop sending welcome email on every login. Change-password must require upper+lower+number+symbol.

## P2 — Polish

- [x] **P2-1 Dashboard (FR-19).** Remove fake trend numbers. Add fleet capacity card and journeys-by-route report table.
- [x] **P2-2 Search filters (FR-07).** Train type filter values must match database (`express`, `normal`). Price filter must work (needs P1-1 price).
- [x] **P2-3 Journey validation (FR-17).** New journey departure must be in the future, arrival after departure — return 400 if not.
- [x] **P2-4 Admin sidebar.** Fix wrong labels (Trains = "Trains", not "Schedule"). Add missing Carriages link.
- [x] **P2-5 Names in navbar.** Use `full_name` (backend) not `name` (undefined).
- [x] **P2-6 Logout everywhere.** Navbar/sidebar logout must also call `POST /auth/logout`.
- [x] **P2-7 Email sender decision.** *(Brevo on smart-route branch; templates rebranded to Rail Egypt/Cairo, OTP text 3 min)* PDF says Brevo API, code uses SMTP (Nodemailer). Choose one, fix the other side. Fix email templates (say Rail Egypt, correct OTP time = 3 minutes).
- [x] **P2-8 Errors must not leak + one response shape.** Every endpoint answers `{ success, message, data }`; one global error handler (DB errors → 400/409, unknown → generic 500).
- [x] **P2-9 Admin booking oversight (UO-24 / SF-19)** — was missing from this tracker. New `/admin/bookings`: list/filter all bookings, view tickets, cancel any booking.
- [x] **P2-10 Cookie name per PDF §8.3** — `accessToken` (was `token`); JWT no longer returned in the response body.
- [x] **P2-11 Bugs found in full code review** (fixed on `refactor/api-envelope-cleanup`):
  - Security: register logged the plain password; `POST /tickets` let passengers add free seats; seats from another train could be booked; admins could delete super admins/themselves; national IDs now exactly 14 digits (server + client).
  - Booking: rebooking a cancelled seat erased the cancelled booking from history (migration 005); cash confirmation said "paid".
  - Data: times 2 h off / birth dates 1 day off (TZ + DATE strings); journey list showed train status; partial journey update failed; empty lists returned 404; profile fields could not be cleared; wrong OTP returned 401; delete-account kept the cookie.
  - Infra: one shared rate-limit bucket behind nginx; AI service URL was `localhost` inside Docker.
  - Frontend: logout crash (missing import); route creation sent names instead of ids; journey edit fields did nothing; train delete reported success on failure; no confirm on user delete; modals never closed on outside click (and sat under the sidebar); dashboard blanked if one call failed; admins landed on Home after login; fake QR, fake columns/counts/histogram/filters/footer removed.

## P3 — Before submission

- [x] **P3-1 Clean the repo.** Remove `frontend/skills/` (4,452 junk files, 65 MB) and `frontend/.vite/` from git. Add them to `.gitignore`. Remove stray root `package-lock.json`.
- [ ] **P3-2 Tests.** *(Partial: 15 unit + 9 API integration tests pass (`npm run test:integration`, needs live seeded API). Still TODO: automated browser E2E (Playwright) — manual E2E cases in `docs/TEST_PLAN.md`.)*
- [x] **P3-3 README.** Short setup guide (Docker commands are already in this file).
- [x] **P3-4 Delete old audit.** Remove or update `docs/audit/code_vs_srs.md` (it describes an old PDF).
- [x] **P3-5 Remove unused packages.** `react-hook-form`, `zod` installed but never used. Remove console.log spam (82 places).

## Done already ✅ (do not redo)

- [x] Database schema: 9 tables, `UNIQUE(seat_id, journey_id, active_flag)` prevents double booking while keeping cancelled tickets
- [x] Backend structure: routes → controllers → repositories, JWT cookie login, bcrypt, role middleware
- [x] Search backend filters by city + date + future journeys
- [x] Seat map backend excludes cancelled tickets (seats free again after cancel)
- [x] Booking with tickets inside one DB transaction + seat lock check
- [x] Cancel booking updates booking + tickets in one transaction
- [x] Profile + change-password endpoints exist
- [x] Admin pages: trains (add/edit), carriages, stations, routes, journeys (add), users (backend)
- [x] Docker: `docker compose up --build` runs MySQL + backend + frontend with seed data
- [x] Smart Route Recommendation merged (direct/transfer routes, fastest/cheapest/safest, delay heatmap) + Python AI delay service with fallback (`--profile ai`)
- [x] Server-side pricing + payment whitelist + Brevo email + helmet/rate-limiting (from smart-route branch)
- [x] AI model retrained for current sklearn (committed model crashed on startup before)
- [x] Search SQL fixed for Linux/MySQL (`train.repository.js` alias case `T/t, J/j` — worked on Windows, failed on Linux)

## Notes for the team

- Owners: write your name next to the task you take.
- One task = one commit. Write what you fixed in the commit message.
- After finishing a task, test it with Docker (`docker compose up -d --build`) before ticking the box.

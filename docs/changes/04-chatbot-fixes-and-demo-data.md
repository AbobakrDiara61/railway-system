# Chatbot, security and booking fixes, demo data (December 2026)

Progress log for the approved implementation. Tests: `npm test` from the repository root (backend, `node --test`).

## Batch 1 — security, authentication, booking and ticket integrity

| File | Change | Root cause it fixes |
|---|---|---|
| `backend/src/controllers/auth.controller.js` | Removed the `console.log` of the registration body; OTP codes come from `crypto.randomInt`; missing names give a 400; deleting an account clears the cookie and maps a refused delete to 409 | Plaintext passwords were written to the log; predictable OTP codes; a failed delete answered 200 |
| `backend/src/queries/users.repository.js` | `sanitizeUser`; `deleteUser` rethrows | Admin endpoints returned `password_hash` and `OTPCode`; a refused delete looked like success |
| `backend/src/controllers/users.controller.js` | Sanitised user responses; 409 `USER_HAS_BOOKINGS` | Same |
| `backend/src/routes/train.route.js` | `GET /api/trains` registered; `DELETE /api/trains/:id` is `superAdminOnly` | The Trains and Carriages pages called an endpoint that did not exist (404); SRS FR-20 reserves deletion for super admins |
| `backend/src/routes/journey.route.js` | `GET /api/journeys` and `/api/journeys/trains` now need `protect` | The only data endpoints a guest could read |
| `backend/src/index.js` | `/api/health` no longer returns the raw database error | Internal detail leaked without authentication |
| `backend/src/controllers/{train,carriage,route,journey}.controller.js` | 500 responses use a generic message and log the error | Raw `error.message` reached the client |
| `backend/migrations/005_keep_cancelled_tickets.sql` (new) | Unique key moves from `(seat_id, journey_id)` to a virtual generated column that is NULL for cancelled tickets | A cancelled seat could only be rebooked by overwriting the old ticket, which erased the first passenger's history |
| `backend/src/queries/booking.repository.js` | `assertSeatsAreBookable` (journey scheduled and not departed, seats on the journey's train, seat free, locked); fare computed inside the transaction; no booking without seats; tickets are always inserted; history ordered newest first with status, train, seats, passengers | Seats from another train, cancelled or past journeys and empty EGP 0 bookings were accepted; history was ordered by name |
| `backend/src/controllers/booking.controller.js` | `normalizeSeats` and integer-id checks; seat taken, journey not bookable and seat-not-on-train answers carry their code; history adds `expected_delay_minutes`, `delaySource`, `fallbackReason`; "already cancelled" reads `booking_status` | The cancelled check read a column the query never selected |
| `backend/src/queries/ticket.repository.js`, `controllers/ticket.controller.js` | `POST /api/tickets` computes the price, validates journey and seat, ignores `price_paid` and `status`, and updates the booking total; cancelling a ticket lowers the total and cancels an emptied booking; admin update only allows cancelling; ownership uses `userOwnsBooking` | A passenger could add EGP 0 tickets on any seat; totals went stale |
| `backend/src/utils/errors.js`, `utils/validation.js` (new) | Shared error and input helpers | — |
| `frontend/src/pages/auth/LoginPage.jsx` | Quick Demo buttons removed; redirect uses `isAdmin()` | The buttons wrote a signed-in admin into the browser store |
| `frontend/src/components/layout/Navbar.jsx`, `AdminSidebar.jsx` | Sign-out calls `POST /api/auth/logout`; admin link uses `isAdmin()`; sidebar labels match pages and Carriages has a link; name reads `full_name` | The httpOnly cookie survived sign-out; super admins had no admin link |
| `frontend/src/router/ProtectedRoute.jsx`, `frontend/.env.example` | Unused bypass flag and commented fake-session code removed | Remnants of a frontend auth bypass |
| `backend/tests/bookingValidation.test.js` (new) | 6 tests: validators, sanitising, request rejection | — |
| `backend/tests/bookingIntegration.test.js` (new) | 7 tests inside a transaction that is always rolled back, including cancel then rebook with both histories | — |

Result: 32/32 backend tests pass. Migration 005 applied to the local database and re-run to confirm it is a no-op. Applied on MariaDB 11.8.9; the VIRTUAL column was chosen because MySQL 8 documents restrictions for stored generated columns on columns with `ON UPDATE CASCADE` foreign keys.

Not done in this batch: the admin Trains page still shows its delete button to plain admins (the API refuses it); handled with the admin screens.

## Batch 2 — assistant and Smart Route Planner

New files:

| File | What it is |
|---|---|
| `backend/src/services/chatbot/nlu.js` | Rule-based parser: stations (city, station name, common spellings), dates, priorities, hours, booking numbers, and which question was asked |
| `backend/src/services/chatbot/tools.js` | The allowlist of 12 read-only tools and how their answers are worded |
| `backend/src/services/chatbot/chatbot.service.js` | Picks and runs one tool, remembers the previous question per user for 30 minutes, refuses write tools unless confirmed in the next message |
| `backend/src/queries/chatbot.repository.js` | The only data access the assistant has: parameterised reads, the planner and the delay service |
| `backend/src/controllers/chatbot.controller.js`, `routes/chat.route.js` | `POST /api/chat` |
| `frontend/src/components/chat/ChatWidget.jsx`, `frontend/src/api/chat.api.js` | Floating "Ask" widget for signed-in users |
| `backend/tests/chatbot.test.js` | 17 tests with injected data (no database) |

Changed:

| File | Change | Root cause it fixes |
|---|---|---|
| `backend/src/middlewares/rateLimiters.js`, `index.js` | Chat path has its own limiter (30 a minute per IP and user); CORS runs before the limiters | A conversation could use up the global budget; 429 answers lacked CORS headers |
| `frontend/src/layouts/MainLayout.jsx`, `AdminLayout.jsx` | Mount the chat widget | — |
| `frontend/src/pages/passenger/RoutePlannerPage.jsx` | Accepts `/route-planner?from=&to=&date=&priority=` | Assistant hand-off (improvement 1) |
| `backend/src/services/routePlanner.service.js` | The last `2 × transfers + 1` trace slots are kept for the final-route steps; impossible dates such as 2026-13-45 are refused | A truncated trace had no final-route steps |
| `backend/src/services/aiDelay.service.js` | Delay cache key includes month and holiday flag | A heatmap request for another month could reuse this month's value |
| `backend/src/queries/journey.repository.js`, `controllers/journey.controller.js` | Journey response carries train number, type, status, cities and `price_per_seat` | "Train: —" and a price the page had to invent |
| `backend/scripts/demoRoutePlanner.js` | Prints local times | It printed UTC |
| `frontend/src/components/routePlanner/NetworkGraphCanvas.jsx` | Final route comes from the trace's own steps | Follows the backend change |
| `frontend/src/router/ProtectedRoute.jsx`, `AdminRoute.jsx`, `frontend/src/api/axios.js` | The guards decide after the session check; a 401 clears the user | A valid cookie with an empty browser store was sent to /login; an expired session failed one request at a time |
| `ai-service/requirements.txt` | `scikit-learn==1.9.1` | The committed model was trained with 1.9.1 and does not load under 1.10.0 |

What the assistant can do (all from live data): route alternatives, why a route is ranked as it is, direct trains with status and expected delay, delay outlook, the passenger's own bookings, one booking by number, delay and cancellation notices for upcoming trips, an administrators-only system overview, and general help. Follow-ups work ("what about the cheapest?"). It cannot book, cancel or change anything: no such tool is registered and a tool marked as writing is refused until confirmed.

Verified against the live database and in the browser: route answers equal the planner's output; timetable answers list cancelled journeys; a misspelled station is reported; another passenger's booking is "not found"; the passenger is refused system figures; the planner link opens the planner with the search run.

Tests: 51/51 backend tests. Browser checks on the Route Planner at 1280×720 and 375×800: search, step/play/pause/reset/speed from the keyboard, truncated trace ending with "Final path", weight sliders, live replan (alternative and no-alternative), heatmap hour, same-station, past-date error, link with priority. Not checked in a browser: reduced motion (verified in code only) and the loading skeleton (answers arrived too quickly to see it).

Difference to document: with model delays the `safest` Cairo → Aswan option is the trip via Asyut (9h 30m); with historical averages it is the direct train (12h 30m).

## Batch 3 — broken screens and backend answers

Frontend:

| File | Change | Root cause it fixes |
|---|---|---|
| `frontend/src/utils/apiError.js` (new) | Reads the reason the server sent with an error | Pages showed "Save failed" when the server had said why |
| `pages/admin/TrainsPage.jsx`, `CarriagesPage.jsx`, `RoutesPage.jsx`, `StationsPage.jsx`, `JourneysPage.jsx`, `UsersPage.jsx` | Correct response keys; no built-in placeholder rows; lists are re-read after every change; refused deletes keep the row and say why; edit and delete only where the SRS allows | Lists were empty or showed invented data; new rows got made-up ids; deletes reported success when refused |
| `pages/admin/RoutesPage.jsx` | Create form picks stations from a list and sends station ids | The form sent station names, so every create failed |
| `pages/admin/StationsPage.jsx` | Only columns the database has (name, city, state) | Code, platforms and status were shown but never stored |
| `pages/admin/JourneysPage.jsx` | Delete calls the API; an update sends only times and status | Delete only removed the row on screen |
| `pages/admin/TrainsPage.jsx` | Train types are `express` and `normal` | The form offered four types the system does not use |
| `pages/passenger/JourneyDetailsPage.jsx` | Fare and train come from the journey response | EGP 1,470 per seat was invented; the server charges distance × EGP 0.50 |
| `pages/passenger/BookingPage.jsx` | Shows the stored total; a refresh returns to the seat page; the request sends only what the API uses | Confirmation showed the invented price; a refresh left an empty wizard |
| `pages/passenger/BookingDetailsPage.jsx` | Imports its date helpers; seats, train and a cancelled notice; Print prints; no decorative "QR code" | The page crashed with "formatDate is not defined" |
| `pages/passenger/SearchResultsPage.jsx` | Type filter matches the data; date changes are fetched; pages beyond 5 reachable; no class filter | Filters could never match; a new date showed old results |
| `pages/passenger/ProfilePage.jsx` | Real recent bookings and the signed-in name | Three hardcoded trips and a made-up identity |
| `pages/passenger/HomePage.jsx` | Upcoming routes with their next departure | A hardcoded "EGP 350" on old trips |

Backend:

| File | Change | Root cause it fixes |
|---|---|---|
| `queries/*.repository.js` | Every catch block rethrows | A failed write looked like success (201 with no id) |
| `utils/errors.js` | `describeError`, `respondError` | Refusals became bare 500s |
| `controllers/*.controller.js` | Answers carry the reason (409 still in use, 400 missing related record, 409 duplicate) | — |
| `queries/journey.repository.js`, `controllers/journey.controller.js` | Partial update; status allowlist; existence checked before updating; dates written as `Date` objects | A status-only update wrote NULL times; an unchanged save answered 404; UTC strings were stored two hours off |
| `queries/journey.repository.js` | Journey list selects the journey's own status | The train's status overwrote it: every journey looked "active" |
| `queries/train.repository.js` | One case for table aliases; lower-case table name | Linux MySQL and MariaDB treat alias and table names as case-sensitive: search, scheduled journeys and counts failed (hidden before as empty answers) |
| `services/chatbot.repository.js` | Search fixed through the same query | — |
| `frontend/src/router/ProtectedRoute.jsx`, `AdminRoute.jsx`, `store/authStore.js`, `api/axios.js` | Guards decide after the session check; one shared session check; only a 401 signs out | A valid session was sent to /login; a "429" or network error signed the user out |
| `backend/src/middlewares/rateLimiters.js` | Session reads are not counted; chat limiter key check | Each page load used two of the 100 requests |
| `backend/src/config/db.js` | `backend/.env` is found by its own location | Scripts started from the repository root had no database settings |

Tests: `tests/crudErrors.test.js` (2). Total at the end of this batch: 53.

## Batch 4 — demo data and improvements

| File | Change |
|---|---|
| `backend/scripts/seedRouteNetwork.js` | Roster of 18 trains, no train on two trips at once; weekday cancellations; a train in maintenance; 36 on-time historical trips; past seeded trips are closed as completed; existing trips are moved to their roster train unless they have tickets; the summary prints the number of train conflicts |
| `backend/scripts/seedDemoData.js` (new) | Three accounts in `@demo.railegypt.test` and 33 bookings covering every situation; password from `DEMO_PASSWORD`; refuses to run in production |
| `backend/scripts/removeDemoData.js` (new) | Removes only the demo accounts with their bookings and tickets |
| `package.json` | `seed:demo`, `seed:demo:reset` |
| `GET /api/journeys/status-counts`, `queries/route.repository.js` | Counts by status for the dashboard; trains per route |
| `pages/admin/DashboardPage.jsx` | Figures and breakdowns from the database; one failed request no longer blanks the page (improvement 3) |
| `pages/passenger/MyBookingsPage.jsx`, `components/layout/TripNotifications.jsx` (new), `controllers/booking.controller.js`, `queries/booking.repository.js` | Status, train, seats, amount and the expected delay or cancellation of trips to come; the navbar bell shows the same notices (improvement 2) |
| `docs/data-guide.md` (new), `README.md`, `backend/.env.example` | How to create and reset the data, what it contains, what is simulated |
| `ai-service/requirements.txt` | `scikit-learn==1.9.1` |

The Route Planner hand-off from the assistant is improvement 1 (batch 2).

## Batch 5 — verification

Executed: 53/53 backend tests; production build; every GET endpoint called with an admin session (45 answer 200, the 46th is a ticket id that does not exist); three seed runs in a row change nothing.

In the browser, as the demo passenger: sign-in through the form, home, search, seat page (fare, booked seats), the four booking steps, confirmation with the stored total, My Trips (9 upcoming, 2 completed, 7 cancelled with notices), ticket page, cancel with confirmation and the seat released, profile, another passenger's booking refused (404), admin endpoints refused (403), the assistant on own bookings and on another passenger's booking number. As the demo admin: dashboard counts, trains (18), journeys (651 with true statuses), users, routes, stations, carriages, a station created and deleted through the page, the assistant's system overview. As a passenger on an admin page: access denied. Route Planner: search, replay from the keyboard, truncated trace, sliders, replan, heatmap, link with priority, phone width. With the AI service stopped: `historical_average` everywhere and "Historical" badges; started again: `model`.

Also fixed after seeing it in the browser: the bell (no name, no action, permanent dot) and the language switch (did nothing) in `Navbar.jsx`, `AdminTopBar.jsx`, `DashboardPage.jsx`; the mobile menu button had no name.

## Remaining limitations

- The assistant is rule-based: short, clear questions only.
- Multi-leg routes are not bookable as one booking.
- Times have no time zone: server and browser must use the same one.
- No error boundary in React: an unexpected rendering error replaces the page with an error screen.
- Still decorative: "Remember me", "Forgot password?", the footer links, the dashboard "+" button, the card form in the payment step (payment is simulated).
- Registration marks accounts verified and still tries to send an OTP email; without `BREVO_API_KEY` the email is skipped with a log line.
- The committed model needs scikit-learn 1.9.1.
- `frontend/skills` (4,452 files) and `frontend/.vite` are tracked in git but are not application code.
- The SRS was not updated for the assistant.

## After your review (12 December)

| You reported | Cause | Fix |
|---|---|---|
| "Too many requests, please try again later." on registration, without heavy use | The shared limit of 100 requests per 15 minutes per IP address existed before this work. It is too small for the app: in development React sends each request twice, and one page costs 6 (a journey) to 12 (the dashboard) requests, so about ten page views used it up. Registration was simply the next request. | `backend/src/middlewares/rateLimiters.js`: 600 per 15 minutes, override with `GLOBAL_RATE_LIMIT_MAX`. Sign-in and account changes keep 10 per hour, the planner 600, the assistant 30 per minute. |
| "This journey has already departed" only at the payment step | Clicking Search without a route listed every scheduled journey, including ones that had left (19 at the time), because a journey keeps the status `scheduled` after it leaves. | `queries/train.repository.js`: the list offers only trips that have not left. `JourneyDetailsPage.jsx`: a red notice, seats cannot be selected, the booking button is disabled. `BookingPage.jsx`: if the server still refuses, back to the search. `JourneysPage.jsx`: such trips read "departed". The assistant marks them DEPARTED. |
| The dashboard "+" did nothing | It was a decoration. | `DashboardPage.jsx`: an "Add new" menu (Train, Carriage, Route, Station, Journey). "View Alerts" now leads to My Trips instead of back to the dashboard. |

Tests: 54 of 54 (one new for the journey list, one extended for the assistant). Verified on the running app: the limit header reads 600; the journey list offers 242 trips and none has left; the seat page of the 05:30 train shows the notice and keeps its button disabled; a registration through the API answers 201; the "+" menu opens, closes on Escape or an outside click, and a choice opens that page.

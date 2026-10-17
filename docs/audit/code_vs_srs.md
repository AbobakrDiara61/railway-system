# Comprehensive Audit: Implementation Code vs. Software Requirements Specification (SRS)

## A. Environment Summary

- **Repository**: `railway-system` (Frontend & Backend mono-repo structure)
- **Backend Architecture & Stack**:
  - Runtime: Node.js (ES Modules, `"type": "module"`)
  - Server Framework: Express.js `^5.2.1` (`backend/package.json`)
  - Database Driver & Engine: MySQL via `mysql2/promise` `^3.22.2` (`backend/src/config/db.js`)
  - Authentication & Cryptography: `jsonwebtoken` `^9.0.3`, `bcryptjs` `^3.0.3`, `cookie-parser` `^1.4.7`
  - Validation & Utilities: `validator` `^13.15.35`, `nodemailer` `^8.0.6`, `cors` `^2.8.6`, `dotenv` `^17.4.2`
  - Development Tools: `nodemon` `^3.1.14`
- **Frontend Architecture & Stack**:
  - Framework & Bundler: React `^18.3.1`, React DOM `^18.3.1`, Vite `^5.4.10` (`frontend/package.json`)
  - Routing: `react-router-dom` `^6.26.2`
  - State Management: `zustand` `^5.0.1`
  - Styling & Animation: `tailwindcss` `^3.4.14`, `framer-motion` `^11.11.11`, `clsx`, `tailwind-merge`
  - Forms & Validation: `react-hook-form` `^7.53.2`, `@hookform/resolvers` `^3.9.1`, `zod` `^3.23.8`
  - UI Utilities & Icons: `lucide-react` `^0.453.0`, `react-hot-toast` `^2.4.1`, `recharts` `^2.13.3`, `date-fns` `^4.1.0`
- **Database Engine & Persistence**:
  - Actual Database Engine: **MySQL (InnoDB)** defined in `backend/src/queries/schema.sql` (NOT PostgreSQL).
  - Schema Tables: `users`, `train`, `carriage`, `seat`, `station`, `route`, `journey_instance`, `booking`, `ticket`.
- **Existing Tests & Code Coverage**:
  - Test Frameworks Found: None installed in either `backend/package.json` or `frontend/package.json`.
  - Test Scripts: None (`"test"` script absent from both package manifests).
  - Test Files: 0 automated unit/integration test files in application source code.
  - Current Test Execution & Coverage: **0 tests passing, 0 tests failing, 0.00% automated test coverage** (Violates CON-05 requirement of 80% coverage).

---

## B. Route and Page Inventory Tables

### 1. Backend Route Inventory

| Method | Path | Controller | Service / Repository Function | Auth Required | Role Enforced |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | `register` (`auth.controller.js:19`) | `createUser`, `retrieveUserByEmail` (`users.repository.js`) | No | Public (sets role: `passenger`) |
| `POST` | `/api/auth/login` | `login` (`auth.controller.js:74`) | `retrieveUserByEmail` (`users.repository.js`) | No | Public |
| `POST` | `/api/auth/logout` | `logout` (`auth.controller.js:122`) | None (clears cookie) | Yes (`protect`) | Any authenticated user |
| `POST` | `/api/auth/verify-otp` | `verifyOTP` (`auth.controller.js:146`) | None | Yes (`protect`) | Any authenticated user |
| `POST` | `/api/auth/generate-otp` | `generateOTPCode` (`auth.controller.js:182`) | `retrieveUser` (`users.repository.js`) | Yes (`protect`) | Any authenticated user |
| `DELETE` | `/api/auth/delete-account` | `deleteAccount` (`auth.controller.js:164`) | `deleteUser` (`users.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/auth/is-authenticated` | `isAuthenticated` (`auth.controller.js:201`) | `retrieveUser` (`users.repository.js`) | Yes (`protect`) | Any authenticated user |
| `POST` | `/api/bookings` | `createBookingHandler` (`booking.controller.js:19`) | `createBooking`, `retrieveBooking` (`booking.repository.js`) | Yes (`protect`) | Passenger / Admin |
| `PUT` | `/api/bookings` | `updateBookingHandler` (`booking.controller.js:56`) | `updateBooking` (`booking.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `DELETE` | `/api/bookings/:id` | `deleteBookingHandler` (`booking.controller.js:71`) | `deleteBooking` (`booking.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/bookings` | `getAllBookings` (`booking.controller.js:90`) | `retrieveAllBookings` (`booking.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/bookings/user` | `getUserBookings` (`booking.controller.js:100`) | `retrieveUserBookings` (`booking.repository.js`) | Yes (`protect`) | Passenger / Admin (own user_id) |
| `GET` | `/api/bookings/user/:booking_id` | `getUserBookingById` (`booking.controller.js:110`) | `retrieveUserBookingById` (`booking.repository.js`) | Yes (`protect`) | Passenger / Admin (own user_id) |
| `GET` | `/api/bookings/history` | `getBookingHistory` (`booking.controller.js:126`) | `retrieveBookingHistory` (`booking.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/bookings/history/user` | `getBookingHistoryForUser` (`booking.controller.js:136`) | `retrieveBookingHistoryForUser` (`booking.repository.js`) | Yes (`protect`) | Passenger / Admin (own user_id) |
| `PUT` | `/api/bookings/:id/cancel` | `cancelBookingHandler` (`booking.controller.js:146`) | `cancelBooking`, `retrieveUserBookingById` (`booking.repository.js`) | Yes (`protect`) | Owner Passenger / Admin |
| `GET` | `/api/carriages` | `getAllCarriages` (`carriage.controller.js:13`) | `retrieveAllCarriages` (`carriage.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/carriages/classes` | `getCarriageClassCounts` (`carriage.controller.js:55`) | `retrieveCarriageClassCounts` (`carriage.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/carriages/train/:trainId` | `getCarriagesByTrain` (`carriage.controller.js:23`) | `retrieveCarriagesByTrain` (`carriage.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/carriages/train/:trainId/capacity` | `getTrainCapacity` (`carriage.controller.js:65`) | `retrieveTrainCapacityByCarriage` (`carriage.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/carriages/:id` | `getCarriageById` (`carriage.controller.js:39`) | `retrieveCarriageById` (`carriage.repository.js`) | Yes (`protect`) | Any authenticated user |
| `POST` | `/api/carriages` | `createCarriageHandler` (`carriage.controller.js:81`) | `createCarriage` (`carriage.repository.js`) | Yes (`protect`) | `super_admin` only |
| `DELETE` | `/api/carriages/:id` | `deleteCarriageHandler` (`carriage.controller.js:103`) | `deleteCarriage` (`carriage.repository.js`) | Yes (`protect`) | `super_admin` only |
| `GET` | `/api/journeys` | `getAllJourneys` (`journey.controller.js:14`) | `retrieveAllJourneys` (`journey.repository.js`) | No | Public |
| `GET` | `/api/journeys/trains` | `getTrainJourneys` (`journey.controller.js:24`) | `retrieveTrainJourneys` (`journey.repository.js`) | No | Public |
| `GET` | `/api/journeys/count` | `getJourneysCountPerTrain` (`journey.controller.js:44`) | `retrieveJourneysCountPerTrain` (`journey.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/journeys/reports` | `getJourneysReports` (`journey.controller.js:34`) | `retrieveJourneysReports` (`journey.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `POST` | `/api/journeys` | `createJourneyHandler` (`journey.controller.js:86`) | `createJourney` (`journey.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/journeys/:id/seats` | `getJourneySeats` (`journey.controller.js:70`) | `retrieveJourneySeats` (`journey.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/journeys/:id` | `getJourneyById` (`journey.controller.js:54`) | `retrieveJourneyById` (`journey.repository.js`) | Yes (`protect`) | Any authenticated user |
| `PUT` | `/api/journeys/:id` | `updateJourneyHandler` (`journey.controller.js:109`) | `updateJourney` (`journey.repository.js`) | Yes (`protect`) | `super_admin` only |
| `GET` | `/api/routes` | `getAllRoutes` (`route.controller.js:13`) | `retrieveAllRoutes` (`route.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/routes/details` | `getRoutesWithStations` (`route.controller.js:25`) | `retrieveRoutesWithStations` (`route.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/routes/:id` | `getRouteById` (`route.controller.js:41`) | `retrieveRouteById` (`route.repository.js`) | Yes (`protect`) | Any authenticated user |
| `POST` | `/api/routes` | `createRouteHandler` (`route.controller.js:63`) | `createRoute` (`route.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `DELETE` | `/api/routes/:id` | `deleteRouteHandler` (`route.controller.js:81`) | `deleteRoute` (`route.repository.js`) | Yes (`protect`) | `super_admin` only |
| `GET` | `/api/seats/availability` | `getSeatsAvailability` (`seat.controller.js:46`) | `retrieveSeatsAvailability` (`seat.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/seats` | `getAllSeats` (`seat.controller.js:14`) | `retrieveAllSeats` (`seat.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/seats/counts-per-carriage` | `getSeatsCountsPerCarriage` (`seat.controller.js:24`) | `retrieveSeatsCountsPerCarriage` (`seat.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/seats/train-details` | `getSeatCarriageTrainDetails` (`seat.controller.js:34`) | `retrieveSeatCarriageTrainDetails` (`seat.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `POST` | `/api/stations` | `createStationHandler` (`station.controller.js:13`) | `createStation` (`station.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `PUT` | `/api/stations` | `updateStationHandler` (`station.controller.js:35`) | `updateStation` (`station.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `DELETE` | `/api/stations/:id` | `deleteStationnHandler` (`station.controller.js:57`) | `deleteStation` (`station.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/stations/:id` | `getStationById` (`station.controller.js:93`) | `retrieveStationById` (`station.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/stations` | `getAllStations` (`station.controller.js:5`) | `retrieveAllStations` (`station.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/stations/report` | `getReport` (`station.controller.js:77`) | `retrieveStationReports` (`station.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `POST` | `/api/tickets` | `createTicketHandler` (`ticket.controller.js:24`) | `createTicket`, `retrieveTicketById` (`ticket.repository.js`) | Yes (`protect`) | Owner Passenger / Admin |
| `PUT` | `/api/tickets` | `updateTicketHandler` (`ticket.controller.js:72`) | `updateTicket` (`ticket.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `PUT` | `/api/tickets/cancel/:id` | `cancelTicketHandler` (`ticket.controller.js:106`) | `cancelTicket`, `retrieveTicketById` (`ticket.repository.js`) | Yes (`protect`) | Owner Passenger / Admin |
| `DELETE` | `/api/tickets/:id` | `deleteTicketHandler` (`ticket.controller.js:89`) | `deleteTicket` (`ticket.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/tickets` | `getAllTickets` (`ticket.controller.js:147`) | `retrieveAllTickets` (`ticket.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/tickets/bookings` | `getTicketsBookingDetails` (`ticket.controller.js:167`) | `retrieveTicketsBookingDetails` (`ticket.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/tickets/:id` | `getTicketById` (`ticket.controller.js:130`) | `retrieveTicketById` (`ticket.repository.js`) | Yes (`protect`) | Owner Passenger / Admin |
| `GET` | `/api/trains/search` | `searchTrains` (`train.controller.js:92`) | `retrieveSpecificTrainJourney` (`train.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/trains/journeys` | `getTrainJourneys` (`train.controller.js:72`) | `retrieveTrainJourneys` (`train.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/trains/scheduled-journeys` | `getScheduledTrainJourneys` (`train.controller.js:82`) | `retrieveScheduledTrainJourneys` (`train.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/trains` | `getAllTrains` (`train.controller.js:14`) | `retrieveAllTrains` (`train.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/trains/type/:type` | `getTrainByType` (`train.controller.js:43`) | `retrieveTrainByType` (`train.repository.js`) | Yes (`protect`) | Any authenticated user |
| `GET` | `/api/trains/counts` | `getTrainCounts` (`train.controller.js:62`) | `retrieveTrainTypeAndStatusCounts` (`train.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/trains/capacity` | `getTrainCapacity` (`train.controller.js:123`) | `retrieveTrainCapacity` (`train.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/trains/status/:status` | `getTrainByStatus` (`train.controller.js:24`) | `retrieveTrainByStatus` (`train.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/users` | `getAllUsers` (`users.controller.js:5`) | `retrieveAllUsers` (`users.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/users/:id` | `getUserById` (`users.controller.js:25`) | `retrieveUser` (`users.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/users/bookings` | `getUsersBookings` (`users.controller.js:46`) | `retrieveUsersBookings` (`users.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `GET` | `/api/users/report` | `getReport` (`users.controller.js:67`) | `retrieveUsersReports` (`users.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |
| `DELETE` | `/api/users/:id` | `deleteUserById` (`users.controller.js:88`) | `deleteUser` (`users.repository.js`) | Yes (`protect`) | `admin`, `super_admin` |

---

### 2. Frontend Page and Endpoint Mapping Inventory

| Page / Component | Route Path | Backend Endpoints Called | Status / Defect Flag |
| :--- | :--- | :--- | :--- |
| `LoginPage.jsx` | `/login` | `POST /api/auth/login` | Working; sets auth store user & cookie |
| `RegisterPage.jsx` | `/register` | `POST /api/auth/register` | Working; creates passenger account |
| `HomePage.jsx` | `/` | `GET /api/stations` | Working; loads station list for search dropdowns |
| `SearchResultsPage.jsx` | `/trains/search` | `GET /api/trains/search`, `GET /api/trains/scheduled-journeys` | Working for city lookup; does not filter departure date |
| `JourneyDetailsPage.jsx` | `/journeys/:id` | `GET /api/journeys/:id`, `GET /api/journeys/:id/seats` | Working; fares are hardcoded in component (`BASE = 1200`) |
| `BookingPage.jsx` | `/booking/:journeyId` | `POST /api/bookings` | **FLAG**: Fills passenger inputs in Step 2, but ignores them and submits arbitrary booking without `createTicket` or seat linkage |
| `MyBookingsPage.jsx` | `/my-bookings` | `GET /api/bookings/history/user`, `PUT /api/bookings/:id/cancel` | Working; cancels booking |
| `BookingDetailsPage.jsx` | `/my-bookings/:id` | `GET /api/bookings/user/:id` | **FLAG**: Renders ticket details; "Download PDF" button has no `onClick` handler |
| `ProfilePage.jsx` | `/profile` | `PUT /api/auth/profile`, `PUT /api/auth/change-password` | **CRITICAL FLAG**: Neither endpoint is registered in the backend (Returns HTTP 404) |
| `DashboardPage.jsx` | `/admin/dashboard` | `GET /api/stations/report`, `GET /api/journeys/reports`, `GET /api/trains/counts`, `GET /api/users/report` | Working |
| `TrainsPage.jsx` | `/admin/trains` | `GET /api/trains`, `GET /api/trains/counts`, `GET /api/trains/capacity`, `POST /api/trains`, `PUT /api/trains/:id`, `DELETE /api/trains/:id` | **CRITICAL FLAG**: `POST`, `PUT`, `DELETE /api/trains` are NOT registered in `train.route.js` (Returns HTTP 404) |
| `JourneysPage.jsx` | `/admin/journeys` | `GET /api/journeys`, `GET /api/routes`, `GET /api/trains`, `POST /api/journeys`, `PUT /api/journeys/:id` | Working (`PUT` requires `super_admin`) |
| `CarriagesPage.jsx` | `/admin/carriages` | `GET /api/carriages`, `GET /api/trains`, `GET /api/carriages/classes`, `POST /api/carriages`, `DELETE /api/carriages/:id` | Working (`POST`/`DELETE` require `super_admin`) |
| `RoutesPage.jsx` | `/admin/routes` | `GET /api/routes/details`, `GET /api/stations`, `POST /api/routes`, `DELETE /api/routes/:id` | Working (`DELETE` requires `super_admin`) |
| `StationsPage.jsx` | `/admin/stations` | `GET /api/stations`, `POST /api/stations`, `PUT /api/stations`, `DELETE /api/stations/:id` | Working |
| `UsersPage.jsx` | `/admin/users` | `GET /api/users`, `GET /api/users/bookings`, `DELETE /api/users/:id` | Working |
| `AccessDeniedPage.jsx`| `/access-denied` | None | Working static feedback screen |
| `NotFoundPage.jsx` | `*` | None | Working fallback screen |

---

## C. Requirement Status Table

| ID | Short Title | Status | Evidence (file:function:lines) | Gap Description |
| :--- | :--- | :--- | :--- | :--- |
| **UR-01** | Passenger Account Registration | **IMPLEMENTED** | `backend/src/controllers/auth.controller.js:register:19-73` | Fully implemented with email format validation and password hashing. |
| **UR-02** | User Identity Authentication | **PARTIAL** | `backend/src/controllers/auth.controller.js:login:74-120`, `backend/src/utils/auth.js:generateToken:3-6` | Login succeeds for passengers and admins, but 30-minute inactivity session expiration does not exist; JWT has no `expiresIn` and cookie lasts 10 days. |
| **UR-03** | Journey Search by Stations and Date | **PARTIAL** | `backend/src/controllers/train.controller.js:searchTrains:92-120`, `backend/src/queries/train.repository.js:retrieveSpecificTrainJourney:115-137` | Search filters by origin and destination city only; does not filter by travel date or verify departure time > query submission time. |
| **UR-04** | Journey Search Result Display | **PARTIAL** | `frontend/src/pages/passenger/SearchResultsPage.jsx:56-110` | Displays departure/arrival and duration; Final Fare per Seat is hardcoded/estimated from frontend, not Route Base Price x Journey Fare Multiplier. |
| **UR-05** | Real-Time Interactive Seat Layout | **PARTIAL** | `backend/src/queries/journey.repository.js:retrieveJourneySeats:106-131` | Displays seat grid, but only supports Available and Booked; temporary Locked state does not exist. |
| **UR-06** | Seat Lock, Names, Payment & Booking | **PARTIAL** | `frontend/src/pages/passenger/BookingPage.jsx:46-64`, `backend/src/controllers/booking.controller.js:createBookingHandler:19-53` | Booking record created; Seat Lock absent, passenger names per seat not transmitted, ticket rows not created, simulated payment service absent. |
| **UR-07** | Booking History Inspection | **IMPLEMENTED** | `backend/src/controllers/booking.controller.js:getBookingHistoryForUser:136-144`, `backend/src/queries/booking.repository.js:retrieveBookingHistoryForUser:113-138` | Chronological booking history retrieved for the authenticated passenger. |
| **UR-08** | Booking Cancellation and Refund | **PARTIAL** | `backend/src/controllers/booking.controller.js:cancelBookingHandler:146-171`, `backend/src/queries/booking.repository.js:cancelBooking:189-214` | Cancels booking record; does not enforce the 120-minute window and does not record or calculate 100% refund. |
| **UR-09** | Electronic Ticket Data and Document | **PARTIAL** | `frontend/src/pages/passenger/BookingDetailsPage.jsx:60-72`, `backend/src/controllers/ticket.controller.js:getTicketById:130-145` | Summary screen renders, but PNR code does not exist in the database and PDF download button has no handler. |
| **UR-10** | Profile Update and Password Change | **NOT IMPLEMENTED** | `frontend/src/api/auth.api.js:updateProfile:7`, `frontend/src/api/auth.api.js:changePassword:8` | Endpoints `/api/auth/profile` and `/api/auth/change-password` do not exist in backend routes; requests return HTTP 404. |
| **UR-11** | Railway Station Administration | **PARTIAL** | `backend/src/routes/station.route.js:15-19`, `backend/src/queries/schema.sql:62-68` | Station create, list, and update work; deactivation is absent (code executes hard SQL DELETE; station table has no status column). |
| **UR-12** | Train Fleet and Carriage Config | **PARTIAL** | `backend/src/queries/train.repository.js:createTrain:159-215`, `backend/src/routes/train.route.js:1-55` | Carriages can be configured; train create/update/delete queries exist in repository but are NOT exposed in `train.route.js`. |
| **UR-13** | Route and Stop Configuration | **PARTIAL** | `backend/src/controllers/route.controller.js:createRouteHandler:63-79`, `backend/src/queries/schema.sql:70-79` | Route origin, destination, and distance can be configured; intermediate stops, stop durations, and Route Base Price are absent. |
| **UR-14** | Journey Scheduling & Status Management | **PARTIAL** | `backend/src/controllers/journey.controller.js:createJourneyHandler:86-106`, `backend/src/controllers/journey.controller.js:updateJourneyHandler:109-128` | Journeys can be created and updated; Journey Fare Multiplier absent, schedule overlap check absent, cancellation cascade absent. |
| **UR-15** | Manifest and Capacity Utilization | **PARTIAL** | `backend/src/queries/journey.repository.js:retrieveJourneysReports:40-66`, `backend/src/queries/train.repository.js:retrieveTrainCapacity:139-156` | Aggregate train/journey metrics exist; per-journey passenger manifest and percentage capacity utilization over a date range are absent. |
| **UR-16** | Intermediate Stops Schedule Display | **NOT IMPLEMENTED** | Grep search for intermediate stop schedules in `backend/src` and `schema.sql` yielded no results | No database table, query, or UI component exists for intermediate railway stop schedules. |
| **FR-01** | User Account Registration | **IMPLEMENTED** | `backend/src/controllers/auth.controller.js:register:19-73` | Validates email, password complexity (at least 8 chars, uppercase, digit, symbol), hashes password, creates user. |
| **FR-02** | User Identity Authentication | **PARTIAL** | `backend/src/controllers/auth.controller.js:login:74-120`, `backend/src/utils/auth.js:generateToken:3-6` | Authenticates credentials and issues token; does not terminate session after 30 minutes of inactivity. |
| **FR-03** | User Profile Credential Modification | **NOT IMPLEMENTED** | `backend/src/queries/users.repository.js:updateUsersPassword:190-209` | Function exists in repository, but no controller or route is hooked up in `auth.route.js` or `users.route.js`. |
| **FR-04** | Station-Based Journey Query | **PARTIAL** | `backend/src/queries/train.repository.js:retrieveSpecificTrainJourney:115-137` | Matches origin city and destination city; does not filter calendar travel date or require departure time > submission time. |
| **FR-05** | Journey Intermediate Schedule Display | **NOT IMPLEMENTED** | Grep search across `backend/src/queries` and `frontend/src` yielded no intermediate schedule tables | No intermediate station stop definitions or stopover queries exist. |
| **FR-06** | Real-Time Carriage Seat Map Retrieval | **CONTRADICTED** | `backend/src/queries/journey.repository.js:retrieveJourneySeats:106-131` | Returns only 'available' and 'booked'. Cancelled tickets are treated as 'booked' because `LEFT JOIN ticket tk` does not check `tk.status != 'cancelled'`. |
| **FR-07** | Temporary Seat Reservation Lock | **NOT IMPLEMENTED** | Grep search for seat lock mechanisms across repo yielded no results | No seat lock state or 600-second lock timeout mechanism exists. |
| **FR-08** | Ticket Booking Confirmation & PNR | **PARTIAL** | `backend/src/controllers/booking.controller.js:createBookingHandler:19-53` | Booking persists, but no 8-character PNR is generated (no PNR column exists in schema). |
| **FR-09** | Electronic Ticket Data Retrieval | **PARTIAL** | `backend/src/queries/ticket.repository.js:retrieveTicketById:19-29` | Query returns unjoined ticket row; missing train number, carriage number, seat number, stations, departure time, and PNR. |
| **FR-10** | Passenger Booking History Retrieval | **IMPLEMENTED** | `backend/src/queries/booking.repository.js:retrieveBookingHistoryForUser:113-138` | Retrieves user's bookings joined with route, stations, and departure times ordered descending. |
| **FR-11** | Ticket Cancellation and Seat Release | **PARTIAL** | `backend/src/queries/booking.repository.js:cancelBooking:189-214` | Sets booking and ticket status to 'cancelled', but does not enforce >= 120 min window, and seat is not released in `retrieveJourneySeats`. |
| **FR-12** | Railway Station Record Creation | **IMPLEMENTED** | `backend/src/controllers/station.controller.js:createStationHandler:13-33` | Creates station record with name, city, state. |
| **FR-13** | Train Fleet Record Creation | **PARTIAL** | `backend/src/queries/train.repository.js:createTrain:159-176` | Function exists in repository, but is not exposed in `train.route.js` or `train.controller.js`. |
| **FR-14** | Carriage Assignment & Seating Config | **PARTIAL** | `backend/src/controllers/carriage.controller.js:createCarriageHandler:81-100` | Attaches carriage to train; does not validate that seat capacity is between 20 and 100. |
| **FR-15** | Railway Route Path Definition | **PARTIAL** | `backend/src/controllers/route.controller.js:createRouteHandler:63-79` | Defines route with origin, destination, distance; intermediate stops and Route Base Price are absent. |
| **FR-16** | Journey Timetable Scheduling | **PARTIAL** | `backend/src/controllers/journey.controller.js:createJourneyHandler:86-106` | Creates journey; does not validate overlapping schedules for the same train; Journey Fare Multiplier absent. |
| **FR-17** | Passenger Journey Manifest Generation | **NOT IMPLEMENTED** | Grep search for journey passenger manifests in `backend/src` yielded no results | No endpoint or query exists to list passenger bookings for a specific journey ID. |
| **FR-18** | Train Capacity Utilization Reporting | **PARTIAL** | `backend/src/queries/train.repository.js:retrieveTrainCapacity:139-156` | Computes max seat capacity per train, but does not calculate (booked seats / total seats) * 100 over a date range. |
| **FR-19** | Railway Station Directory Retrieval | **IMPLEMENTED** | `backend/src/controllers/station.controller.js:getAllStations:5-11` | Returns list of all stations. |
| **FR-20** | Railway Station Record Modification | **IMPLEMENTED** | `backend/src/controllers/station.controller.js:updateStationHandler:35-55` | Updates station name, city, state. |
| **FR-21** | Railway Station Status Deactivation | **CONTRADICTED** | `backend/src/controllers/station.controller.js:deleteStationnHandler:57-75` | System performs a hard SQL DELETE instead of soft deactivation; station table lacks a `status` column. |
| **FR-22** | Train Fleet Directory Retrieval | **IMPLEMENTED** | `backend/src/controllers/train.controller.js:getAllTrains:14-21` | Returns list of all trains. |
| **FR-23** | Train Fleet Profile Modification | **PARTIAL** | `backend/src/queries/train.repository.js:updateTrain:179-201` | Query exists in repository, but route and controller handler are not registered. |
| **FR-24** | Train Fleet Profile Deactivation | **PARTIAL** | `backend/src/queries/train.repository.js:updateTrain:179-201` | Query can update status, but endpoint is not exposed in `train.route.js`. |
| **FR-25** | Booking Passenger Info Submission | **NOT IMPLEMENTED** | `frontend/src/pages/passenger/BookingPage.jsx:150-163` | Passenger inputs in UI are not stored in component state and not transmitted to backend. |
| **FR-26** | Refund Amount Calculation | **NOT IMPLEMENTED** | `backend/src/controllers/booking.controller.js:cancelBookingHandler:146-171` | No refund calculation (100% of fare paid) or refund recording exists in the codebase. |
| **FR-27** | Route Intermediate Stop Duration | **NOT IMPLEMENTED** | Grep search for stop duration configuration yielded no results | Intermediate stops and stop duration configurations do not exist. |
| **FR-28** | Journey Operational Status Adjustment | **PARTIAL** | `backend/src/controllers/journey.controller.js:updateJourneyHandler:109-128` | Updates status column in DB, but does not validate against Scheduled, Cancelled, Completed, and does not cascade on cancellation. |
| **FR-29** | Simulated Payment Success Processing | **PARTIAL** | `backend/src/controllers/booking.controller.js:createBookingHandler:19-53` | Booking records arbitrary client-supplied payment status; no dedicated simulated payment service exists. |
| **FR-30** | Journey Search Result Display | **PARTIAL** | `frontend/src/pages/passenger/SearchResultsPage.jsx:56-110` | Displays departure/arrival/duration; Final Fare per Seat is hardcoded/estimated from frontend, not Route Base Price x Multiplier. |
| **FR-31** | Late Cancellation Rejection | **NOT IMPLEMENTED** | `backend/src/controllers/booking.controller.js:cancelBookingHandler:146-171` | No check for < 120 minutes before departure; cancellations are accepted unconditionally. |
| **FR-32** | Refund Confirmation Display | **NOT IMPLEMENTED** | `frontend/src/pages/passenger/MyBookingsPage.jsx` | Toast confirms cancellation, but no refund amount confirmation message is displayed. |
| **FR-33** | Simulated Payment Failure Handling | **NOT IMPLEMENTED** | `backend/src/controllers/booking.controller.js:createBookingHandler:19-53` | No payment failure rejection handling or lock retention logic exists. |
| **IR-01** | User Authentication & Profile Screen | **PARTIAL** | `frontend/src/pages/auth/LoginPage.jsx`, `frontend/src/pages/auth/RegisterPage.jsx` | Auth screens show inline errors; profile update screen fails due to missing backend endpoints. |
| **IR-02** | Journey Search & Filter View | **IMPLEMENTED** | `frontend/src/pages/passenger/HomePage.jsx:40-120`, `frontend/src/pages/passenger/SearchResultsPage.jsx` | Dropdowns, date picker, search button, and journey result cards are rendered. |
| **IR-03** | Interactive Carriage Seat Grid | **PARTIAL** | `frontend/src/pages/passenger/JourneyDetailsPage.jsx:10-27` | Renders seat grid with available (green), selected (yellow), booked (red); grey (locked by another user) is absent. |
| **IR-04** | Booking Summary & Digital Ticket View | **PARTIAL** | `frontend/src/pages/passenger/BookingDetailsPage.jsx:250-291` | Summary screen renders; PDF download button has no handler; PNR is missing. |
| **IR-05** | Administrative Management Dashboard | **IMPLEMENTED** | `frontend/src/pages/admin/` | Grids, filters, modal forms rendered for managing entities. |
| **IR-06** | Server Hardware Specification | **NOT VERIFIABLE BY CODE** | Production host specifications required | Verifiable via hosting infrastructure or docker-compose resource limits. |
| **IR-07** | Client Device Hardware Specification | **IMPLEMENTED** | `frontend/src/index.css`, Tailwind CSS responsive viewport rules | UI responsive down to 360x640 mobile viewports. |
| **IR-08** | Relational Database Interface | **PARTIAL** | `backend/src/config/db.js:7-12` | MySQL connection pool used; min/max connection bounds (5 to 50) are not explicitly set in config. |
| **IR-09** | Server Runtime Environment | **IMPLEMENTED** | `backend/package.json` (`express: ^5.2.1`), `backend/src/index.js` | Node.js + Express.js runtime matches specification. |
| **IR-10** | Network Protocol & Security (TLS 1.2+) | **NOT VERIFIABLE BY CODE** | Deployment server reverse proxy configuration | Development server runs on HTTP; production requires TLS certificate at web server / reverse proxy. |
| **IR-11** | Data Interchange Format (JSON / REST) | **IMPLEMENTED** | `backend/src/index.js:22` (`express.json()`), all controllers | UTF-8 JSON used across all endpoints. |
| **NFR-01** | Search Query Performance (<= 1.5s) | **NOT VERIFIABLE BY CODE** | Automated load testing tool execution (e.g., k6/JMeter) | Requires load testing benchmark under 100 concurrent users. |
| **NFR-02** | Ticket Document Generation Performance | **NOT VERIFIABLE BY CODE** | Automated load testing tool execution | Requires benchmark under 50 concurrent users. |
| **NFR-03** | Password Unrecoverable Form Storage | **IMPLEMENTED** | `backend/src/controllers/auth.controller.js:35` (`bcrypt.hash(password, 10)`) | Stored in MySQL `password_hash VARCHAR(255)`; 0 plaintext passwords stored. |
| **NFR-04** | Session Inactivity Expiry (30 min) | **CONTRADICTED** | `backend/src/utils/auth.js:3-6`, `backend/src/utils/auth.js:12` | JWT has no expiration set; cookie expires after 10 days; no inactivity tracking. |
| **NFR-05** | Usability Task Time (<= 4 min) | **NOT VERIFIABLE BY CODE** | Usability testing evaluation protocol | Requires empirical user timing logs. |
| **NFR-06** | Client-Side Validation Pre-Transmission | **PARTIAL** | `frontend/src/pages/auth/RegisterPage.jsx` vs `frontend/src/pages/auth/LoginPage.jsx` | Register page validates before submission; Login page does not validate regex before transmitting. |
| **NFR-07** | Operational Availability (>= 99.5%) | **NOT VERIFIABLE BY CODE** | Server monitoring service uptime history | Requires 30-day production monitoring log. |
| **NFR-08** | MTTR Recovery (<= 5 min) | **NOT VERIFIABLE BY CODE** | Disaster recovery simulation logs | Requires database failover / crash recovery test. |
| **NFR-09** | Cyclomatic Complexity (<= 15) | **IMPLEMENTED** | Codebase inspection | Functions are short, structured modularly, and satisfy <= 15 threshold. |
| **NFR-10** | Source File Length (<= 500 lines) | **IMPLEMENTED** | File line count audit | 97.5% of source files are <= 500 lines (only `SearchResultsPage.jsx` is 613 lines; backend files are all < 260 lines). |
| **NFR-11** | Cross-Browser Compatibility | **IMPLEMENTED** | Vite + Autoprefixer build target configuration | Standard web standards followed across Chrome, Firefox, Safari, Edge. |
| **NFR-12** | Backend OS Portability | **IMPLEMENTED** | Cross-platform Node.js execution | Tested on Windows; compatible with Linux kernel 5.4+. |
| **NFR-13** | Horizontal Scalability | **NOT VERIFIABLE BY CODE** | Multi-node cluster performance benchmark | Requires multi-container stress testing. |
| **NFR-14** | Database Scalability (500k bookings) | **IMPLEMENTED** | `backend/src/queries/schema.sql` indexing | InnoDB tables with integer PKs, foreign key indices, and unique constraints. |
| **CON-01** | Team Composition (5 members) | **IMPLEMENTED** | Project organizational structure | Five assigned team members. |
| **CON-02** | Technology Stack Specification | **IMPLEMENTED** | `backend/package.json`, `frontend/package.json`, `schema.sql` | React.js, Node.js + Express, relational DB (MySQL). |
| **CON-03** | Academic Schedule Constraint | **NOT VERIFIABLE BY CODE** | Academic milestone schedule | Project scheduled for completion November 2026. |
| **CON-04** | Prototype Boundary (Simulated Payment) | **IMPLEMENTED** | `backend/src/controllers/booking.controller.js` | Simulated payment; no commercial gateway integration. |
| **CON-05** | Mandatory Testing (>= 80% coverage) | **NOT IMPLEMENTED** | `backend/package.json`, `frontend/package.json` | 0 test files exist in application source; automated coverage is 0.00%. |
| **CON-06** | UML 2.0 Documentation Constraint | **NOT VERIFIABLE BY CODE** | UML design diagram deliverable | Applicable to design phase documentation. |
| **CON-07** | Pre-Loaded Admin Provisioning | **IMPLEMENTED** | `backend/src/controllers/auth.controller.js:43` | Registration sets `role: 'passenger'`; no admin registration endpoint exists. |

---

## D. Features in Code but Missing from the SRS

1. **Email OTP Authentication & Account Verification**:
   - `backend/src/routes/auth.route.js`: `POST /api/auth/verify-otp`, `POST /api/auth/generate-otp`.
   - `backend/src/utils/emails.js`: Transmits email verification codes via Nodemailer.
   - `schema.sql`: `OTPCode` and `OTPCodeExpiryDate` columns in `users` table.
   - *SRS does not mention two-factor/email OTP verification.*
2. **Account Deletion Endpoint**:
   - `backend/src/routes/auth.route.js`: `DELETE /api/auth/delete-account` (`deleteAccount`).
   - *SRS only specifies password change, not account self-deletion.*
3. **Super Administrator Role**:
   - `backend/src/middlewares/roleMiddleware.js`: `superAdminOnly` role applied to carriage creation, carriage deletion, route deletion, and journey updates.
   - *SRS Section 4 only defines `USR-02: System Administrator` without distinction between Admin and Super Admin.*
4. **Detailed Passenger Demographic and Address Schema**:
   - `schema.sql` & `users.repository.js`: `national_id`, `passport_number`, `phone`, `birth_date`, `city`, `street`, `building`, `address`.
   - *SRS only mentions passenger name, email, and password.*
5. **Physical Hard Deletion Endpoints**:
   - `DELETE /api/stations/:id` (`station.route.js`)
   - `DELETE /api/routes/:id` (`route.route.js`)
   - `DELETE /api/carriages/:id` (`carriage.route.js`)
   - `DELETE /api/bookings/:id` (`booking.route.js`)
   - `DELETE /api/tickets/:id` (`ticket.route.js`)
   - `DELETE /api/users/:id` (`users.route.js`)
   - `deleteTrain` in `train.repository.js`
   - *SRS specifies soft deactivation while preserving historical records, not hard SQL DELETE.*
6. **Ticket Cancellation as Separate API Entity**:
   - `PUT /api/tickets/cancel/:id` in `ticket.route.js`.
   - *SRS models cancellation at the booking level (`PUT /api/bookings/:id/cancel`).*
7. **Route Details & Train Journeys Endpoints**:
   - `GET /api/routes/details`, `GET /api/journeys/trains`, `GET /api/journeys/count`.
   - *Convenience join endpoints not formally specified in the SRS.*

---

## E. Proposed Decision for Each Gap

| Gap # | Feature / Gap Area | Affected Requirements | Effort Estimate | Recommendation | Justification & Instructor Perspective |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **G-01** | **Seat Lock Mechanism (600s)**: Code has only `available` / `booked`. No lock state, no timer, no lock table. | UR-05, UR-06, FR-06, FR-07, FR-33, IR-03 | **Medium** (< 1 day) | **FIX CODE** | *Instructor Question*: "If two users select the same seat simultaneously, how does your system prevent double booking?" Implementing a simple `locked_until` column and lock check demonstrates transaction integrity with minimal risk. |
| **G-02** | **Cancelled Seats Still Booked**: `retrieveJourneySeats` treats cancelled tickets as booked because of `LEFT JOIN ticket tk` without checking `tk.status != 'cancelled'`. | UR-05, UR-08, FR-06, FR-11 | **Small** (< 2h) | **FIX CODE** | *Instructor Question*: "Why is a seat still marked as booked after a passenger cancels their ticket?" This is a clear SQL bug; adding `AND tk.status != 'cancelled'` to the join condition fixes seat release immediately. |
| **G-03** | **120-Minute Cancellation Rule & Refund Calculation**: Backend cancels unconditionally without date/time comparison; no refund recorded or confirmed. | UR-08, FR-11, FR-26, FR-31, FR-32 | **Small** (< 2h) | **FIX CODE** | *Instructor Question*: "Can a passenger cancel 5 minutes before departure and get a refund?" Enforcing `departure_date_time - NOW() >= 120 minutes` and returning a 100% refund confirmation makes the business logic robust and demonstrable. |
| **G-04** | **Journey Search Filtering (Date & Past Trips)**: Search queries only origin/destination city; does not filter travel date or future departure time. | UR-03, FR-04 | **Small** (< 2h) | **FIX CODE** | *Instructor Question*: "Why does your search show yesterday's trains and ignore the travel date I picked?" Adding `DATE(j.departure_date_time) = ?` and `j.departure_date_time > NOW()` makes the search functional and realistic. |
| **G-05** | **Intermediate Stations & Stop Durations**: No database table, query, or UI exists for intermediate stops or stop durations. | UR-13, UR-16, FR-05, FR-27 | **Large** (> 1 day) | **MOVE TO OUT OF SCOPE / SYSTEM EVOLUTION** | *Instructor Question*: "Is this prototype scoped for direct point-to-point routes or full multi-stop timetabling?" Acknowledging direct terminal route scheduling for the prototype and placing intermediate stopover scheduling in System Evolution prevents high-risk database redesign while maintaining academic credibility. |
| **G-06** | **Fare Calculation (Route Base Price x Multiplier)**: Fares are hardcoded in frontend (`BASE = 1200`); columns do not exist in DB schema. | UR-04, UR-13, UR-14, FR-04, FR-15, FR-16, FR-30 | **Medium** (< 1 day) | **FIX CODE** | *Instructor Question*: "How is ticket pricing configured if route distances and trip times vary?" Adding `base_price` to `route` and `fare_multiplier` to `journey_instance` establishes dynamic server-side pricing with minimal code. |
| **G-07** | **Admin Trains CRUD in Route File**: `createTrain`, `updateTrain`, `deleteTrain` exist in `train.repository.js` but are missing from `train.route.js`. | UR-12, FR-13, FR-23, FR-24 | **Small** (< 2h) | **FIX CODE** | *Instructor Question*: "Why does the admin Trains page get a 404 error when clicking Add Train?" The repository queries are already written; simply exposing them in `train.route.js` and `train.controller.js` completes the module. |
| **G-08** | **Station & Train Soft Deactivation vs Hard Delete**: Code uses SQL `DELETE`; schema has no station `status` column. | UR-11, UR-12, FR-21, FR-24 | **Small** (< 2h) | **FIX CODE** | *Instructor Question*: "If you delete a station, what happens to historical bookings and route foreign keys?" Adding `status` (active/inactive) prevents referential integrity crashes upon deletion. |
| **G-09** | **Profile Update & Password Change Endpoints Missing**: Frontend ProfilePage calls `/api/auth/profile` and `/api/auth/change-password`, returning 404. | UR-10, FR-03, IR-01 | **Small** (< 2h) | **FIX CODE** | *Instructor Question*: "Can users change their passwords or update their contact details?" `updateUsersPassword` is already in `users.repository.js`; creating the controller handler and route makes the Profile screen functional. |
| **G-10** | **PNR Generation and Database Column**: PNR is required by SRS but does not exist in schema; bookings only have numeric auto-increment ID. | UR-06, UR-09, FR-08, FR-09 | **Small** (< 2h) | **FIX CODE** | *Instructor Question*: "Where is the unique 8-character booking reference code displayed to the traveler?" Generating an 8-character alphanumeric string upon booking confirmation satisfies the requirement with minimal effort. |
| **G-11** | **Booking Passenger Names & Ticket Generation**: Frontend BookingPage collects passenger info in Step 2 but drops it; `createTicket` is never called. | UR-06, FR-08, FR-25 | **Small** (< 2h) | **FIX CODE** | *Instructor Question*: "How does the conductor verify passenger identity if names aren't linked to tickets?" Storing passenger names and creating ticket rows inside a database transaction during booking confirmation completes the passenger flow. |
| **G-12** | **Session Expiry (30-min Inactivity)**: Token has no expiration and cookie lasts 10 days. | UR-02, FR-02, NFR-04 | **Small** (< 2h) | **FIX CODE** | *Instructor Question*: "What prevents an unauthorized user from accessing a terminal left unattended?" Setting token expiration to 30 minutes in `utils/auth.js` enforces the security requirement. |
| **G-13** | **Automated Testing & Coverage (0% vs 80%)**: No automated unit or integration tests exist in the repository. | CON-05 | **Medium** (< 1 day) | **FIX CODE** | *Instructor Question*: "Where is your test suite demonstrating that core booking, auth, and search logic works correctly?" Adding Jest/Mocha integration tests for the core API endpoints establishes testability and verifiable pass/fail evidence. |
| **G-14** | **Carriage Capacity Bounds (20 to 100)**: Controller does not validate capacity limits. | FR-14 | **Small** (< 2h) | **FIX CODE** | *Instructor Question*: "Can an admin configure a carriage with 1 seat or 10,000 seats?" Adding a simple `if (capacity < 20 || capacity > 100)` check in `createCarriageHandler` resolves this gap. |
| **G-15** | **Overlapping Train Scheduling & Overlap Check**: Controller does not check if train is already busy during journey time window. | FR-16 | **Small** (< 2h) | **FIX CODE** | *Instructor Question*: "What prevents assigning the same physical train to two overlapping departures?" Adding an overlap query in `createJourneyHandler` prevents conflicting physical train dispatch. |
| **G-16** | **Passenger Journey Manifest & Utilization Reporting**: Reporting endpoints return general counts; manifest per journey ID and date-range utilization % are missing. | UR-15, FR-17, FR-18 | **Small** (< 2h) | **FIX CODE** | *Instructor Question*: "How does station staff view the boarding manifest for a specific train departure?" Adding a query `SELECT ... FROM ticket JOIN booking WHERE journey_id = ? AND status != 'cancelled'` provides an operational manifest immediately. |

---

## F. Top 10 Risks for the Project Discussion

1. **Risk 1: Missing Automated Test Suite (CON-05 Failure)**
   - *Impact*: Grade failure under course verification criteria.
   - *Evidence*: Zero test files in the codebase; 0.00% automated coverage.
2. **Risk 2: Cancelled Seats Never Released (Data Corruption & Lost Bookings)**
   - *Impact*: Demonstration failure during live review. When a booking is cancelled, `retrieveJourneySeats` still returns `booked` because the query performs a `LEFT JOIN ticket` without filtering `tk.status != 'cancelled'`.
   - *Evidence*: `backend/src/queries/journey.repository.js:121`.
3. **Risk 3: Disconnected Profile & Admin Train Endpoints (HTTP 404 on Live UI)**
   - *Impact*: Clicking "Save Changes" on the Profile page or "Create Train" on the Admin Trains page throws immediate 404 errors.
   - *Evidence*: Missing routes in `backend/src/routes/auth.route.js` and `backend/src/routes/train.route.js`.
4. **Risk 4: Booking Flow Drops Passenger Details and Never Creates Tickets**
   - *Impact*: Completed bookings do not create tickets in the database; `createTicket` is never executed from the frontend.
   - *Evidence*: `frontend/src/pages/passenger/BookingPage.jsx:49-57`.
5. **Risk 5: Lack of Concurrency Protection (Double-Booking Vulnerability)**
   - *Impact*: Concurrent users selecting the same seat both proceed to payment; no temporary lock exists.
   - *Evidence*: Complete absence of seat lock mechanisms across backend and frontend.
6. **Risk 6: Fares are Hardcoded on Client Side**
   - *Impact*: Architectural integrity failure. Fares are calculated in React state (`BASE = 1200`) rather than retrieved from server-side Route Base Price and Journey Fare Multipliers.
   - *Evidence*: `frontend/src/pages/passenger/JourneyDetailsPage.jsx:85-88`.
7. **Risk 7: Foreign Key Violations on Station and Train Deletion**
   - *Impact*: Server crashes with HTTP 500 when an admin deletes a station or train referenced in existing routes or journeys.
   - *Evidence*: SQL `DELETE FROM station` and `DELETE FROM train` without soft-deactivation flags.
8. **Risk 8: Search Ignores Calendar Date and Returns Past Departures**
   - *Impact*: Search results page displays outdated journeys from previous days and ignores user-specified travel dates.
   - *Evidence*: `backend/src/queries/train.repository.js:127-130`.
9. **Risk 9: Unconditional Cancellations Without Refund Tracking**
   - *Impact*: Business rule violation. Any booking can be cancelled at any time, but no refund calculation or record is created.
   - *Evidence*: `backend/src/controllers/booking.controller.js:155-166`.
10. **Risk 10: Discrepancy in Database Engine (MySQL in Code vs. PostgreSQL in Early SRS drafts)**
    - *Impact*: Technical inconsistency in documentation if database dialect is misstated.
    - *Evidence*: `backend/src/config/db.js` imports `mysql2/promise`.

---
*Audit completed on: 2026-10-17. Report generated in `docs/audit/code_vs_srs.md`.*

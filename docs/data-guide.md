# Data guide

Everything in this database is **simulated demo data**, not operational railway data. Timetable, delays and accounts exist to show how the system works.

## How to create and reset the demo data

From the repository root, with the database settings in `backend/.env`:

```
npm run seed:demo          # timetable for the next 7 days + demo accounts and bookings
npm run seed:demo:reset    # remove the demo accounts, bookings and tickets, then seed again
```

- Both commands are idempotent: running them again adds nothing.
- The timetable covers the next seven days, so run `npm run seed:demo` again before a demo on a later week.
- `DEMO_PASSWORD` in `backend/.env` (or in the shell) sets the password of the three demo accounts. Without it a random password is generated and printed once. The scripts refuse to run when `NODE_ENV=production`.
- Demo data is never deleted by the seed. `seed:demo:reset` removes only the demo accounts and their bookings and tickets; stations, trains, routes and journeys stay.
- The database schema is in `backend/src/queries/schema.sql` plus `backend/migrations/001` to `005`. Apply the migrations that are missing; each one is safe to run twice.

## Demo accounts

Accounts in the reserved domain `@demo.railegypt.test`:

| Account | Email | Role | What it shows |
|---|---|---|---|
| Nour Hassan | `nour.hassan@demo.railegypt.test` | passenger | two seats booked together, a booking she cancelled, past trips |
| Omar Farouk | `omar.farouk@demo.railegypt.test` | passenger | wallet payment, the seat Nour cancelled, a trip the operator cancelled, a sold-out journey |
| Demo Admin | `admin@demo.railegypt.test` | admin | administration pages and the assistant's system overview |

An admin can also ask the assistant for a system overview. Super-admin functions (deleting trains, changing or deleting journeys, deleting routes) need a `super_admin` account, which `backend/scripts/seedSuperAdmin.js` creates from `SUPER_ADMIN_*` in `backend/.env`.

## Tables and how they relate

```
users (1) ────── (N) booking (1) ────── (N) ticket (N) ── (1) journey_instance (N) ── (1) route ── (2) station
                                               (N) ── (1) seat (N) ── (1) carriage (N) ── (1) train
```

| Table | What one row is | Notes |
|---|---|---|
| `users` | an account | `role` is `passenger`, `admin` or `super_admin` |
| `train` | a physical train | `type` is `express` or `normal`; `status` `active` or `maintenance` |
| `carriage`, `seat` | the train's coaches and seats | every seeded train has one coach with 20 seats (`1A` to `5D`) |
| `station` | a station with coordinates | 11 stations, one per city |
| `route` | a direct link between two stations | 24 routes; `distance_km` sets the fare |
| `journey_instance` | one train running one route at one time | `status` is `scheduled`, `completed` or `cancelled`; `delay_minutes` is the delay a completed journey had |
| `booking` | a passenger's order for one journey | `total_amount` is computed by the server |
| `ticket` | one seat of a booking | a cancelled ticket keeps its row as history; its seat can be sold again |

Rules the code enforces:

- One **valid** ticket per seat and journey (unique key `uq_active_seat_journey`, migration 005).
- A ticket's seat always belongs to a carriage of the journey's train.
- The fare is the economy rate, EGP 0.50 per km with a minimum of EGP 10 (`backend/src/config/pricing.js`).

## What the seed creates

`backend/scripts/seedRouteNetwork.js`:

- **Roster.** 18 trains. Each train runs a fixed set of trips every day, and no train is on two trips at once; its next trip starts where the previous one ended. The seed summary prints the number of conflicts, which is 0.
- **Timetable** for the coming days, 33 trips a day.
- **Edge cases for the planner:**
  - an impossible connection (Asyut → Aswan at 11:45, before the 12:00 arrival) and a tight one (12:10, under the 15-minute minimum);
  - `T002`, a train in maintenance: its 16:00 Cairo → Alexandria trip stays in the timetable but is never offered;
  - trips the operator cancels on a weekday: Cairo → Alexandria 13:00 on Tuesdays, Cairo → Mansoura 11:00 on Fridays, Luxor → Cairo 12:15 on Sundays.
- **History.** 420 completed journeys from January to August 2026: 384 with delays that follow a pattern (rush hours 07–09 and 16–19, summer heat, Fridays and holidays, distance, train type) and 36 early-morning trips on the short Nile-valley links that ran on time.
- When a seeded trip has departed it is closed as `completed` the next time the seed runs.

`backend/scripts/seedDemoData.js`:

- the three accounts above;
- for each day of the timetable: Nour's two seats on the 08:00 Cairo → Luxor train, Omar's wallet booking on the 08:00 Cairo → Alexandria train, and on the 07:00 Cairo → Aswan train a seat Nour cancelled that Omar then booked;
- on Tuesdays: a booking on the 13:00 Cairo → Alexandria trip that the operator cancelled;
- on Wednesdays: the 07:30 Cairo → Giza shuttle sold out (all 20 seats in one booking);
- three past trips: two paid and travelled, one cancelled.

## Scenarios to demonstrate

| Where | What to look for |
|---|---|
| Route Planner, Cairo → Aswan | three different routes (see below) |
| Route Planner, Cairo → Luxor | direct 08:00 (fastest), change at Minya (cheapest), direct 12:00 (safest with the model) |
| Route Planner, Cairo → Mansoura | the direct 11:00 train, or the change at Tanta when it is cancelled (Friday) |
| Route Planner, Cairo → Giza on a Wednesday | no route: the 07:30 shuttle is sold out |
| Route Planner, Alexandria → Aswan | no direct train: a change in Cairo is needed |
| Live replan | cancel a leg or take a train out of service; Cairo → Asyut with `T006` out of service leaves no alternative |
| Delay heatmap | rush hours are red, early morning and late evening are green |
| Search → journey → seats | booked seats are red; the Cairo → Luxor 08:00 train shows seats `1A`, `1B` taken |
| My Trips (Nour) | upcoming trips with the expected delay, a cancelled booking, completed past trips |
| My Trips (Omar) | "This journey was cancelled by the operator" on the Tuesday trip |
| Assistant | "routes from Cairo to Aswan tomorrow", "will my train be delayed?", "status of booking 12" (any of your booking numbers) |
| Admin → Dashboard | counts by status from the database |
| Admin → Journeys | statuses `scheduled`, `cancelled`, `completed` |

### Cairo → Aswan in the Route Planner

The result depends on where the expected delays come from, because the two sources rank the direct train differently:

| Priority | Path | Duration | Price |
|---|---|---|---|
| Fastest | Cairo → Luxor → Aswan (`T001`, change to `T004`) | 9h 10m | EGP 457.50 |
| Cheapest | Cairo → Minya → Luxor → Aswan (`T004` throughout) | 9h 50m | EGP 442.50 |
| Safest, AI model running | Cairo → Asyut → Aswan (`T006`) | 9h 30m | EGP 450.00 |
| Safest, model offline | Cairo → Aswan direct (`T005`) | 12h 30m | EGP 450.00 |

With the model offline the API answers `delaySource: "historical_average"` and the page shows a "Historical" badge.

## What is real and what is simulated

| Real (from the database) | Simulated |
|---|---|
| timetable, seats and bookings | the timetable itself |
| fares (distance × rate) | payment: a booking is saved as `pending` and nothing is charged |
| expected delays: whatever the delay model or the history says | the delay history and the model trained on it |
| station coordinates | — |

The model's accuracy figures describe how well it learned the seeded patterns, not real trains.

## Identifying demo records

- Accounts: `email LIKE '%@demo.railegypt.test'`.
- Bookings and tickets: they belong to those accounts; their transaction ids start with `DEMO-`.
- Journeys: every journey whose route and departure time match the roster in `seedRouteNetwork.js`, and every completed journey before September 2026.

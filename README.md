# Rail Egypt: Railway Management System

React + Vite frontend, Node.js + Express backend, MySQL, and an optional Python (FastAPI) delay-prediction service.

The **Smart Route Planner** (`/route-planner`) recommends routes with train transfers using Dijkstra on a Time-Expanded Graph and expected delays. A **journey assistant** (the "Ask" button) answers questions about routes, train times, delays and the signed-in passenger's bookings.

> **All data is simulated**, including every delay. The model's metrics show that it learned the seeded patterns, not how accurate it would be on real trains. See the [data guide](docs/data-guide.md).

## Requirements

- Node.js 22
- MySQL 8 (MariaDB 11 works too)
- Python 3 (only for the AI service)

## First-time setup

On Windows, clone with `git clone -c core.longpaths=true <url>` (some paths under `frontend/skills` are very long).

1. Install the Node dependencies:

   ```
   npm run install:all
   ```

2. Copy `backend/.env.example` to `backend/.env` and set the database password and `JWT_ACCESS_SECRET`.
   Set `PORT=4000`. The frontend expects the backend there (see `frontend/.env.example`).

3. Create the database (empty server):

   ```
   mysql -u root -p -e "source backend/src/queries/schema.sql"
   mysql -u root -p -e "source backend/migrations/001_phase2_fixes.sql"
   mysql -u root -p -e "source backend/migrations/002_add_seats.sql"
   mysql -u root -p -e "source backend/migrations/003_add_future_journeys.sql"
   mysql -u root -p -e "source backend/migrations/004_add_delay_and_coords.sql"
   mysql -u root -p -e "source backend/migrations/005_keep_cancelled_tickets.sql"
   ```

   For a database created earlier, apply only the migrations it is missing. Each one is safe to run twice.

4. Create the demo data: stations, trains, routes, journeys for the next 7 days, and demo accounts with bookings:

   ```
   npm run seed:demo
   ```

   Both seed scripts are idempotent. To choose the password of the demo accounts, set `DEMO_PASSWORD` in `backend/.env` first; otherwise a random one is printed once. Journeys exist for seven days, so **run this again before a demo on a later week**. The accounts and what they show are listed in the [data guide](docs/data-guide.md).

5. To create a super administrator, set the `SUPER_ADMIN_*` values and run `node scripts/seedSuperAdmin.js` in `backend`.
   Passengers register on the website. Accounts work immediately; the verification email needs `BREVO_API_KEY` and `SMTP_SENDER` in `backend/.env` and is skipped without them.

6. Optional AI service (without it the planner uses historical average delays and shows a "Historical" badge):

   ```
   cd ai-service
   python -m venv .venv
   .venv/bin/pip install -r requirements.txt        # Windows: .\.venv\Scripts\pip install -r requirements.txt
   ```

   `requirements.txt` pins scikit-learn to the version the committed model was trained with; scikit-learn does not load a model from another minor version. Retrain (`python train.py`) and update the pin together.

## Run everything

```
npm run dev
```

This starts the backend (port 4000), the AI service (port 8000, when `ai-service/.venv` exists) and the frontend (<http://localhost:5173>). Press Ctrl+C to stop.
Without the AI service the planner uses historical average delays.

## Journey assistant

The "Ask" button opens a rule-based assistant (no language model is connected). It answers from the live timetable, the route planner and the signed-in passenger's own bookings: route alternatives and why they are ranked, direct trains with status and expected delay, the most delayed routes at an hour, bookings, and the expected delay or a cancellation for upcoming trips. Administrators can also ask for a system overview. Route answers link to the Route Planner with the search filled in.

It cannot book, cancel or change anything. It is available to signed-in users at `POST /api/chat` (30 messages a minute per user) and only reads data through the allowlisted functions in `backend/src/queries/chatbot.repository.js`.

## Tests and build

```
npm test        # backend tests; needs the database settings in backend/.env
npm run build   # frontend production build
```

## Documentation

- [Software Requirements Specification](docs/SRS_Rail_Egypt.md)
- [Route planner API contracts](docs/contracts.md)
- [Data guide: tables, demo data, scenarios](docs/data-guide.md)
- [AI delay service](ai-service/README.md)
- [Change notes, December 2026](docs/changes/)

## Known limitations

- All timetable, delay and account data is simulated.
- The assistant follows rules and understands short, clear questions only; it is not a language model.
- Multi-leg routes cannot be booked yet; each leg is booked on its own journey page.
- Payment is simulated: a booking is saved with payment `pending` and nothing is charged.
- Times are stored without a time zone and read in the server's time zone; the browser must use the same one.
- A signed-in session lasts 30 minutes (`JWT_EXPIRES_IN`).
- Limits per IP address: 10 sign-in and account changes per hour, 600 requests per 15 minutes for the rest of the API, 600 per 15 minutes for the planner, 30 assistant messages per minute.

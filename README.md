# Rail Egypt — Online Railway Ticket Booking System

Web platform to search journeys, pick seats, and book train tickets across Egypt.
Stack: React 18 + Vite (frontend) · Node/Express 5 + MySQL 8 (backend) · optional Python FastAPI AI delay service.

Beyond booking, the **Smart Route Planner** (`/smart-route`) recommends direct and connecting trips with a McRAPTOR Pareto search (chosen by benchmark: [docs/ALGORITHM_ANALYSIS.md](docs/ALGORITHM_ANALYSIS.md)), using expected delays, and can replay its search or re-plan around a missed leg. The **journey assistant** (the "Ask" button) answers questions about routes, departures, delays and the signed-in user's bookings.

> **All data is simulated**, including every delay. The model's metrics show that it learned the seeded patterns, not how accurate it would be on real trains.

## Run with Docker (recommended)

```bash
docker compose up --build          # frontend http://localhost:5173 · backend http://localhost:5000/api · MySQL localhost:3307
docker compose --profile ai up -d  # + AI delay-prediction service (optional, backend falls back gracefully)
docker compose down                # stop
docker compose down -v             # stop + wipe database (reseeds on next start)
```

Demo accounts (seeded): `admin@rail.eg` / `Admin123!` (Super Admin) · `manager@rail.eg` / `Admin123!` (Admin) · `passenger@rail.eg` / `Passenger123!` (Passenger). The login page also has one-click demo buttons.

## Run without Docker

1. MySQL 8: import `backend/src/queries/schema.sql`, then `docker/seed.sql`, then `backend/migrations/004_add_delay_and_coords.sql`, `005_ticket_active_seat_unique.sql` and `006_separate_reset_code.sql`.
2. Backend: `cd backend && cp ../.env.example .env` (fill in values) `&& npm install && npm run dev` (port from `PORT`, default 4000 in code / 5000 in compose).
3. Frontend: `cd frontend && npm install && npm run dev` → http://localhost:5173 (set `VITE_API_URL` if backend port differs).

Or, after step 1, from the project root: `npm run install:all` once, then `npm run dev` starts the backend, the frontend and (when `ai-service/.venv` exists) the AI service together; Ctrl+C stops all three. The AI service needs `scikit-learn==1.10.0`, the version the committed model was trained with (`ai-service/requirements.txt`).

## Journey assistant

A rule-based assistant (no language model is connected) at `POST /api/chat`, for signed-in users, 30 messages a minute per user. It answers from the live timetable, the route planner and the user's own bookings: route alternatives and why they are ranked, next departures with status and expected delay, bookings and their delays or cancellations; administrators can also ask for a system overview. It cannot book, cancel or change anything, and it reads data only through `backend/src/queries/chatbot.repository.js`.

## Project documents (course deliverables)

| Deliverable | File |
|---|---|
| Software Requirements Specification v1.7 (final) | [`docs/SRS_Rail_Egypt.md`](docs/SRS_Rail_Egypt.md) |
| Architecture & design decisions (ADRs) | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |
| Security (threat model, OWASP mapping, audit) | [`docs/SECURITY.md`](docs/SECURITY.md) |
| Testing (plan, cases, traceability, defects, report, UAT) | [`docs/testing/`](docs/testing/README.md) |
| Smart Route Planner API contracts | [`docs/contracts.md`](docs/contracts.md) |
| Team progress tracker | [`TRACKER.md`](TRACKER.md) |

## Tests

```bash
docker compose exec backend npm test                          # unit (90): validators, auth codes, pricing, booking rules, route planner, assistant
docker compose exec -e API_BASE_URL=http://localhost:5000/api backend npm run test:integration   # API + MySQL (9)
docker restart rail-backend                                   # resets the auth rate limit (do this before each of the next three)
docker compose exec -e API_BASE_URL=http://localhost:5000/api -e FRONTEND_URL=http://frontend \
  -e JWT_ACCESS_SECRET="$JWT_SECRET" backend npm run test:security   # security attacks (23), OWASP Top 10
cd e2e && npm install && npx playwright install chromium && npm test   # browser E2E (9), screenshots in docs/testing/evidence/e2e
cd ../backend && npm install && npm run load                  # performance NFR-P01, P02, P04
npm run test:coverage && npm run test:coverage:system         # HTML coverage in docs/testing/coverage
```

Results, coverage and the exit-criteria check are in [`docs/testing/TEST_SUMMARY_REPORT.md`](docs/testing/TEST_SUMMARY_REPORT.md); the security scan, audit and findings are in [`docs/testing/SECURITY_TEST_REPORT.md`](docs/testing/SECURITY_TEST_REPORT.md).

`JWT_SECRET` (in `.env`, at least 32 characters) keeps sessions valid across backend restarts. Without it the backend picks a random secret at start-up.

## Structure

```
frontend/src   pages (passenger/admin/auth), router, store (zustand), api modules, components, layouts
backend/src    routes → controllers → queries (repositories), config (db, pricing, brevo), services (route planner, AI delay, chatbot)
backend/migrations, backend/tests, backend/scripts (seed helpers), backend/benchmarks (routing benchmark, load test)
e2e/           Playwright end-to-end tests
ai-service/    FastAPI delay-prediction model (train.py / app.py)
docker/seed.sql, docker-compose.yml
```

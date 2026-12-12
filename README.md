# Rail Egypt — Online Railway Ticket Booking System

Web platform to search journeys, pick seats, and book train tickets across Egypt.
Stack: React 18 + Vite (frontend) · Node/Express 5 + MySQL 8 (backend) · optional Python FastAPI AI delay service.

## Run with Docker (recommended)

```bash
docker compose up --build          # frontend http://localhost:5173 · backend http://localhost:5000/api · MySQL localhost:3307
docker compose --profile ai up -d  # + AI delay-prediction service (optional, backend falls back gracefully)
docker compose down                # stop
docker compose down -v             # stop + wipe database (reseeds on next start)
```

Demo accounts (seeded): `admin@rail.eg` / `Admin123!` (Super Admin) · `manager@rail.eg` / `Admin123!` (Admin) · `passenger@rail.eg` / `Passenger123!` (Passenger). The login page also has one-click demo buttons.

## Run without Docker

1. MySQL 8: import `backend/src/queries/schema.sql`, then `docker/seed.sql`, then `backend/migrations/004_add_delay_and_coords.sql`.
2. Backend: `cd backend && cp ../.env.example .env` (fill in values) `&& npm install && npm run dev` (port from `PORT`, default 4000 in code / 5000 in compose).
3. Frontend: `cd frontend && npm install && npm run dev` → http://localhost:5173 (set `VITE_API_URL` if backend port differs).

## Project docs

- [`TRACKER.md`](TRACKER.md) — team checklist: progress vs Requirements PDF v1.3 (FR-01…20), P0–P3 tasks.
- [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md) — test plan for manual + unit + integration + E2E testing.
- `Rail_Egypt_Requirements_Specification.pdf` — v1.3 SRS (source of truth for requirements).
- `docs/contracts.md` — Smart Route Planner API contracts. `docs/SRS_Rail_Egypt.md` — team SRS draft.

## Tests

```bash
docker compose exec backend npm test                          # unit: route planner (15 tests)
API_BASE_URL=http://localhost:5000/api docker compose exec -e API_BASE_URL backend npm run test:integration
```

## Structure

```
frontend/src   pages (passenger/admin/auth), router, store (zustand), api modules, components, layouts
backend/src    routes → controllers → queries (repositories), config (db, pricing, brevo), services (route planner, AI delay)
backend/migrations, backend/tests, backend/scripts (seed helpers)
ai-service/    FastAPI delay-prediction model (train.py / app.py)
docker/seed.sql, docker-compose.yml
```

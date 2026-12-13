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

1. MySQL 8: import `backend/src/queries/schema.sql`, then `docker/seed.sql`, then `backend/migrations/004_add_delay_and_coords.sql` and `005_ticket_active_seat_unique.sql`.
2. Backend: `cd backend && cp ../.env.example .env` (fill in values) `&& npm install && npm run dev` (port from `PORT`, default 4000 in code / 5000 in compose).
3. Frontend: `cd frontend && npm install && npm run dev` → http://localhost:5173 (set `VITE_API_URL` if backend port differs).

## Project documents (course deliverables)

| Deliverable | File |
|---|---|
| Software Requirements Specification v1.4 (final) | [`docs/SRS_Rail_Egypt.md`](docs/SRS_Rail_Egypt.md) · PDF: [`docs/SRS_Rail_Egypt.pdf`](docs/SRS_Rail_Egypt.pdf) |
| Architecture & design decisions (ADRs) | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |
| Security (threat model, OWASP mapping, audit) | [`docs/SECURITY.md`](docs/SECURITY.md) |
| Diagrams (UML, ER, deployment — Mermaid sources + SVG/PNG) | [`docs/diagrams/`](docs/diagrams/README.md) |
| Test plan | [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md) |
| Smart Route Planner API contracts | [`docs/contracts.md`](docs/contracts.md) |
| Team progress tracker | [`TRACKER.md`](TRACKER.md) |

The PDF of the SRS is generated from the Markdown: `cd docs/tools && npm install && CHROME_PATH=/path/to/chrome npm run srs-pdf`.

## Tests

```bash
docker compose exec backend npm test                          # unit: route planner (16 tests)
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

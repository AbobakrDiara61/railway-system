# Rail Egypt — Software Architecture Document

| | |
|---|---|
| System | Rail Egypt — online railway ticket booking |
| Requirements baseline | SRS v1.7 (`docs/SRS_Rail_Egypt.md`) |
| Companion documents | `docs/SECURITY.md` (threat model, OWASP mapping), `docs/testing/` (test plan, cases, report), `docs/contracts.md` (API reference) |
| Scope | Describes the code as it is in this repository: `frontend/`, `backend/`, `ai-service/`, `docker/`, `docker-compose.yml` |

This document explains **how the system is built and why**. Every structural claim refers to a file in the repository; where the code
falls short of an ideal, §9 says so.

---

## 1. System context

Rail Egypt lets passengers search train journeys between Egyptian cities, pick seats on a seat map, pay (simulated, C-07), and
manage their bookings and e-tickets. Administrators maintain the network (stations, routes, trains, carriages, journeys) and oversee
users and bookings. An optional Smart Route Planner suggests multi-leg itineraries, ranked by an ML delay prediction.

```mermaid
flowchart LR
    P([Passenger]) -->|HTTPS/HTTP, browser| RE
    A([Admin / Super Admin]) -->|browser| RE
    G([Guest]) -->|home page, station list| RE
    subgraph RE[Rail Egypt system]
        SPA[React SPA] --> API[Express REST API] --> DB[(MySQL 8)]
        API -.optional.-> AI[Python delay-prediction service]
    end
    API -->|HTTPS, transactional email| BREVO[[Brevo email API]]
```

| Actor | Interaction |
|---|---|
| Guest | Home page and public station list only (FR-20: search and seat maps need a login). |
| Passenger | Register/verify, search, book, cancel, view tickets, Smart Route. |
| Admin | Passenger capabilities plus network/fleet management and oversight (C-06). |
| Super Admin | Admin plus destructive operations: delete trains, update/delete journeys, delete admin accounts. |
| Brevo | External HTTP API that delivers OTP, welcome, reset and account-deleted emails (C-10). |

### 1.1 Quality attributes that drive the design

The architecture is mostly shaped by the non-functional requirements of SRS §9 and the constraints of §5:

| Driver | Requirement | Architectural response |
|---|---|---|
| Correctness under concurrency | NFR-R01..R03, C-05, NFR-P04 | Relational DB with ACID transactions, row locks and a unique key on live tickets (ADR-04, ADR-08). |
| Security | NFR-S01..S07, C-02..C-04, C-06 | HttpOnly cookie JWT, route-level RBAC middleware, parameterised SQL, server-side pricing, central error handler (ADR-06, ADR-07, ADR-09). |
| Maintainability | NFR-M01..M04 | Layered backend (routes → controllers → repositories), versioned idempotent migrations, env-var configuration, one response envelope. |
| Usability / performance | NFR-U01..U04, NFR-P01..P03 | SPA with client-side routing; a single SQL query per screen where possible (joined "details" selects). |
| Portability / reproducibility | NFR-PO01..PO02 | Standard browsers, Node 20 / MySQL 8 containers via Docker Compose (ADR-12). |
| Team constraints | Student team, one semester | One language end-to-end, small dependency set, no framework magic (ADR-01, ADR-05). |

---

## 2. Architectural style

**Three-tier client–server**: a single-page application (presentation tier) calls a **stateless REST/JSON API** (application tier)
that owns all business rules and is the only client of a **relational database** (data tier). One optional **microservice**
(Python, delay prediction) sits beside the API and is called over HTTP.

Statelessness: the API holds no session state in memory. Identity travels in a signed JWT cookie; the user row is re-read from the
database on every authenticated request (`backend/src/middlewares/authMiddleware.js`). Any number of API instances could therefore run
behind the proxy (the only per-process state is the rate-limiter counters and the delay-prediction cache — see §9).

### 2.1 Backend layers (NFR-M01)

```
backend/src/
├── index.js            composition root: security middleware, routers, error handler
├── routes/             URL + HTTP verb → middleware chain → controller        (what & who)
├── middlewares/        protect (JWT), authorizeRoles/adminOnly/superAdminOnly,
│                       rate limiters, id checks, notFoundHandler, errorHandler (cross-cutting)
├── controllers/        validate input, apply business rules, shape response   (use cases)
├── services/           route planner (McRAPTOR), AI delay client/fallback, booking rules,
│                       journey completion job                                 (domain logic)
├── queries/            *.repository.js — all SQL; schema.sql                  (data access)
├── config/             db pool + transaction helper, constants, pricing, Brevo, planner weights, JWT secret
└── utils/              validate, httpError, http envelope, auth (cookie/JWT), codes (OTP/reset), emails, templates
```

| Layer | Responsibility | Must not |
|---|---|---|
| Routes | Map path/verb to a chain: `protect` → role guard → (rate limiter) → handler. Authorisation is declared here (NFR-S04). | Contain logic or SQL. |
| Middlewares | Authentication, authorisation, throttling, error → HTTP translation. | Know about specific entities. |
| Controllers | Validate and normalise input (`utils/validate.js`), enforce rules (ownership, schedule, booking window), compute prices, call repositories, send `{ success, message, data }`. | Write SQL; catch errors just to re-format them. |
| Services | Algorithms that are larger than one use case: McRAPTOR route planner (`routePlanner.service.js`, `services/routing/`), AI client with fallback (`aiDelay.service.js`). | Touch `req`/`res`. |
| Repositories | One function per query; parameterised SQL; transactions for multi-statement writes. | Make HTTP decisions (exception: they may throw `HttpError` 400/409 from inside a transaction, e.g. seat conflict). |

**Dependency rule**: dependencies point inwards/downwards only — `routes → middlewares, controllers → services → repositories →
config/db`. `utils` and `config` are leaves usable by all layers. No repository imports a controller; no controller imports Express.

### 2.2 Frontend structure

```
frontend/src/
├── main.jsx, App.jsx    bootstrap; App re-validates a remembered session once
├── router/              createBrowserRouter table + ProtectedRoute / AdminRoute guards
├── layouts/             MainLayout (passenger), AdminLayout (sidebar), AuthLayout
├── pages/               auth/ (login, register, forgot/reset), passenger/ (8 pages), admin/ (8 pages), error pages
├── components/          ui/ (Button, Input, Modal, Badge, GlassCard, Skeleton, PasswordRules…), layout/ (Navbar, Sidebar…)
├── api/                 axios.js (instance + interceptor) and one module per resource (auth, bookings, journeys…)
├── store/               zustand: authStore (persisted public profile), uiStore (sidebar/nav state)
├── hooks/               useSignOut
└── utils/               formatting, password rules (mirrors server), booking-window rules (mirrors server)
```

Pages never call `axios` directly; they call functions such as `createBooking(data)` from `api/*.api.js`, which return the unwrapped
`data` of the envelope (`unwrap` in `api/axios.js`). Router guards are a UX convenience only — every rule is enforced again by the
API (see `docs/SECURITY.md` §6).

---

## 3. Architecture Decision Records

Each ADR: **Context → Decision → Alternatives considered → Consequences**.

### ADR-01 — JavaScript end-to-end (React + Node.js/Express)
- **Context**: Student team, one semester, members with mixed experience; the API speaks JSON.
- **Decision**: JavaScript (ES modules) on both tiers: React 18 + Vite in the browser, Node.js 20 + Express 5 on the server.
- **Alternatives**: Java/Spring Boot or C#/ASP.NET (strong typing, heavier setup, two languages for the team); Python/Django (two languages; server-rendered default).
- **Consequences**: + one language, one package manager, shared mental model; JSON is native on both sides; huge npm ecosystem (bcryptjs, jsonwebtoken, helmet, mysql2). − No static types: input validation must be explicit (`utils/validate.js`) and the contract is documented by hand (`docs/contracts.md`). − Some rules are duplicated client-side for UX (`frontend/src/utils/password.js`, `utils/booking.js`), and must be kept in sync with the server.

### ADR-02 — React single-page application
- **Context**: Interactive screens (seat map with live selection, admin tables, charts), role-specific layouts.
- **Decision**: Client-rendered SPA (React 18, React Router 6 `createBrowserRouter`), served as static files by nginx.
- **Alternatives**: Server-rendered pages (EJS/Next.js); multi-page app.
- **Consequences**: + Clear separation: the API is the only server logic, also usable by other clients; rich interactivity without page reloads; static hosting. − SEO irrelevant here; first load downloads the bundle; nginx needs a history fallback (`try_files … /index.html` in `frontend/nginx.conf`).

### ADR-03 — Express 5
- **Context**: Controllers are `async`; in Express 4 a rejected promise is not routed to the error handler without wrappers.
- **Decision**: Express `^5.2.1`. Controllers and middlewares simply `throw` (`HttpError` or any error); Express 5 forwards rejected promises to `errorHandler`.
- **Alternatives**: Express 4 + `express-async-handler`/try-catch in every handler; Fastify/NestJS (less familiar to the team).
- **Consequences**: + No try/catch boilerplate (see `booking.controller.js`), one place to format errors (NFR-S07). − Express 5 is newer; some middleware docs still target v4. The route-planner controller predates this convention and still uses local try/catch.

### ADR-04 — MySQL 8 / InnoDB, relational model
- **Context**: Core invariant: *one live ticket per seat per journey* under concurrent bookings (NFR-R02, C-05); booking + tickets must be atomic (NFR-R01/R03); Arabic text (C-08).
- **Decision**: MySQL 8, InnoDB, `utf8mb4_unicode_ci`, normalised schema with foreign keys (`backend/src/queries/schema.sql`).
- **Alternatives**: MongoDB (multi-document transactions exist but no FK integrity, uniqueness across documents is harder to express); PostgreSQL (equally suitable; MySQL chosen as the course/team standard).
- **Consequences**: + ACID transactions, `SELECT … FOR UPDATE` row locks, `UNIQUE` keys, FK `RESTRICT/CASCADE` rules, CHECK (`arrival > departure`), generated columns (`full_name`, `address`, `active_flag`). − Schema changes need migrations (NFR-M02 → `backend/migrations/00x_*.sql`, written to be idempotent). − Enum-like columns are `VARCHAR`; allowed values are enforced by the API (`config/constants.js`).

### ADR-05 — Raw parameterised SQL behind a repository layer (no ORM)
- **Context**: NFR-S03 requires parameterised queries; reports need joins/aggregates; the team must be able to read every query.
- **Decision**: `mysql2/promise` with `?` placeholders, one function per query in `queries/*.repository.js`, helpers `query/queryOne/execute/transaction` in `config/db.js`.
- **Alternatives**: Sequelize/Prisma/TypeORM (migrations + models for free, but hidden SQL, extra learning curve, N+1 risk); query builder (Knex).
- **Consequences**: + SQL is explicit and reviewable; complex joins (`BOOKING_SUMMARY_SELECT`, `JOURNEY_DETAILS_SELECT`) are one round-trip; easy to reason about locks. − Mapping rows to objects is manual; dynamic SQL (only column names from a fixed allow-list, e.g. `PROFILE_FIELDS`, or fixed condition strings in `searchJourneys`) must be reviewed carefully. Note: `pool.query` performs client-side escaping of placeholders rather than server-side prepared statements; it is still parameterised (values never concatenated).

### ADR-06 — JWT in an HttpOnly, SameSite=Strict cookie
- **Context**: Stateless API (§2), NFR-S02 / C-03.
- **Decision**: On login/registration the API signs an HS256 JWT (`user_id`, `email`, `role`; default lifetime 30 min, `JWT_EXPIRES_IN`) and sets it as cookie `accessToken` with `httpOnly`, `sameSite: 'strict'`, `secure` in production (`backend/src/utils/auth.js`). The SPA sends it with `withCredentials: true`. `protect` verifies it (algorithm pinned to HS256) and reloads the user from the DB.
- **Alternatives**: Token in `localStorage` + `Authorization` header (readable by any XSS); server-side sessions (state in the API or a session store).
- **Consequences**: + JavaScript cannot read the token; SameSite=Strict blocks cross-site request forgery for cookie auth; role/deletion changes take effect on the next request because the user is re-read. − No server-side revocation list: logout clears the cookie but a copied token stays valid until expiry; no refresh token (user re-logs after expiry). Detailed in `docs/SECURITY.md`.

### ADR-07 — Prices computed only on the server
- **Context**: C-04 / NFR-S05: the client must not be able to choose its price.
- **Decision**: `createBookingHandler` ignores any money field from the request; price = `pricePerSeat(route.distance_km, 'economy')` (`config/pricing.js`: 0.50 EGP/km, floor 10 EGP; economy for all classes per C-09). The route planner uses the same function.
- **Alternatives**: Client sends price and server validates it (two sources of truth); price table in DB (more flexible, not required).
- **Consequences**: + Tampering is impossible by construction; one pricing function for booking and route planner. − The SPA shows an *estimate* (`estimateSeatPrice`) that must mirror the formula; the confirmed price comes back in the response.

### ADR-08 — Double-booking prevention: row lock + unique key on live tickets
- **Context**: Two passengers may click the same seat at the same moment (NFR-R02, NFR-P04). Cancelled tickets must remain in history (FR-10) yet free the seat.
- **Decision**: Two layers, both in `createBookingWithTickets` (`backend/src/queries/booking.repository.js`):
  1. Inside one transaction, `SELECT … FROM seat … WHERE seat_id IN (?) AND c.train_id = ? FOR UPDATE` locks the requested seat rows (and proves they belong to the journey's train); then live tickets for those seats on that journey are checked → `409` if any.
  2. Database guarantee: `ticket.active_flag` is a generated column (`1` for live, `NULL` for cancelled) and `UNIQUE (seat_id, journey_id, active_flag)` (`schema.sql`, migration `005`). MySQL ignores `NULL`s in unique keys, so at most one live ticket exists per seat+journey while any number of cancelled ones survive. A violation raises `ER_DUP_ENTRY`, mapped to `409` by `errorHandler`.
- **Alternatives**: Application-level check only (race window); plain `UNIQUE(seat_id, journey_id)` (forces deleting/moving cancelled tickets — the previous design, which lost history); optimistic version columns; `SERIALIZABLE` isolation (more deadlocks).
- **Consequences**: + Correct under concurrency even if the application check were bypassed; history preserved. − Locks are on seat rows (shared across journeys of the same train), so concurrent bookings of the same seat on *different* journeys serialise briefly — acceptable at this scale.

### ADR-09 — Uniform response envelope and a central error handler
- **Context**: NFR-M04 (one JSON shape), NFR-S07 (no internal details), NFR-U03 (helpful messages).
- **Decision**: Success via `ok()/created()` (`utils/http.js`) → `{ success: true, message, data }`. Errors are thrown as `HttpError` (`utils/httpError.js`: `badRequest`, `unauthorized`, `forbidden`, `notFound`, `conflict`); `middlewares/errorHandler.js` sends `{ success: false, message }`, maps known MySQL codes (duplicate, FK, check, truncation) to 4xx, logs everything else and returns a generic `500`.
- **Alternatives**: Per-controller try/catch and ad-hoc shapes (the original state of the code).
- **Consequences**: + Frontend has one unwrap function and one error-message function (`api/axios.js`). − The route-planner endpoints keep their result fields at top level next to `success`/`message` (documented exception, older contract consumed by `RoutePlannerPage`).

### ADR-10 — Delay prediction as a separate Python service with graceful fallback
- **Context**: The Smart Route Planner ranks itineraries by expected delay. The ML ecosystem (scikit-learn, pandas) is Python; the core booking system must not depend on it.
- **Decision**: `ai-service/` (FastAPI + RandomForestRegressor, model file `models/delay_model.joblib`, metrics in `models/metrics.json`) exposes `/predict-delay/batch`, `/health`, `/model-info`. The backend calls it with a 1.5 s timeout (`AI_TIMEOUT_MS`) and caches results (`DELAY_CACHE_TTL_MS`, 60 s). On any failure it falls back to historical average delays computed in SQL from completed journeys (`aiDelay.service.js`) and reports `delay_source: historical_average`. The container runs only with `docker compose --profile ai`.
- **Alternatives**: Re-implement the model in JS (weaker libraries); call the model inside the API process; make the service mandatory.
- **Consequences**: + Right tool for each job; the application works fully without the service; failure is visible, not silent. − A second runtime and image; the HTTP contract is maintained by hand (documented at the top of `ai-service/app.py`).

### ADR-11 — Transactional email through the Brevo HTTP API
- **Context**: OTP verification (FR-04), password reset, welcome and deletion emails; developer machines and some networks block outbound SMTP ports.
- **Decision**: `config/brevo.js` posts JSON to `https://api.brevo.com/v3/smtp/email` with `fetch` (no extra dependency). Emails are fire-and-forget (`utils/emails.js`): a failed send is logged and never fails the request. Without `BREVO_API_KEY` email is disabled.
- **Alternatives**: SMTP via nodemailer (port 587 often blocked; credentials in SMTP config); no email.
- **Consequences**: + Works over HTTPS/443, one env var to enable. − Dependency on a third-party service (C-10); with email disabled, OTP/reset codes exist only in the database (acceptable for the demo; seeded accounts are pre-verified).

### ADR-12 — Docker Compose for a reproducible environment
- **Context**: Every team member and the examiner must run the same stack, with seed data, in one command.
- **Decision**: `docker-compose.yml` with `mysql:8` (schema + seed + migrations 004/005 auto-applied on first start), `backend` (Node 20 alpine, `npm ci --omit=dev`), `frontend` (multi-stage: Vite build → nginx), optional `ai` (Python 3.12 slim). Healthcheck gates the backend on MySQL readiness.
- **Alternatives**: Manual install instructions only (still documented in `TRACKER.md`); Kubernetes (overkill).
- **Consequences**: + `docker compose up --build` gives a seeded, working system; same-origin `/api` through nginx avoids CORS in the container setup. − Init scripts run only on an empty volume (`docker compose down -v` to re-seed); dev defaults for secrets must be overridden for any real deployment (see `docs/SECURITY.md`).

### ADR-13 — zustand for client state (not Redux)
- **Context**: Global client state is small: the signed-in user and a few UI flags; server data is fetched per page.
- **Decision**: Two zustand stores: `authStore` (persisted with `zustand/middleware` `persist`, only `user` + `isAuthenticated`, never the token) and `uiStore`.
- **Alternatives**: Redux Toolkit (actions/reducers/provider boilerplate); React Context (re-renders all consumers); React Query for server state (not adopted; pages fetch in effects).
- **Consequences**: + ~40 lines for auth state, usable outside React (`useAuthStore.getState()` in the axios interceptor). − No server-state cache: pages refetch on mount.

### ADR-14 — Tailwind CSS
- **Context**: Consistent look across ~20 pages with little CSS expertise and no designer.
- **Decision**: Tailwind 3 utility classes with a project palette (`tailwind.config.js`: `navy`, `gold`…), small UI components in `components/ui/`, `clsx` + `tailwind-merge` (`utils/cn.js`).
- **Alternatives**: Component library (MUI/Bootstrap: generic look, heavier); hand-written CSS/SCSS.
- **Consequences**: + No naming/cascade conflicts, purged CSS in production. − Long class lists in JSX; mitigated by extracting `components/ui/*`.

---

## 4. Component view

```mermaid
flowchart TB
    subgraph Browser["Browser — React SPA (frontend/src)"]
        Router["router/ + guards<br/>ProtectedRoute, AdminRoute"]
        Pages["pages/<br/>auth · passenger · admin"]
        UI["components/ + layouts/"]
        Store["store/<br/>authStore, uiStore (zustand)"]
        ApiMods["api/*.api.js<br/>(facade per resource)"]
        Axios["api/axios.js<br/>instance + 401/429 interceptor"]
        Router --> Pages --> UI
        Pages --> Store
        Pages --> ApiMods --> Axios
        Axios --> Store
    end

    subgraph API["Express API (backend/src)"]
        MW["index.js: helmet · cors · globalLimiter · json · cookieParser"]
        Routes["routes/*.route.js"]
        Guards["middlewares/<br/>protect · authorizeRoles · rate limiters"]
        Ctrl["controllers/*.controller.js"]
        Svc["services/<br/>routePlanner (McRAPTOR) · aiDelay (client + fallback)"]
        Repo["queries/*.repository.js"]
        Db["config/db.js<br/>pool · query · transaction"]
        Err["middlewares/errorHandler.js"]
        Util["utils/<br/>validate · httpError · http · auth · emails"]
        MW --> Routes --> Guards --> Ctrl
        Ctrl --> Repo --> Db
        Ctrl --> Svc --> Repo
        Ctrl -. throws .-> Err
        Ctrl --> Util
    end

    Axios -- "JSON over HTTP, cookie accessToken" --> MW
    Db --> MySQL[(MySQL 8)]
    Svc -- "POST /predict-delay/batch (1.5 s timeout)" --> AISvc["ai-service (FastAPI)"]
    Util -- "HTTPS" --> Brevo[[Brevo API]]
```

### 4.1 Backend modules (resource → files → main rules)

| Resource | Route prefix | Notable rules (controller / repository) |
|---|---|---|
| Auth & profile | `/api/auth` | Register (passenger role forced, OTP 3 min), login (generic error), logout, OTP verify/resend, forgot/reset password (10 min code), change password, profile, delete account — `auth.controller.js`, `users.repository.js` |
| Bookings | `/api/bookings` | Server pricing, max 10 seats, booking window, transactional create/cancel, owner-or-admin access — `booking.controller.js`, `booking.repository.js` |
| Tickets | `/api/tickets` | Read (owner or admin), admin corrections — `ticket.controller.js` |
| Journeys | `/api/journeys` | Search (future + scheduled), seat map, schedule validation; create = admin, update/delete = super admin |
| Trains, carriages, seats | `/api/trains`, `/api/carriages`, `/api/seats` | Carriage creation generates its seats in the same transaction (`createCarriageWithSeats`) |
| Stations, routes | `/api/stations`, `/api/routes` | Station list is public; deletes blocked with 409 while referenced (`whenInUse`) |
| Users | `/api/users` | Admin list/report/delete; only a super admin deletes admins; nobody deletes self here |
| Smart Route / AI | `/api/routes/recommend`, `/api/routes/delay-heatmap`, `/api/ai/*` | One McRAPTOR Pareto search (`services/routing/`), re-ranked with the `fastest`/`cheapest`/`safest` weight presets (`config/routePlanner.config.js`) and custom sliders; 15–240 min transfers, ≤2 transfers. Chosen by benchmark: [ALGORITHM_ANALYSIS.md](ALGORITHM_ANALYSIS.md) |

---

## 5. Deployment view

```mermaid
flowchart LR
    User((Browser)) -->|":5173"| Nginx
    subgraph Host["Docker host — docker compose"]
        subgraph FE["rail-frontend (nginx:alpine)"]
            Nginx["nginx :80<br/>static SPA + /api/ reverse proxy"]
        end
        subgraph BE["rail-backend (node:20-alpine)"]
            Node["Express :5000"]
        end
        subgraph DBc["rail-mysql (mysql:8)"]
            My[("MySQL :3306<br/>volume mysql_data")]
        end
        subgraph AIc["rail-ai (python:3.12-slim) — profile ai"]
            Py["uvicorn FastAPI :8000"]
        end
        Nginx -->|"proxy_pass http://backend:5000"| Node
        Node -->|"mysql:3306"| My
        Node -.->|"http://ai:8000"| Py
    end
    Node -->|HTTPS| Brevo[[api.brevo.com]]
```

| Container | Image / build | Host port → container | Configuration (env) |
|---|---|---|---|
| `rail-mysql` | `mysql:8` | 3307 → 3306 | `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` (`DB_PASSWORD`), `MYSQL_ROOT_PASSWORD`, `TZ=Africa/Cairo`. Init scripts: `schema.sql`, `docker/seed.sql`, migrations 004 and 005. Volume `mysql_data`. |
| `rail-backend` | `backend/Dockerfile` | 5000 → 5000 | `MYSQL_HOST/USER/PASS/DATABASE`, `JWT_ACCESS_SECRET` (from `JWT_SECRET`; random at start-up if unset or weak), `PORT=5000`, `TZ`, `BREVO_API_KEY`, `SMTP_SENDER`, `AI_SERVICE_URL`. Optional: `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `FRONTEND_URL`, `PRICE_*`, `AI_TIMEOUT_MS`, `NODE_ENV`. |
| `rail-frontend` | `frontend/Dockerfile` (Vite build → nginx) | 5173 → 80 | Build arg `VITE_API_URL=/api` (same-origin calls through nginx). |
| `rail-ai` | `ai-service/Dockerfile` | 8000 → 8000 | Optional `CORS_ORIGINS`; started only with `--profile ai`. |

Request path in the container setup: browser → nginx (`/api/` proxied with `X-Forwarded-For`) → Express (`trust proxy` = 1 hop, so rate
limits are per client IP) → MySQL pool (10 connections, `utf8mb4`). Without Docker, the backend runs on `PORT` (default 4000, see
`backend/.env.example`) and Vite dev server on 5173 calls it cross-origin (CORS allow-list `CORS_ORIGIN`, credentials allowed).

---

## 6. Data view

The diagram shows the main columns of each table; `backend/src/queries/schema.sql` and the migrations have the full list.

```mermaid
erDiagram
    USERS ||--o{ BOOKING : places
    BOOKING ||--|{ TICKET : contains
    JOURNEY_INSTANCE ||--o{ TICKET : "is travelled on"
    SEAT ||--o{ TICKET : "is assigned to"
    TRAIN ||--|{ CARRIAGE : has
    CARRIAGE ||--|{ SEAT : has
    TRAIN ||--o{ JOURNEY_INSTANCE : runs
    ROUTE ||--o{ JOURNEY_INSTANCE : "is scheduled on"
    STATION ||--o{ ROUTE : "origin of"
    STATION ||--o{ ROUTE : "destination of"

    USERS {
        int user_id PK
        varchar email UK
        varchar national_id UK
        varchar password_hash
        varchar role
        varchar OTPCode
        bigint OTPCodeExpiryDate
        bool is_verified
    }
    BOOKING {
        int booking_id PK
        int user_id FK
        decimal total_amount
        varchar payment_status
        varchar payment_method
        varchar status
    }
    TICKET {
        int ticket_id PK
        int booking_id FK
        int journey_id FK
        int seat_id FK
        varchar passenger_name
        varchar passenger_national_id
        decimal price_paid
        varchar status
        tinyint active_flag "generated"
    }
    JOURNEY_INSTANCE {
        int journey_id PK
        int train_id FK
        int route_id FK
        datetime departure_date_time
        datetime arrival_date_time
        varchar status
        smallint delay_minutes
    }
    TRAIN {
        int train_id PK
        varchar train_number UK
        varchar type
        varchar status
    }
    CARRIAGE {
        int carriage_id PK
        int train_id FK
        varchar carriage_number
        smallint capacity
        varchar class
    }
    SEAT {
        int seat_id PK
        int carriage_id FK
        varchar seat_number
        varchar seat_type
    }
    ROUTE {
        int route_id PK
        varchar route_name
        int origin_station_id FK
        int destination_station_id FK
        decimal distance_km
    }
    STATION {
        int station_id PK
        varchar station_name
        varchar city
        decimal latitude
        decimal longitude
    }
```

Key constraints (`backend/src/queries/schema.sql`, `backend/migrations/`):

| Constraint | Purpose |
|---|---|
| `ticket UNIQUE (seat_id, journey_id, active_flag)`, `active_flag = IF(status='cancelled', NULL, 1)` | One live ticket per seat per journey; cancelled tickets kept (ADR-08). |
| `booking.user_id → users` `RESTRICT`; `ticket.booking_id → booking` `CASCADE` | A user cannot vanish with orphan bookings; account deletion removes bookings explicitly in a transaction (`deleteUserWithBookings`) and tickets cascade. |
| `ticket.journey_id`, `ticket.seat_id` `RESTRICT`; `journey_instance.train_id` `RESTRICT` | Cannot delete journeys/seats/trains that passengers hold tickets for → API answers 409. |
| `carriage → train`, `seat → carriage` `CASCADE` | Fleet structure is deleted as a unit when unused. |
| `users.email`, `users.national_id`, `train.train_number`, `carriage (train_id, carriage_number)` unique | Business identity; duplicates → 409. |
| `CHECK (arrival_date_time > departure_date_time)` | Schedule sanity at the data layer (also checked in the controller). |
| Generated `users.full_name`, `users.address` | Derived values never drift from their parts. |
| InnoDB, `utf8mb4_unicode_ci` everywhere | Transactions/row locks; Arabic text (C-08). |

`journey_instance.delay_minutes`, `actual_arrival_date_time` and `station.latitude/longitude` come from migration 004 (Smart Route).
Migrations are idempotent (they check `INFORMATION_SCHEMA` before altering), satisfying NFR-M02.

---

## 7. Runtime views

### 7.1 Login

```mermaid
sequenceDiagram
    actor U as User
    participant SPA as LoginPage / authStore
    participant N as nginx
    participant API as Express (auth.route)
    participant DB as MySQL
    U->>SPA: email + password (or a demo-login button)
    SPA->>N: POST /api/auth/login
    N->>API: proxy (X-Forwarded-For)
    API->>API: authLimiter (20 req/h per IP)
    API->>DB: SELECT * FROM users WHERE email = ?
    API->>API: bcrypt.compare(password, password_hash)
    alt invalid email or password
        API-->>SPA: 401 { success:false, message:"Invalid email or password" }
    else valid
        API->>API: jwt.sign({user_id,email,role}, secret, 30m)
        API-->>SPA: 200 Set-Cookie accessToken (HttpOnly, SameSite=Strict) + public user
        SPA->>SPA: authStore.setAuth(user) — profile persisted, token never visible to JS
        SPA->>U: AuthLayout redirects to the requested page or homePath(user)
    end
```

On every later request `protect` verifies the cookie and reloads the user; a `401` anywhere triggers the axios interceptor, which clears
`authStore` and redirects to `/login`.

### 7.2 Booking (FR-09)

```mermaid
sequenceDiagram
    actor P as Passenger
    participant BP as BookingPage
    participant API as POST /api/bookings
    participant C as booking.controller
    participant R as booking.repository
    participant DB as MySQL (InnoDB)
    P->>BP: select seats, passenger names/IDs, payment method
    BP->>API: { journey_id, seats[], payment_method, payment_transaction_id }
    API->>API: protect (JWT cookie → req.user)
    API->>C: createBookingHandler
    C->>C: validate fields, de-duplicate seats, ≤10 seats, 14-digit national IDs
    C->>DB: retrieveJourneyById (status = scheduled, departure in future?)
    C->>C: price = pricePerSeat(distance_km, economy) — request money fields ignored
    C->>R: createBookingWithTickets(...)
    R->>DB: BEGIN
    R->>DB: SELECT seats … AND train_id = ? FOR UPDATE (lock rows)
    alt seat not on this train
        R->>DB: ROLLBACK
        R-->>P: 400
    end
    R->>DB: SELECT live tickets for (journey, seats)
    alt already taken
        R->>DB: ROLLBACK
        R-->>P: 409 "Seat(s) … already reserved"
    end
    R->>DB: INSERT booking, then INSERT tickets (bulk)
    Note over DB: UNIQUE(seat_id, journey_id, active_flag)<br/>is the final guard (ER_DUP_ENTRY → 409)
    R->>DB: COMMIT
    C-->>BP: 201 { success, message, data: booking }
    BP->>P: confirmation, link to ticket (QR)
```

Payment is simulated (C-07): `cash` → `payment_status = pending`, card/wallet → `paid`.

### 7.3 Cancellation (FR-11)

```mermaid
flowchart TD
    A["PUT /api/bookings/:id/cancel"] --> B{protect: valid cookie?}
    B -- no --> X1[401]
    B -- yes --> C[retrieveBooking]
    C --> D{"exists AND (owner OR admin)?"}
    D -- no --> X2["404 (same answer for 'missing' and 'not yours')"]
    D -- yes --> E{already cancelled?}
    E -- yes --> X3[400]
    E -- no --> F{"passenger AND departure ≤ now?"}
    F -- yes --> X4["400 Cannot cancel a completed journey"]
    F -- no --> G["transaction: UPDATE booking status/payment_status = cancelled;<br/>UPDATE ticket status = cancelled"]
    G --> H["active_flag becomes NULL → seat bookable again;<br/>tickets stay in history"]
    H --> I[200]
```

---

## 8. Design principles and patterns

### 8.1 Principles applied

| Principle | Where |
|---|---|
| Separation of concerns | Routes declare *who may call what*; controllers decide *what is allowed*; repositories know *how data is stored* (§2.1). Frontend pages never see HTTP details (`api/*.api.js`). |
| Single Responsibility | `utils/validate.js` (input rules), `utils/httpError.js` (error → status), `utils/http.js` (success envelope), `utils/auth.js` (cookie/JWT/OTP), `config/pricing.js` (prices). |
| Open/Closed | New role guard = `authorizeRoles('x')` without editing the middleware; new route-planner priority = new entry in `PRIORITY_WEIGHTS`; new DB error mapping = one line in `DB_ERRORS`. |
| Dependency Inversion (for testability) | `createRoutePlannerController({ recommendFn, heatmapFn, … })` and `createDelayProvider({ fetchFn, queryFn, … })` receive their dependencies; unit tests inject fakes (`backend/tests/routePlanner*.test.js`). The rest of the backend imports modules directly (no DI container). |
| DRY | One `transaction()` helper for all multi-statement writes; shared SQL fragments (`BOOKING_SUMMARY_SELECT`, `JOURNEY_DETAILS_SELECT`); one `pricePerSeat` for booking and route planning; `toPublicUser` is the single place that strips secrets. |
| Fail fast / explicit errors | Validators throw `400` with a field-specific message; repositories never swallow errors (comment in `config/db.js`). |
| Least privilege / secure defaults | Self-registration always creates `passenger`; admin endpoints guarded at router level (`router.use(protect, adminOnly)`); passengers get 404 for other people's bookings. |

### 8.2 Patterns present in the code

| Pattern | Implementation |
|---|---|
| Layered architecture | `routes → controllers → (services) → repositories` (§2.1). |
| Repository | `backend/src/queries/*.repository.js` encapsulate all SQL behind intention-revealing functions (`createBookingWithTickets`, `retrieveBookingHistoryForUser`). |
| Unit of Work (lightweight) | `transaction(work)` in `config/db.js` — begin, run the callback with one connection, commit or roll back. |
| Chain of Responsibility (middleware pipeline) | `helmet → cors → globalLimiter → json → cookieParser → router → protect → adminOnly → handler → errorHandler`; each link either passes control with `next()` or ends the request by throwing. |
| Factory / higher-order factory | `limiter(windowMs, max, message)` builds rate limiters; `authorizeRoles(...roles)` builds role guards; `badRequest()/notFound()/…` build `HttpError`s; `createRoutePlannerController()`, `createDelayProvider()`. |
| Singleton | The `mysql2` pool in `config/db.js` (one per process via ES-module caching); the axios instance in `api/axios.js`; zustand stores. |
| Strategy (parameterised) | Route ranking: the cost function is selected by priority (`fastest`/`cheapest`/`safest` weight sets, or custom weights) in `config/routePlanner.config.js`. Delay source: ML model vs historical-average fallback behind one `getBatchExpectedDelays` interface. |
| Facade | `frontend/src/api/*.api.js` hide axios, URLs and envelope unwrapping behind functions like `createBooking(data)`. |
| Observer | zustand stores: components subscribe with selectors (`useAuthStore((s) => s.isAuthenticated)`) and re-render on change; the axios interceptor updates the store and every subscriber reacts. |
| Interceptor | Axios response interceptor centralises 401 (session expired), 429 and network-error handling. |
| Guard (protected routes) | `router/ProtectedRoute.jsx`, `router/AdminRoute.jsx` (UX only; the API is authoritative). |
| Cache-aside | In-memory TTL cache of delay predictions in `aiDelay.service.js`. |
| DTO / projection | `toPublicUser` removes `password_hash`, `OTPCode`, `OTPCodeExpiryDate` before any user object leaves the API. |

---

## 9. Known limitations and future work

| Area | Limitation (current code) | Possible improvement |
|---|---|---|
| Payments | Simulated (C-07); `payment_transaction_id` is generated by the client. | Integrate a payment gateway with server-side intent creation and webhooks. |
| Pricing | All classes charged at the economy rate (C-09), although `config/pricing.js` already holds business/first rates. | Use `carriage.class` per seat. |
| Sessions | No refresh token or revocation list; logout and password change do not invalidate tokens already issued. | Short access token + rotating refresh token, or a `token_version` column checked in `protect`. |
| Horizontal scaling | Rate-limit counters and the delay cache live in process memory. | Redis store for `express-rate-limit` and the cache. |
| Booking window check | Journey status/departure are checked before the transaction starts, not under lock. | Re-read the journey inside `createBookingWithTickets` with `FOR SHARE`. |
| Reporting queries | Lists (users, bookings, tickets) are unpaginated. | `LIMIT/OFFSET` or keyset pagination. |
| Frontend data | No server-state cache; pages refetch on mount; client duplicates some rules (password, booking window, price estimate). | React Query; share rules via a small common package or an endpoint. |
| Types/contracts | No TypeScript or OpenAPI; contract kept by hand in `docs/contracts.md`. | OpenAPI spec + schema validation (e.g. zod/ajv) generated from one source. |
| Consistency of conventions | Route-planner controller uses its own try/catch and top-level response fields. | Migrate to `ok()` + thrown `HttpError`. |
| Enum columns | Stored as `VARCHAR`; validity enforced only in the API. | `ENUM` or CHECK constraints. |
| Operations | Logging is `console.*`; no metrics, no HTTPS termination in the compose setup. | Structured logger (pino), TLS at nginx, health-based restarts. |
| AI service | Model trained largely on synthetic data (`metrics.json`: 3,000 synthetic + 288 real rows); no authentication on the service. | Retrain on real data as it accumulates; keep the service on an internal network only. |

Security-specific limitations are analysed in `docs/SECURITY.md` §11.

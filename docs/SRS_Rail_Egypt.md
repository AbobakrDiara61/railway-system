# Software Requirements Specification (SRS)

# Rail Egypt — Online Railway Ticket Booking System

**Version 1.7 — Final**

---

| Field | Details |
|---|---|
| **Course Title** | Software Engineering |
| **Project Title** | Rail Egypt — Online Railway Ticket Booking System |
| **Document Status** | Final (baseline for implementation, testing and assessment) |
| **Submission Date** | December 2026 |
| **Companion Documents** | [ARCHITECTURE.md](ARCHITECTURE.md) · [SECURITY.md](SECURITY.md) · [testing/](testing/README.md) · [contracts.md](contracts.md) · [diagrams/](diagrams/README.md) |

---

### Individual Contributions

| # | Name | Contribution Areas |
|---|------|--------------------|
| 1 | Member 1 | Requirements elicitation, use case modelling, SRS writing |
| 2 | Member 2 | System architecture design, database schema design |
| 3 | Member 3 | Frontend implementation (React, UI/UX), interface requirements |
| 4 | Member 4 | Backend implementation (Node.js/Express), API design |
| 5 | Member 5 | Testing strategy, test cases, final documentation |

> [!NOTE]
> All team members participated in **all** project phases (requirements, analysis, design, implementation, and testing). The table above reflects primary responsibilities; no activity was performed exclusively by a single student.

---

## 1. Preface

### 1.1 Document Purpose

This document is the Software Requirements Specification (SRS) for the **Rail Egypt** system. It defines the functional and non-functional requirements of the system completely, consistently and unambiguously. It is the agreed basis between the development team and the project stakeholders and the primary reference for design, implementation and testing.

This document describes **what** the system shall do. Design detail (module structure, deployment, security controls) is kept in the companion documents [ARCHITECTURE.md](ARCHITECTURE.md) and [SECURITY.md](SECURITY.md); test plans, test cases and results are kept in [testing/](testing/README.md) (summary in Section 11).

### 1.2 Target Users

| Audience | How They Use This Document |
|----------|---------------------------|
| **Customers / Project Evaluators** | To verify that the specified requirements meet the expected system behaviour |
| **Project Managers** | To plan development phases, define milestones, and allocate resources |
| **System Engineers / Developers** | To understand the full scope of what must be built and how the parts relate |
| **Testers** | To derive test cases and acceptance criteria from the stated requirements |

### 1.3 Revision History

| Version | Date | Author(s) | Description of Change |
|---------|------|-----------|----------------------|
| 0.1 | October 2026 | All members | Initial draft — requirements gathering |
| 0.5 | October 2026 | Members 1, 2 | Added system architecture and UML diagrams |
| 1.0 | November 2026 | All members | Complete SRS baseline |
| 1.1 | November 2026 | All members | Initial conflict resolution and missing FRs/UCs added |
| 1.2 | November 2026 | All members | Alignment of actor roles, permissions, OTP lifecycle, and derived booking states |
| 1.3 | November 2026 | All members | Full alignment: unified train types (express/normal), cancellation sequence diagram updated for Admin, search filters, and glossary refined. Sections 5, 7, 8, 9 also issued as a separate PDF extract. |
| 1.4 | December 2026 | All members | **Final.** Merged the v1.3 PDF wording; verified every requirement against the delivered code. Added FR-21 (password reset), FR-22 (smart route planner), FR-23 (delay prediction and heatmap), FR-24 (admin booking oversight); every FR now states priority, actor, access and acceptance criteria. Corrected: API base URL, response envelope, search filters and time slots, OTP resend (HTTP 429), double-booking key (`seat_id, journey_id, active_flag`), 14-digit national IDs, 10-seat limit, bookable-journey rule, passenger cancellation of upcoming trips only, journey update scope, account deletion scope. Added security, availability and maintainability NFRs (helmet, rate limiting, health check, Docker, automated tests). Added architecture, deployment, use case, class and sequence diagrams (with scenarios); traceability matrix. |
| 1.5 | December 2026 | All members | Merged the second development stream. Added FR-25 (journey assistant) with SF-26, UO-32 and the chat rate limit in NFR-S08. Extended FR-10 (expected delay and operator cancellation on upcoming trips, notification bell), FR-22 (search replay, live re-planning, per-leg price and seats, model information panel, hour slider for the heatmap) and FR-24 (correcting one ticket keeps the booking total and status consistent). Added `price_per_seat` to journey details, the dashboard breakdowns and the *Departed* label (FR-17, FR-19). Updated the use case, class, sequence (Scenario 7) and architecture diagrams. |
| 1.6 | December 2026 | All members | Benchmarked five route-search algorithms on the real timetable and three generated networks (§6.3, [ALGORITHM_ANALYSIS.md](ALGORITHM_ANALYSIS.md)); the planner now uses one McRAPTOR Pareto search (FR-22) and lists all best trade-offs. Added NFR-P06. Separate password-reset code (FR-21), overlap check when a cancelled journey is restored (FR-17), seat details in the ticket QR code (FR-12), editing carriages and routes (FR-14, FR-16), Secure cookie in Docker. Arrived journeys are marked `completed` automatically (FR-17). |
| 1.7 | December 2026 | All members | Added Section 11, *Verification and Testing*: test levels and techniques, results (157 automated cases, security testing included), coverage, white-box testing with control-flow graphs, statement and branch coverage (§11.4), measured NFR-P01 … P04, defect summary and exit criteria; Appendix E now names the test cases for each requirement. The testing documents are in [testing/](testing/README.md). FR-22: the search replay is shown as a Dijkstra search. Appendix D: the demo timetable has a daily Cairo hub, so every station reaches every other one. |

---

## 2. Introduction

### 2.1 Purpose

The purpose of the **Rail Egypt** software system is to provide a web-based platform that enables passengers to search for scheduled train journeys across Egypt, view live seat availability, select seats on a carriage seat map, and complete bookings online. Passengers can also ask the system to plan a multi-leg trip that balances travel time, price and expected delay. Administrators get tools to manage trains, carriages, stations, routes, journey schedules, user accounts and bookings.

### 2.2 Scope

**Objectives:**
- Digitise the railway ticket booking process for Egyptian National Railways
- Reduce physical queues at stations by enabling online reservations
- Provide administrators with centralised control over fleet, schedule and booking data
- Guarantee booking integrity: a seat can never be sold twice for the same journey

**Benefits:**
- Passengers can book tickets from anywhere, at any time
- Administrators can update schedules, manage the fleet and oversee bookings through a dedicated dashboard
- The system enforces data consistency through transactions and database constraints

**Boundaries — The system covers:**
- User registration, email verification (OTP), authentication, password reset and profile management
- Journey search with server-side filtering by origin city, destination city and date, plus client-side refinement (authenticated users only)
- Interactive carriage-based seat map with live availability
- Multi-seat booking (up to 10 seats) with per-passenger details and simulated payment
- Server-side price calculation based on route distance (flat economy rate in this version)
- Booking history, ticket view with QR code, and cancellation
- Smart route recommendation (direct and connecting trips) using predicted delays from an optional machine-learning service, and a per-route delay heatmap
- Administrative management of all railway entities and system-wide booking oversight
- Role-based access control (Passenger, Admin, Super Admin)
- Containerised deployment (Docker Compose) with a seeded demonstration database

**Boundaries — The system does NOT cover:**
- Physical ticket printing hardware
- Real-time GPS-based train tracking
- Integration with third-party payment gateways (payment is simulated)
- Mobile native applications
- Per-carriage-class dynamic pricing (planned; see Section 12, EV-09)
- Booking all legs of a multi-leg smart-route trip in one transaction (each leg is booked separately; see EV-11)

### 2.3 Overview

- **Section 3** defines key terms and abbreviations.
- **Section 4** identifies system users, stakeholders and their objectives.
- **Section 5** presents user requirements, system functions and constraints.
- **Section 6** describes the system architecture at a high level.
- **Section 7** details all system functional requirements.
- **Section 8** specifies interface requirements (user, software, communication).
- **Section 9** defines non-functional requirements.
- **Section 10** contains the UML system models and diagrams.
- **Section 11** describes how the system was verified and tested.
- **Section 12** discusses anticipated system evolution.
- **Section 13** presents the project time plan and milestones.
- **Section 14** contains the appendices (API reference, pricing, data model, seed data, traceability).
- **Section 15** lists all references.

---

## 3. Glossary

| Term / Abbreviation | Definition |
|---------------------|------------|
| SRS | Software Requirements Specification — this document |
| API | Application Programming Interface — the backend REST service that the frontend communicates with |
| REST | Representational State Transfer — the architectural style used for the API |
| JWT | JSON Web Token — a signed token used for stateless user authentication |
| OTP | One-Time Password — a 6-digit code sent to the user's email for identity verification or password reset |
| CRUD | Create, Read, Update, Delete — the four basic data operations |
| SPA | Single-Page Application — the frontend architectural pattern (React) |
| HTTP / HTTPS | HyperText Transfer Protocol (Secure) — the protocol between client and server |
| JSON | JavaScript Object Notation — the data interchange format used by the API |
| Envelope | The fixed JSON shape of every API response: `{ success, message, data }` |
| SQL | Structured Query Language — used for database operations |
| EGP | Egyptian Pound — the currency used for ticket pricing |
| UI | User Interface — the visual components the user interacts with |
| FK / PK / UK | Foreign Key / Primary Key / Unique Key — database constraints |
| Journey | A specific scheduled train trip (journey instance) on a defined route, date and time |
| Route | A fixed path between an origin station and a destination station, with a known distance |
| Carriage | A physical coach attached to a train, belonging to a class (economy, business, first) |
| Booking | A reservation containing one or more tickets for seats on a journey |
| Ticket | A single seat reservation linked to a booking, containing passenger details |
| Live ticket | A ticket whose status is not `cancelled`; it holds its seat for its journey |
| `active_flag` | Generated ticket column: `1` for a live ticket, `NULL` for a cancelled one; part of the double-booking unique key |
| Upcoming / Completed | Derived (not stored) booking states: departure time in the future / in the past |
| Passenger | A registered end-user who searches for journeys and makes bookings |
| Admin | A privileged user who manages railway data (trains, carriages, routes, stations, journeys, users, bookings) |
| Super Admin | The highest-privilege administrator: all Admin capabilities plus deleting trains, updating/deleting journeys and deleting admin accounts |
| Smart Route Planner | The feature that recommends direct or connecting trips between two stations (FR-22) |
| Pareto set | The journeys no other journey beats on duration, fare, expected delay and number of transfers at once; every weighting of those four has its best journey in this set |
| McRAPTOR | Multi-criteria RAPTOR: a round-based search (round *k* = journeys of *k* trains) that finds the Pareto set in one pass; the planner's algorithm since v1.6 |
| Time-expanded Dijkstra | The planner's earlier algorithm (Dijkstra's shortest path over a graph of departure and arrival events), kept as the reference the tests compare against |
| Journey Assistant | The chat window that answers travel questions with fixed rules over the system's own data; no language model is used (FR-25) |
| MAE / RMSE / R² | Accuracy measures of the delay model: mean absolute error and root mean squared error in minutes, and the share of delay variation it explains |
| AI Delay Service | Optional Python (FastAPI, scikit-learn RandomForest) service that predicts journey delay in minutes |
| Rate limiting | Capping the number of requests a client IP may make in a time window (HTTP 429 when exceeded) |
| Docker Compose | Tool that runs the database, backend, frontend and AI containers together |

---

## 4. System Users and Stakeholders

### 4.1 System Stakeholders

| Stakeholder | Characteristics | Interest in the System |
|-------------|----------------|----------------------|
| **Passengers** | General public, varying technical skill levels, access the system via web browsers | Need a convenient and reliable way to search for trains and book tickets without visiting a station |
| **Railway Administration** | Organisation operating the railway infrastructure | Need a digital platform to manage operations, reduce manual workload, and increase revenue |
| **Station Staff** | Employees at physical stations who verify passenger tickets | Indirect stakeholders — they consume the artifacts produced by the system (booking records, ticket QR codes presented by passengers) but do not have a dedicated user account in the current version. A staff scanning portal is planned (EV-10). |
| **System Administrators** | Technical staff responsible for maintaining the system | Need administrative tools to manage trains, schedules, routes and user accounts, and a simple, repeatable deployment |
| **Development Team** | Software engineers building and maintaining the system | Need clear, unambiguous requirements to implement and test the system correctly |
| **Project Evaluators** | Course instructors evaluating the project | Need well-documented requirements and design to assess project quality |

### 4.2 User Objectives

Each role inherits every objective of the role before it (Guest → Passenger → Admin → Super Admin).

#### Guest (Unauthenticated) Objectives
| ID | Objective |
|----|-----------|
| UO-01 | View the home page and learn about the system |
| UO-02 | Register for a new account |
| UO-03 | Log in to an existing account |
| UO-28 | Reset a forgotten password using a code sent by email *(added v1.4)* |

#### Passenger (Authenticated) Objectives
| ID | Objective |
|----|-----------|
| UO-04 | Verify their email address via OTP (or request a resend); this converts the account from unverified to verified, while booking remains available in both states |
| UO-05 | Search for available journeys by origin city, destination city and travel date, and filter the results |
| UO-06 | View seat availability for a selected journey on a visual, carriage-based seat map |
| UO-07 | Select one or more available seats (at most 10 per booking) and provide passenger details for each |
| UO-08 | Choose a payment method and complete the booking |
| UO-09 | View their booking history, filtered by derived status (Upcoming, Completed, Cancelled) |
| UO-10 | Cancel an upcoming booking when plans change |
| UO-11 | View a detailed ticket for any of their bookings, including journey details and a QR code |
| UO-12 | Update personal profile information |
| UO-13 | Change their password |
| UO-14 | Delete their user account permanently |
| UO-15 | Log out of the system |
| UO-29 | Get recommended direct or connecting trips between two stations, ranked by fastest, cheapest or most reliable (or custom weights) *(added v1.4)* |
| UO-30 | See which routes are expected to be delayed at a given hour *(added v1.4)* |
| UO-32 | Ask about routes, departures and their own bookings in plain English *(added v1.5)* |

#### Admin Objectives
| ID | Objective |
|----|-----------|
| UO-16 | Inherit all Passenger objectives (UO-04 to UO-15, UO-29, UO-30, UO-32) |
| UO-17 | View a dashboard of key statistics (trains, journeys, users, bookings, fleet capacity) |
| UO-18 | Create, read and update train records, and filter the fleet by type or status |
| UO-19 | Create, update and delete carriage records assigned to specific trains |
| UO-20 | Create, update and delete station records |
| UO-21 | Create, update and delete route records linking two stations with a known distance |
| UO-22 | Create journey instances (scheduled trips) |
| UO-23 | View all registered user accounts and remove passenger accounts if necessary |
| UO-24 | View all bookings and booking history system-wide, and cancel any booking for administrative or operational reasons |

#### Super Admin Objectives
| ID | Objective |
|----|-----------|
| UO-25 | Inherit all Admin objectives (UO-16 to UO-24) |
| UO-26 | Update journey schedules and status, and delete journey instances (exclusive) |
| UO-27 | Delete train records (exclusive) |
| UO-31 | Delete other administrator accounts (exclusive) *(added v1.4)* |

---

## 5. User Requirements Definition

### 5.1 System Functions (High-Level Summary)

| ID | Function | Description | Detailed in |
|----|----------|-------------|-------------|
| SF-01 | User Registration | Allow new users to create an account with email, password and personal details | FR-01 |
| SF-02 | User Authentication | Log in with email/password and log out, using JWT sessions in an HTTP-only cookie | FR-02, FR-03 |
| SF-03 | Email OTP Verification & Resend | Send, verify and resend a 6-digit OTP to the user's email for identity verification | FR-04 |
| SF-04 | Profile Management | View/update profile, change password and delete account | FR-05, FR-06 |
| SF-05 | Journey Search & Filtering | Authenticated users search by origin, destination and date, and filter results | FR-07 |
| SF-06 | Seat Availability Display | Show all seats of a journey grouped by carriage with live status | FR-08 |
| SF-07 | Seat Selection & Booking | Select up to 10 seats, enter passenger details and complete the booking | FR-09 |
| SF-08 | Server-Side Price Calculation | Compute ticket prices on the server from route distance (economy rate) | FR-09 |
| SF-09 | Payment Processing | Accept a payment method and simulate payment (credit card, wallet, cash) | FR-09 |
| SF-10 | Booking History & Tracking | View past and upcoming bookings with derived status filters | FR-10 |
| SF-11 | Booking Cancellation | Users cancel their own upcoming bookings; administrators can cancel any booking | FR-11 |
| SF-12 | Ticket Viewing | Styled ticket with journey information and QR code for each booking | FR-12 |
| SF-13 | Admin: Train Management | Create, read, update and filter trains (Admin); delete trains (Super Admin only) | FR-13 |
| SF-14 | Admin: Carriage Management | Create, update and delete carriage records (seats generated automatically) | FR-14 |
| SF-15 | Admin: Station Management | Create, update and delete station records | FR-15 |
| SF-16 | Admin: Route Management | Create, update and delete route records | FR-16 |
| SF-17 | Admin: Journey Management | Admin creates journeys; Super Admin updates schedules/status and deletes journeys | FR-17 |
| SF-18 | Admin: User Management | View all users and delete accounts (admin accounts: Super Admin only) | FR-18 |
| SF-19 | Admin: Booking Oversight | View all bookings and their tickets system-wide; cancel any booking | FR-24 |
| SF-20 | Admin: Dashboard | Aggregate statistics, fleet capacity metrics and route reports | FR-19 |
| SF-21 | Role-Based Access Control | Restrict features by role (Passenger, Admin, Super Admin) | FR-20 |
| SF-22 | Double-Booking Prevention | Never allow two live tickets for the same seat on the same journey | FR-09, NFR-R02 |
| SF-23 | Password Reset | Reset a forgotten password with an emailed, time-limited code *(added v1.4)* | FR-21 |
| SF-24 | Smart Route Planner | Recommend direct and connecting trips by priority or custom weights *(added v1.4)* | FR-22 |
| SF-25 | Delay Prediction & Heatmap | Predict delays (AI model with statistical fallback) and show them per route *(added v1.4)* | FR-23 |
| SF-26 | Journey Assistant | Rule-based chat that answers route, departure and booking questions from live data *(added v1.5)* | FR-25 |

### 5.2 Constraints

| ID | Constraint |
|----|-----------|
| C-01 | The system is a web application accessible via modern browsers (Chrome, Firefox, Edge) |
| C-02 | Passwords are hashed with bcrypt, cost factor at least 10; plaintext passwords are never stored |
| C-03 | Authentication uses JWT tokens transmitted in an HTTP-only cookie named `accessToken` |
| C-04 | Ticket prices are calculated exclusively on the server; the client cannot supply price values |
| C-05 | Double-booking is prevented by transactional row locking (`SELECT … FOR UPDATE`) plus a database-level `UNIQUE (seat_id, journey_id, active_flag)` key on `ticket`, where `active_flag` is `1` for live tickets and `NULL` for cancelled ones. Because a unique key ignores `NULL`s, a seat can have at most one live ticket per journey while cancelled tickets are kept as booking history. |
| C-06 | Only users with role `admin` or `super_admin` may access administrative features |
| C-07 | Payment processing is simulated; no real third-party payment gateway is integrated |
| C-08 | The database uses the InnoDB engine with utf8mb4 character set to support Arabic text |
| C-09 | In the current version all seat prices use the economy rate regardless of carriage class; per-class pricing is deferred (EV-09) |
| C-10 | Email delivery requires the Brevo HTTP API (API key and sender configured) and a network connection. Email is best-effort: when it is not configured or fails, the triggering request still succeeds and the failure is logged. |
| C-11 | National ID values (account holder and every ticket passenger) are exactly 14 digits (Egyptian national ID format) *(added v1.4)* |
| C-12 | A single booking holds at most 10 seats, all on one journey *(added v1.4)* |
| C-13 | The AI Delay Service is optional. Every feature that uses predicted delays must keep working without it, using historical averages from the database *(added v1.4)* |
| C-14 | The complete system (database with seed data, backend, frontend, optional AI service) is started with Docker Compose; server time zone is `Africa/Cairo` *(added v1.4)* |

---

## 6. System Architecture

The system follows a **3-tier client-server architecture**: a React single-page application (presentation), an Express REST API (business logic) and a MySQL 8 database (data). Two external/optional services are used: the Brevo email API and the Python AI Delay Service. In the Docker deployment an nginx container serves the SPA and proxies `/api/*` to the backend, so the browser talks to a single origin. The full design rationale, module responsibilities and request lifecycle are in [ARCHITECTURE.md](ARCHITECTURE.md).

### 6.1 Architecture Overview

![System architecture](diagrams/architecture.png)

*Source: `diagrams/architecture.svg` (kept with the project files; the image above is its PNG)*

**Architecture Decisions:**
- Frontend and backend are separate applications that communicate only through the REST API, so either can be replaced or deployed independently.
- A request passes through the backend layers in order: **Routes** (one router per resource), **Middleware** (login check, role checks, rate limits, security headers), **Controllers** (validation and business rules), **Services** (route planner, delay prediction, pricing) and **Repositories** (parameterised SQL and transactions).
- Authentication middleware verifies the JWT on every protected request and reloads the user from the database, so deleted users and changed roles take effect immediately.
- Role middleware checks the role at route level before any controller code runs.
- Errors are thrown as typed HTTP errors and converted to the response envelope by one global error handler.

### 6.2 Deployment View

```mermaid
flowchart LR
    subgraph Client["Client device"]
        BR["Web browser<br/>React 18 SPA (Vite build)<br/>zustand, React Router, axios"]
    end

    subgraph Host["Docker host (docker-compose.yml)"]
        direction LR
        subgraph FE["rail-frontend : nginx:alpine<br/>host 5173 → 80"]
            NG["static SPA files<br/>location /api/ → proxy_pass backend:5000"]
        end
        subgraph BE["rail-backend : node:20-alpine<br/>host 5000 → 5000"]
            EX["Express 5 REST API<br/>helmet, CORS, rate limits,<br/>JWT cookie auth, mysql2 pool (10)"]
        end
        subgraph DBC["rail-mysql : mysql:8<br/>host 3307 → 3306"]
            MY[("railway DB<br/>InnoDB, utf8mb4<br/>volume mysql_data")]
            INIT["init: schema.sql, seed.sql,<br/>migrations 004, 005, 006"]
        end
        subgraph AIC["rail-ai : python:3.12-slim<br/>host 8000 → 8000 (profile ai, optional)"]
            FA["FastAPI + scikit-learn<br/>RandomForest delay model"]
        end
    end

    BREVO["Brevo HTTP API<br/>(external, optional)"]

    BR -- "HTTPS/HTTP + JSON<br/>cookie accessToken" --> NG
    NG -- "HTTP /api/*" --> EX
    EX -- "SQL, TCP 3306" --> MY
    INIT -.-> MY
    EX -. "POST /predict-delay/batch<br/>timeout 1.5 s, fallback to SQL averages" .-> FA
    EX -. "HTTPS, API key" .-> BREVO
```

*Source: `diagrams/deployment.mmd` (Mermaid) · rendered: [PNG](diagrams/deployment.png)*

### 6.3 Route-Planning Algorithm *(added v1.6)*

The Smart Route Planner (FR-22) needs, for every request, the best journey under six weightings: fastest, cheapest, safest, the custom sliders, and the true minimum duration and fare. Five algorithms were implemented and benchmarked on the real timetable (17 stations, 410 trips) and on generated Egypt-shaped networks of 150, 700 and 2,500 stations (up to 87,648 trips). Before any time counted, answers were cross-checked on all 542 queries: the four earliest-arrival algorithms returned the same arrival, and the four full-request engines the same six best costs.

![Whole recommendation request time by algorithm](benchmarks/fig-full-request.png)

| Median per request | Real | 150 st. | 700 st. | 2,500 st. |
|---|---:|---:|---:|---:|
| Time-expanded Dijkstra × 6 (previous) | 0.55 ms | 10.5 ms | 82.0 ms | 295 ms |
| Time-dependent Dijkstra × 6 | 0.17 ms | 2.61 ms | 20.4 ms | 61.5 ms |
| **McRAPTOR, one Pareto search (chosen)** | **0.17 ms** | **2.07 ms** | **19.0 ms** | **57.4 ms** |

**Decision: McRAPTOR.** One round-based search finds the Pareto set (journeys no other journey beats on duration, fare, delay and transfers at once). Any weighting's best journey lies in that set, so all six answers are picks from it, identical to Dijkstra's. The search phase alone is 36× faster than six time-expanded Dijkstra runs on the largest network, because the previous engine rebuilt a graph of up to 1.24 million edges for every request. RAPTOR and CSA were fastest only for single-criterion earliest arrival, which is not the planner's question. The full Pareto set also reaches the page: on the largest network, 18% of its options can be picked by no slider setting. The full study, method and limits: [ALGORITHM_ANALYSIS.md](ALGORITHM_ANALYSIS.md).

---

## 7. System Functional Requirements

Every requirement below is numbered, has a priority (**Must** = required for acceptance, **Should** = important, delivered; **Could** = desirable extension, delivered), names its actor and access rule, and lists acceptance criteria that can be checked by a test. All endpoints are relative to the API base URL (Section 8.3); all responses use the envelope `{ success, message, data }` unless stated otherwise. Validation failures return **400**, a missing or invalid session **401**, a role violation **403**, a missing resource **404**, a uniqueness or state conflict **409**, and an exceeded rate limit **429**. Requirement-to-test mapping: Appendix E and [TRACEABILITY_MATRIX.md](testing/TRACEABILITY_MATRIX.md).

| Group | Requirements |
|-------|--------------|
| Account & Access | FR-01 – FR-06, FR-21 |
| Search & Booking | FR-07 – FR-12 |
| Administration | FR-13 – FR-19, FR-24 |
| Access Control | FR-20 |
| Route Planning & Prediction | FR-22, FR-23, FR-25 |

### FR-01: User Registration

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-01, UO-02 |
| **Actor / Access** | Guest · Public · `POST /api/auth/register` (auth rate limit) |
| **Input** | Required: `first_name`, `last_name`, `email`, `password`, `national_id`, `phone`, `birth_date`. Optional: `passport_number`, `city`, `street`, `building`. |
| **Processing** | 1. Reject missing/blank required fields. 2. Normalise the email (trim, lower-case) and validate its format. 3. Validate password strength (NFR-S06). 4. Validate `birth_date` as a date and `national_id` as exactly 14 digits. 5. Reject if the email is already registered. 6. Hash the password with bcrypt (cost 10). 7. Generate a 6-digit OTP (cryptographically random) valid for 3 minutes. 8. Insert the user with `role = passenger` and `is_verified = false`. 9. Start a session (FR-02 step 4). 10. Send the OTP verification email via Brevo without waiting for it. |
| **Output** | **201** with the public user profile (no password hash or OTP) and the `accessToken` cookie; **400** validation error; **409** email or national ID already registered. |
| **Constraints** | Role is always `passenger` for self-registration. The account is immediately usable for searching and booking while unverified; verification is optional but encouraged. Email failure never fails registration (C-10). |
| **Acceptance** | Valid data → 201, user logged in, `role = passenger`, `is_verified = false`, stored hash starts with `$2`. Weak password, bad email, 13-digit national ID → 400 and no row created. Same email or national ID twice → 409. |

### FR-02: User Login

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-02, UO-03 |
| **Actor / Access** | Guest · Public · `POST /api/auth/login` (auth rate limit) |
| **Input** | `email`, `password` |
| **Processing** | 1. Look up the user by normalised email. 2. Compare the password with the stored bcrypt hash. 3. If valid, sign a JWT (HS256) containing `user_id`, `email`, `role`, with lifetime `JWT_EXPIRES_IN` (default 30 minutes). 4. Set it in the `accessToken` cookie (HttpOnly, SameSite=Strict, Secure in production, same lifetime as the token). |
| **Output** | **200** with the public user profile and the cookie; **400** missing email or password; **401** "Invalid email or password". |
| **Constraints** | A failed login never reveals whether the email or the password was wrong (same message and status). The login page offers one-click demo buttons that perform a real login with the seeded accounts. |
| **Acceptance** | Correct credentials → 200 + cookie, admin roles are routed to the admin dashboard. Wrong password and unknown email return identical 401 responses. |

### FR-03: User Logout

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-02, UO-15 |
| **Actor / Access** | Any user · Public (clearing a cookie needs no valid session) · `POST /api/auth/logout` |
| **Input** | `accessToken` cookie, if any |
| **Processing** | Clear the `accessToken` cookie; the SPA clears its stored user. |
| **Output** | **200** "Logged out successfully" |
| **Acceptance** | After logout, any protected endpoint returns 401 and protected pages redirect to `/login`. |

### FR-04: OTP Email Verification & Resend

| Field | Description |
|-------|-------------|
| **Priority / Source** | Should · SF-03, UO-04 |
| **Actor / Access** | Passenger (and above) · Authenticated · auth rate limit |
| **Verify** | `POST /api/auth/verify-otp`, input `code`. If the account is already verified → 400. If `code` equals the stored OTP and it has not expired → set `is_verified = true`, clear the stored OTP, send a welcome email; otherwise → 400 "Invalid or expired OTP code" and the stored code is cleared: one attempt per code, so a 6-digit code cannot be guessed (NFR-S14). |
| **Resend** | `POST /api/auth/generate-otp`, input: session only. If already verified → 400. If the previously issued code is still valid → **429** "An OTP was sent recently…" (prevents email flooding). Otherwise generate a new 6-digit OTP, set expiry to now + 3 minutes, send it by email. |
| **Output** | Verify: **200** "Account verified successfully" / 400. Resend: **200** "OTP sent successfully to email" / 400 / 429. Email failure does not change the response (C-10). |
| **Note** | Verification is optional; accounts are fully functional with `is_verified = false`. |
| **Acceptance** | Correct code within 3 minutes → verified. Wrong or expired code → 400, still unverified, and that code no longer works. Resend while the last code is still valid (unused, within 3 minutes) → 429; after it expired or was invalidated by a wrong attempt → 200 and a new code. |

### FR-05: Profile Management & Account Deletion

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-04, UO-12, UO-14 |
| **Actor / Access** | Passenger (and above) · Authenticated, own account only |
| **View** | `GET /api/auth/profile` (and `GET /api/auth/is-authenticated` for session checks) → public profile of the session user. |
| **Update** | `PUT /api/auth/profile`, any of: `first_name`, `last_name`, `phone`, `city`, `street`, `building`, `birth_date`, `national_id`. Names cannot be blank; `birth_date` must be a date; `national_id` must be 14 digits and unique. `email` and `role` cannot be changed here (other fields are ignored). |
| **Delete** | `DELETE /api/auth/delete-account`. In one transaction delete the user's bookings (their tickets cascade) and the user record; clear the session cookie; send an account-deleted email. |
| **Output** | **200** with the updated profile / confirmation; **400** validation error; **409** national ID used by another account. |
| **Acceptance** | Updated values persist after reload; an attempt to change `email` or `role` has no effect. After deletion the user cannot log in and their bookings no longer exist, releasing their seats. |

### FR-06: Change Password

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-04, UO-13 |
| **Actor / Access** | Passenger (and above) · Authenticated · `PUT /api/auth/change-password` |
| **Input** | `current_password`, `new_password` |
| **Processing** | 1. Verify the current password against the stored hash. 2. Validate the new password strength (NFR-S06). 3. Hash the new password (bcrypt, cost 10) and store it. |
| **Output** | **200** on success; **400** if the current password is wrong or the new one is weak. |
| **Acceptance** | After success the old password fails and the new one works at login. |

### FR-07: Journey Search & Multi-Criteria Filtering

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-05, UO-05 |
| **Actor / Access** | Passenger (and above) · Authenticated · `GET /api/journeys/search?from=&to=&date=` |
| **Input** | `from` origin city (optional), `to` destination city (optional), `date` travel date `YYYY-MM-DD` (optional) |
| **Processing (server)** | 1. Return only journeys with `status = scheduled`, a departure in the future and a running train (`active` or `delayed`). 2. If `from` / `to` are given, keep journeys whose route origin / destination station is in that city. 3. If `date` is given, keep journeys with `DATE(departure_date_time) = date`; an unparsable date → 400. 4. With no parameters, return all upcoming scheduled journeys. 5. Join train, route and both stations, and add `seat_classes` (the carriage classes the train offers). 6. Order by departure time. |
| **Processing (client)** | On the results page, without further server calls: free-text search; origin/destination text filters; train type (`express`, `normal`); seat class (only classes the train offers); departure slot — **Night 00:00–04:59, Morning 05:00–11:59, Afternoon 12:00–16:59, Evening 17:00–23:59**; maximum price slider (estimated economy price per seat); sort by departure time, price ascending/descending or shortest duration; pagination of **5 journeys per page**. |
| **Output** | **200** array of journeys: `journey_id`, `train_id`, `route_id`, `departure_date_time`, `arrival_date_time`, `status`, `train_number`, `train_type`, `train_status`, `route_name`, `distance_km`, `origin_station_name`, `origin_city`, `destination_station_name`, `destination_city`, `seat_classes`. |
| **Access note** | Guests cannot search; the home page search form redirects them to login. |
| **Acceptance** | Search Cairo → Alexandria for a date returns only that pair on that date, all departures in the future and `scheduled`. Each filter, sort and page change narrows/reorders the list without a new request. |

### FR-08: Seat Availability Display

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-06, UO-06 |
| **Actor / Access** | Passenger (and above) · Authenticated · `GET /api/journeys/:id/seats` (journey header from `GET /api/journeys/:id`) |
| **Input** | `journey_id` |
| **Processing** | 1. Select every seat of every carriage of the train assigned to the journey. 2. LEFT JOIN live tickets (status ≠ `cancelled`) of that journey. 3. A seat is `booked` if a live ticket exists, otherwise `available`. |
| **Output** | **200** array of seats: `seat_id`, `seat_number`, `seat_type` (window/aisle), `carriage_id`, `carriage_number`, `class`, `train_number`, `status` (available/booked). Unknown journey → 404. |
| **UI rules** | Seats are grouped in carriage tabs; booked seats cannot be selected; selection is capped at 10 seats; a journey that is not bookable (FR-09 rule 4) shows the reason instead of the booking button. |
| **Acceptance** | After a booking, its seats show as booked; after cancellation they show as available again. |

### FR-09: Booking Creation

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-07, SF-08, SF-09, SF-22, UO-07, UO-08 |
| **Actor / Access** | Passenger (and above) · Authenticated · `POST /api/bookings` |
| **Input** | `journey_id`, `seats[]` (each `seat_id`, `passenger_name`, `passenger_national_id`), `payment_method`, `payment_transaction_id` |
| **Processing** | 1. Require `journey_id`, `payment_method`, `payment_transaction_id`; `payment_method` ∈ {`credit_card`, `wallet`, `cash`}. 2. Require at least one seat; remove duplicate `seat_id`s; reject more than **10** seats. 3. Each seat needs a positive integer `seat_id`, a passenger name and a **14-digit** passenger national ID. 4. Load the journey (404 if missing); it must be `scheduled` with a departure in the future, otherwise 400 "This journey is no longer open for booking"; its train must be running (`active` or `delayed`), otherwise 400 "This train is currently out of service". 5. Price per seat = max(`distance_km` × 0.50, 10.00) EGP; total = price × seats. Any client-supplied price is ignored. 6. Begin a transaction. 7. Lock the requested seat rows (`SELECT … FOR UPDATE`) restricted to the journey's train; if any seat is not on that train → rollback, 400. 8. If any seat already has a live ticket on the journey → rollback, **409** listing the seat numbers. 9. Insert the booking with `status = pending` and `payment_status = paid` (credit_card, wallet) or `pending` (cash). 10. Insert one ticket per seat with `status = valid` and `price_paid` = price per seat. 11. Commit. A concurrent duplicate that passes step 8 is rejected by the unique key (C-05) and also returns 409. |
| **Output** | **201** with the created booking record; **400** validation / not bookable / foreign seat; **404** journey not found; **409** seat conflict. |
| **Price note** | Flat economy rate for all classes in this version (C-09, EV-09); rates are configurable (Appendix B). |
| **Acceptance** | One seat on a 208 km route is charged 104.00 EGP even if the request contains a different price. Two users booking the same seat concurrently: exactly one 201, one 409. 11 seats → 400. A past or cancelled journey → 400. |

### FR-10: Booking History & Tracking

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-10, UO-09 |
| **Actor / Access** | Passenger (and above) · Authenticated, own bookings only · `GET /api/bookings/history/user` |
| **Input** | Session user |
| **Processing** | Select all bookings of the session user, one row per booking, joining tickets, seats, journey, train, route and stations; newest first. |
| **Output** | **200** array: `booking_id`, `booking_date`, `total_amount`, `payment_status`, `payment_method`, `status`, `journey_id`, `journey_status`, `departure_date_time`, `arrival_date_time`, `train_number`, `train_type`, `route_name`, `origin`, `destination`, `seat_count`, `valid_tickets`, `seats`; for live bookings of upcoming scheduled journeys also `expected_delay_minutes` and `delay_source` (FR-23). |
| **Trip notices** *(v1.5)* | Each upcoming booking card shows the expected delay (amber with "allow extra time" from 18 minutes) or "This journey was cancelled by the operator". A bell in the top bar marks upcoming trips that are cancelled or expect at least 18 minutes of delay and lists them in a small panel. |
| **Derived status** | Stored booking status is only `pending` or `cancelled`. The UI shows **Cancelled** if `status = cancelled` (or payment cancelled/refunded), otherwise **Upcoming** or **Completed** by comparing the departure time with the current time. Tabs: All / Upcoming / Completed / Cancelled. |
| **Acceptance** | A cancelled booking still appears under Cancelled with its seats listed (history is retained). |

### FR-11: Booking Cancellation

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-11, UO-10, UO-24 |
| **Actor / Access** | Passenger (own, upcoming) · Admin / Super Admin (any) · `PUT /api/bookings/:id/cancel` |
| **Input** | `booking_id` (URL), session user |
| **Processing** | 1. Load the booking. If it does not exist, or the requester is a passenger who does not own it → 404 (the same response, so IDs cannot be probed). 2. If already cancelled → 400. 3. If the requester is a passenger and the journey has already departed → 400 "Cannot cancel a completed journey". 4. In one transaction set the booking `status` and `payment_status` to `cancelled` and all its tickets to `cancelled` (their `active_flag` becomes NULL, releasing the seats). |
| **Output** | **200** "Booking cancelled successfully"; **400**; **404**. |
| **Constraints** | Atomic: the booking and all its tickets change together or not at all (NFR-R03). Cancelled tickets are kept, so the booking stays complete in history (NFR-R04). |
| **Acceptance** | After cancellation the seats are bookable again by another user and the original booking still lists them. A passenger cannot cancel another user's booking (404) or a past trip (400); an admin can. |

### FR-12: View Ticket Details

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-12, UO-11 |
| **Actor / Access** | Owner · Admin / Super Admin (any booking) · `GET /api/bookings/:id` (single ticket: `GET /api/tickets/:id`) |
| **Input** | `booking_id` (URL), session user |
| **Processing** | Return one row per seat of the booking with booking, passenger, seat, carriage, journey, train, route and station details. Passengers only match their own booking; otherwise 404. The SPA renders a printable ticket and a QR code that encodes the booking reference, journey, train, departure time and each valid seat as carriage-seat (for example `RAIL-EGYPT|booking:12|journey:377|train:RG-1902|departs:…|seats:C1-1A,C1-1B`). |
| **Output** | **200** array: `booking_id`, `booking_date`, `total_amount`, `payment_status`, `payment_method`, `status`, `full_name`, `ticket_id`, `passenger_name`, `price_paid`, `ticket_status`, `seat_number`, `carriage_number`, `class`, `journey_id`, `departure_date_time`, `arrival_date_time`, `train_number`, `train_type`, `route_name`, `origin`, `destination`. **404** if not found or not owned. |
| **Acceptance** | A multi-seat booking shows every passenger and seat. The Print button opens the browser print dialog showing only the ticket. |

### FR-13: Admin — Train Management

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-13, UO-18, UO-27 |
| **Actor / Access** | Admin: create, read, update, filter · Super Admin: also delete · `/api/trains` |
| **Operations** | List (`GET /`), counts by type/status (`GET /counts`), fleet capacity (`GET /capacity`), filter by type (`GET /type/:type`) or status (`GET /status/:status`), create (`POST /`), update (`PUT /:id`), delete (`DELETE /:id`, Super Admin). |
| **Input** | `train_number` (unique), `type` ∈ {`express`, `normal`}, `driver_name`, `status` ∈ {`active`, `maintenance`, `delayed`, `inactive`} (default `active`) |
| **Output** | 200/201 with the train; 400 invalid enum or missing field; 404 unknown train; **409** duplicate train number, or delete of a train that has journeys. |
| **Acceptance** | Admin delete → 403; Super Admin delete of a train without journeys → 200. |

### FR-14: Admin — Carriage Management

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-14, UO-19 |
| **Actor / Access** | Admin and Super Admin · `/api/carriages` |
| **Operations** | List, read, class counts, carriages of a train, capacity of a train, create, update (number and class; the train and capacity stay fixed because seats were generated from them), delete |
| **Input** | `train_id` (FK), `carriage_number` (unique per train), `class` ∈ {`economy`, `business`, `first`}, `capacity` (integer 1–500) |
| **Processing** | Create the carriage and its seats in one transaction: `capacity` seats numbered by row (`1A`, `1B`, `1C`, `1D`, `2A`, …), columns A and D are `window`, B and C are `aisle`. |
| **Constraints** | Deleting a carriage cascades to its seats; it is refused (409) while any ticket references one of its seats. Duplicate carriage number on the same train → 409. |
| **Acceptance** | A new carriage immediately shows a full seat map on journeys of its train. |

### FR-15: Admin — Station Management

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-15, UO-20 |
| **Actor / Access** | Read: Public (the guest home page lists stations) · Create/update/delete: Admin and Super Admin · `/api/stations` |
| **Input** | `station_name`, `city`, `state` (all required) |
| **Output** | 200/201 with the station; 404 unknown; **409** delete of a station used by a route. Station count per city: `GET /api/stations/report` (Admin). |
| **Acceptance** | A station used by a route cannot be deleted and the server answers 409, not 500. |

### FR-16: Admin — Route Management

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-16, UO-21 |
| **Actor / Access** | Read: Authenticated · Create/update/delete: Admin and Super Admin · `/api/routes` |
| **Input** | `route_name`, `origin_station_id` (FK), `destination_station_id` (FK), `distance_km` (> 0) |
| **Processing** | Reject equal origin and destination (400) and unknown stations (400). Update changes the name and distance only; the stations stay fixed because journeys and tickets refer to them. A new distance prices future bookings; sold tickets keep their price. |
| **Output** | 200/201 with the route; `GET /api/routes/details` includes station names and cities; **409** delete of a route used by journeys. |
| **Acceptance** | Route with origin = destination → 400. |

### FR-17: Admin — Journey Management

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-17, UO-22, UO-26 |
| **Actor / Access** | Admin: create and read · Super Admin: also update and delete · `/api/journeys` |
| **Create Input** | `train_id` (FK), `route_id` (FK), `departure_date_time`, `arrival_date_time`, `status` ∈ {`scheduled`, `active`, `completed`, `cancelled`} (default `scheduled`) |
| **Update Input** | Any of `departure_date_time`, `arrival_date_time`, `status` (partial update). The train and the route of an existing journey **cannot** be changed; to move a trip to another train or route, delete and recreate it. |
| **Validation** | Departure must be in the future (on update: only if the departure is changed). Arrival must be after departure (also enforced by a database CHECK). A train cannot run two non-cancelled journeys whose times overlap → 409; this is checked on create, on any change of times, and when a cancelled journey is set back to another status. |
| **Output** | 200/201 with the journey; 400 validation; 403 role; 404 unknown; **409** overlapping journey for the same train, or delete of a journey that has tickets. Reports: journey count per train (`GET /count`) and per route (`GET /reports`), Admin. |
| **Rationale** | Protects schedule integrity and prevents accidental changes to journeys that already have passenger reservations. Modifying schedules or operational status requires Super Admin privileges. |
| **Acceptance** | Admin `PUT`/`DELETE` → 403. Departure in the past or arrival before departure → 400. Setting a journey to `cancelled` removes it from search results and blocks new bookings. |
| **Display** *(v1.5)* | A journey still `scheduled` after its departure time is shown as **Departed** in the admin list (a display label, not a stored status), and the list search matches that label. |
| **Completion** *(v1.6)* | Every 5 minutes, and when the server starts, journeys that are `scheduled` or `active` and whose arrival time has passed become `completed`; cancelled journeys are left as they are. Such journeys have no recorded actual arrival, so they do not count towards the delay history (FR-23). |

### FR-18: Admin — User Management

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-18, UO-23, UO-31 |
| **Actor / Access** | Admin and Super Admin · `/api/users` |
| **Operations** | List users (`GET /`), read one (`GET /:id`), booking/payment report (`GET /report`), delete (`DELETE /:id`). |
| **Processing (delete)** | 1. Unknown user → 404. 2. Deleting oneself here → 400 (use FR-05). 3. Deleting an `admin` or `super_admin` account requires the Super Admin role → otherwise 403. 4. Delete the user and their bookings in one transaction. |
| **Output** | User data never includes the password hash or OTP fields. |
| **Acceptance** | Admin deleting a passenger → 200; Admin deleting another admin → 403; Super Admin deleting an admin → 200. |

### FR-19: Admin — Dashboard & Reporting

| Field | Description |
|-------|-------------|
| **Priority / Source** | Should · SF-20, UO-17 |
| **Actor / Access** | Admin and Super Admin · `/admin/dashboard` |
| **Display** | Total trains with type/status breakdown (`GET /api/trains/counts`), fleet passenger capacity (`GET /api/trains/capacity`), total journeys, registered users, bookings, and the journey report grouped by route (`GET /api/journeys/reports`). Each total has a one-line breakdown *(v1.5)*: trains by status, journeys by status, bookings by payment status, users by role. The **+** button opens an *Add new* menu (train, carriage, station, route, journey). |
| **Acceptance** | Numbers match the corresponding admin list pages. |

### FR-20: Role-Based Access Control

| Capability | Guest | Passenger | Admin | Super Admin |
|---|:-:|:-:|:-:|:-:|
| View home page, station list | ✓ | ✓ | ✓ | ✓ |
| Register, log in, reset forgotten password | ✓ | — | — | — |
| Search & filter journeys, view seats | — | ✓ | ✓ | ✓ |
| Book seats, view own tickets | — | ✓ | ✓ | ✓ |
| View own bookings, cancel own upcoming bookings | — | ✓ | ✓ | ✓ |
| Profile, password, OTP, delete own account, logout | — | ✓ | ✓ | ✓ |
| Smart route planner, delay heatmap | — | ✓ | ✓ | ✓ |
| View all bookings and users; cancel any booking; delete passenger accounts | — | — | ✓ | ✓ |
| Create / read / update trains, fleet reports | — | — | ✓ | ✓ |
| Create / update / delete carriages and routes; create / update / delete stations; create journeys | — | — | ✓ | ✓ |
| Dashboard | — | — | ✓ | ✓ |
| Delete trains | — | — | — | ✓ |
| Update / delete journeys | — | — | — | ✓ |
| Delete admin accounts | — | — | — | ✓ |

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-21 |
| **Processing** | Backend: `protect` (valid JWT and existing user) and `adminOnly` / `superAdminOnly` middleware on each route (NFR-S04). Frontend: `ProtectedRoute` and `AdminRoute` guards, and role-dependent buttons, mirror the backend rules for usability only — the backend is authoritative. |
| **Acceptance** | Without a session every non-public endpoint returns 401; a passenger calling an admin endpoint gets 403; an admin calling a Super Admin endpoint gets 403. |

> [!IMPORTANT]
> Guests (unauthenticated users) **cannot** search for journeys or view seat availability. All search and booking endpoints require authentication.

### FR-21: Password Reset *(added v1.4)*

| Field | Description |
|-------|-------------|
| **Priority / Source** | Should · SF-23, UO-28 |
| **Actor / Access** | Guest · Public · auth rate limit · pages `/forgot-password`, `/reset-password` |
| **Request Input** | `POST /api/auth/forgot-password` with `email` |
| **Request Processing** | If an account exists for the normalised email, store a new 6-digit reset code valid for **10 minutes** in its own columns (`ResetCode`, separate from the verification OTP, so a reset never cancels a pending verification) and email a link `<FRONTEND_URL>/reset-password?email=…&code=…`. The response is identical whether or not the account exists. |
| **Reset Input** | `POST /api/auth/reset-password` with `email`, `code`, `new_password` |
| **Reset Processing** | 1. Validate new password strength (NFR-S06). 2. The code must match the stored code and be unexpired, else 400 "Invalid or expired reset code" and the stored code is cleared (one attempt per code; request a new one). 3. Store the new bcrypt hash and clear the code (single use). |
| **Output** | **200** generic confirmation / "Password reset successfully…"; **400**; **429**. |
| **Acceptance** | Unknown and known emails receive the same response. A valid code resets the password once; reusing it or using it after 10 minutes → 400. |

### FR-22: Smart Route Recommendation *(added v1.4, extension)*

| Field | Description |
|-------|-------------|
| **Priority / Source** | Could · SF-24, UO-29 |
| **Actor / Access** | Passenger (and above) · Authenticated · route-planner rate limit · `GET /api/routes/recommend` · page `/smart-route` |
| **Input** | `from`, `to` (station ID, city or station name; required); `date` `YYYY-MM-DD` (optional, not in the past); `priority` ∈ {`fastest`, `cheapest`, `safest`} (default `fastest`); optional custom weights `time`, `price`, `delay`, `transfers` (non-negative numbers, not all zero); optional `excludeJourneyIds`, `excludeTrainIds` (comma-separated positive integers) for re-planning. |
| **Processing** | 1. Validate inputs (400 with a `code`: `MISSING_PARAMS`, `INVALID_WEIGHTS`, `INVALID_FILTER_IDS`, `INVALID_PRIORITY`, `UNKNOWN_STATION`, `SAME_STATION`, `INVALID_DATE`, `PAST_DATE`). 2. Load stations and candidate journeys: `scheduled`, future departure, train `active` or `delayed`, at least one free seat, not excluded. When `date` is given, the first train must depart on that date; connecting trains may run after midnight. 3. Obtain an expected delay for each candidate (FR-23). 4. Run one **McRAPTOR** search *(v1.6)*: journeys of at most **3 trains (2 transfers)**, each change waiting **15–240 minutes** at the same station and not going straight back; it keeps the Pareto set over duration, fare, expected delay and transfers. 5. Pick, for each priority (and for custom weights), the Pareto option with the lowest cost = time × minutes + price × EGP + delay × expected-delay minutes + transfer × transfers. Fixed weights: fastest (1.0, 0, 0.2, 15), cheapest (0.05, 1.0, 0, 5), safest (0.25, 0, 2.5, 35). The lowest duration and fare in the set back the "no faster / no cheaper alternative" notes. 6. Price each leg with the FR-09 formula. The choice of algorithm is explained in §6.3. |
| **Output** | **200** `{ success, message, found, origin, destination, date, selectedPriority, delaySource, fallbackReason, recommendations: { fastest, cheapest, safest[, custom] }, alternatives, trace, meta }`. `alternatives` *(v1.6)* lists the Pareto set (up to 12 options, quickest first), each with `totals`, `segments` and `chosenFor` (the priorities that picked it). Each recommendation also has its weighted `cost` and `transfersDetail`; `meta` includes `algorithm` (`mcraptor`) and `paretoOptionCount`. Each found recommendation has `totals` (`total_time_minutes`, `total_price`, `expected_delay_minutes`, `transfers`), `segments` (train, stations, departure/arrival, wait before, price, available seats) and a data-driven `explanation`. No route → 200 with `found: false`. Full contract: [contracts.md](contracts.md). |
| **Booking** | "Book first leg" opens the seat map (FR-08/FR-09) of the first segment; other legs are booked separately (EV-11). Each leg shows its own price and free seats. |
| **Visualisation** *(v1.5)* | The page draws the network and the chosen route; **Search replay** steps through the search `trace` (play, step, speed): a Dijkstra search for the selected priority that takes the lowest-score train from a queue, adds the trains the passenger can change to and stops at the destination. It ends on the card's route, with the same best score as McRAPTOR *(v1.7)*. An **All best trade-offs** table *(v1.6)* lists the Pareto set, including options no preset picked. **Live re-plan** marks a leg as missed or a train as cancelled and asks again with `excludeJourneyIds` / `excludeTrainIds`, showing the old and new route. A **model information** panel shows the AI model's MAE, RMSE, R² and feature importances (`GET /api/ai/model-info`), and the heatmap has an hour slider (0–23). |
| **Acceptance** | Cairo → Alexandria returns a direct trip priced at distance × 0.50. A pair without a direct train returns a connecting trip whose wait is ≥ 15 minutes. With the AI service stopped the endpoint still returns 200 with `delaySource = historical_average`. |

### FR-23: Delay Prediction & Delay Heatmap *(added v1.4, extension)*

| Field | Description |
|-------|-------------|
| **Priority / Source** | Could · SF-25, UO-30 |
| **Actor / Access** | Passenger (and above) · Authenticated · route-planner rate limit |
| **Prediction (internal)** | Features per journey: `route_id`, origin/destination city, `distance_km`, departure hour, weekday, month, weekend flag (Fri/Sat), Egyptian public-holiday flag, `train_type`. 1. Use a cached value if younger than 60 s. 2. Otherwise call the AI Delay Service `POST /predict-delay/batch` (RandomForest regressor) with a 1.5 s timeout. 3. On timeout, error or absence of the service, use the average `delay_minutes` of completed journeys with a recorded actual arrival on the same route in the same rush/off-peak bucket (rush = 07–09 and 16–19 h), else the route average, else 0, and report `delaySource = historical_average` with a `fallbackReason`. |
| **Heatmap** | `GET /api/routes/delay-heatmap` with optional `hour=0..23` (default: the current hour) and optional `date=YYYY-MM-DD` or `month=1..12` → for every route: expected delay in minutes and severity (`low` < 18, `medium` 18–29, `high` ≥ 30), plus `delaySource`. Invalid hour/date/month → 400 (`INVALID_HOUR`, `INVALID_DATE`, `INVALID_MONTH`). |
| **AI status** | `GET /api/ai/status` and `GET /api/ai/model-info` report availability and model metrics; they return 200 with a fallback payload when the service is down. |
| **Acceptance** | Heatmap for `hour=8` lists every route with a severity. Stopping the AI container changes `delaySource` to `historical_average` without any 5xx. |

### FR-24: Admin — Booking Oversight *(added v1.4)*

| Field | Description |
|-------|-------------|
| **Priority / Source** | Must · SF-19, UO-24 |
| **Actor / Access** | Admin and Super Admin · page `/admin/bookings` |
| **Operations** | List every booking system-wide (`GET /api/bookings/history`) with customer name and email, journey, train, seats, amount, payment method and status; search by name, email, booking ID or train; filter by payment status and method; open a booking's tickets (`GET /api/bookings/:id`); cancel any booking (FR-11). API-only corrections: update a booking's amount and payment fields (`PUT /api/bookings/:id`), delete a booking (`DELETE /api/bookings/:id`), list/update/delete tickets (`/api/tickets`). Changing one ticket's status runs in one transaction with its booking: cancelling takes the ticket's price off `total_amount` and cancels the booking once no valid ticket is left; revalidating adds the price back and is refused for a cancelled booking. |
| **Output** | The same booking rows as FR-10 (they include `user_id`, `full_name`, `email`), without the per-booking expected delay. |
| **Acceptance** | Admin sees bookings of all users; a passenger calling `GET /api/bookings/history` gets 403. Admin cancellation of a past booking succeeds. |


### FR-25: Journey Assistant *(added v1.5, extension)*

| Field | Description |
|-------|-------------|
| **Priority / Source** | Could · SF-26, UO-32 |
| **Actor / Access** | Passenger (and above) · Authenticated · chat rate limit · `POST /api/chat` · chat button on every signed-in page |
| **Input** | `message`: non-empty string, at most 500 characters. The user is taken from the session, never from the body. |
| **Processing** | 1. Validate the message (400). 2. Recognise the intent with fixed rules: station names and cities, dates (`today`, `tomorrow`, weekdays, `YYYY-MM-DD`) and hours. 3. Run one tool: route recommendations and route explanations (FR-22), direct versus connecting trips, next departures between two cities, the delay outlook (FR-23), the station list, the user's own bookings, booking status and trip delays (FR-10), help; admins also get a system overview. Every tool is read-only: the assistant never changes data. 4. Follow-up questions reuse the stations and date of the previous one. 5. A planner refusal (for example a past date) is returned as the reply. |
| **Output** | **200** `{ engine: "rules", intent, tool, reply, links, suggestions }`; **400** invalid message; **429** more than 30 messages per minute. Links open the matching page, such as `/smart-route?from=…&to=…&date=…`. |
| **Acceptance** | "routes from Cairo to Aswan tomorrow" answers with the fastest, cheapest and safest options; "show my bookings" lists only the caller's bookings; asking about another user's booking number answers that it cannot be found. Unit tests: `backend/tests/chatbot.test.js`. |

---

## 8. Interface Requirements

### 8.1 User Interfaces

| Screen | Route | Description |
|--------|-------|-------------|
| **Home Page** | `/` | Hero section, overview of services and a search form (origin, destination, date) leading to the search page; logged-in users also see upcoming journeys |
| **Login / Register** | `/login`, `/register` | Forms with inline validation and a live password-rule checklist; login offers one-click demo buttons (Passenger, Admin) using the seeded accounts |
| **Forgot / Reset Password** | `/forgot-password`, `/reset-password` | Request a reset email; set a new password from the emailed link (FR-21) |
| **Search Results** | `/trains/search` | Journey cards: train type badge, origin → destination, departure/arrival times, duration, estimated price, Book Now. Sidebar filters: train type, seat class, departure slot (Night/Morning/Afternoon/Evening), maximum price; sort selector; pagination, 5 per page |
| **Journey Details / Seat Map** | `/journeys/:id` | Carriage tabs on top. Seat grid: columns A/B on the left, aisle in the centre, columns C/D on the right. Legend: green = available, amber = selected, red with X = booked. Side panel with selected seats (max 10), price breakdown and Proceed to Book |
| **Booking Flow (4-step wizard)** | `/booking/:id` | Step 1 Route summary. Step 2 Passenger details (name + 14-digit national ID per seat). Step 3 Payment method (credit card form, wallet, cash). Step 4 Confirmation |
| **My Bookings** | `/my-bookings` | Filter tabs by derived status (All / Upcoming / Completed / Cancelled). Booking cards with status badge, route, date/time, seats, expected delay or operator cancellation (upcoming only) and Cancel (upcoming only) / View Details |
| **Ticket Page** | `/my-bookings/:id` | Printable ticket: train, route, date, times, passengers and seats, booking ID, total paid, payment status badge, QR code, and a Print button (browser print dialog) |
| **Profile Page** | `/profile` | Editable personal information, email verification (send/enter OTP), password change (current/new), delete account with confirmation |
| **Smart Route** | `/smart-route` | Origin/destination station pickers, date, priority (Fastest / Cheapest / Safest) or custom weight sliders; one card per priority with legs, waits, price, expected delay and explanation; Book first leg; delay heatmap with an hour slider; network map with search replay, live re-plan and model information (FR-22, FR-23) |
| **Journey Assistant** | chat button (all signed-in pages) | Chat window with suggested questions, answers with links to the matching pages (FR-25) |
| **Trip Notifications** | bell in the top bar | Upcoming trips that are cancelled or expect a delay of 18 minutes or more (FR-10) |
| **Admin Dashboard** | `/admin/dashboard` | Statistic cards: trains, journeys, users, bookings, each with a breakdown line; *Add new* menu; fleet capacity. Journey reports table grouped by route |
| **Admin Management Pages** | `/admin/trains`, `/admin/carriages`, `/admin/stations`, `/admin/routes`, `/admin/journeys`, `/admin/users` | Tables with search and create/edit/delete dialogs (Carriages: number and class; Routes: name and distance). On Journeys, Edit/Delete are visible to Super Admin only (Admin has Add and View). On Trains, Delete is Super Admin only. On Users, delete of admin accounts is Super Admin only |
| **Admin Bookings** | `/admin/bookings` | All bookings with search and payment status/method filters, ticket detail modal and Cancel (FR-24) |
| **Error Displays** | `/access-denied`, `*` | Toast notifications (green success, red error) with the server's message; Access Denied page (HTTP 403); Not Found page (HTTP 404); session-expired redirect to login on 401 |

**UI Standards:**
- Dark navy theme with glass-morphism effects on all screens
- Accent colours: Cyan (#00E5FF) for interactive elements, Amber (#F59E0B) for pricing, Green (#4ADE80) for success, Red (#EF4444) for errors
- Responsive layout for desktop and tablet viewports
- Smooth page transitions using Framer Motion animations

### 8.2 Software Interfaces

| Software Component | Interface Description |
|--------------------|----------------------|
| **MySQL 8 Database** | Accessed through the `mysql2/promise` driver with a pool of 10 connections. All queries are parameterised; multi-step writes use transactions |
| **Brevo Email API** | `POST https://api.brevo.com/v3/smtp/email` with an API key, for OTP, welcome, password-reset and account-deleted emails; skipped when `BREVO_API_KEY`/`SMTP_SENDER` are not set |
| **AI Delay Service (optional)** | Python FastAPI service: `POST /predict-delay/batch` (`{ items: [features] }` → `{ predictions: [{ predicted_delay_minutes }] }`), `POST /predict-delay`, `GET /health`, `GET /model-info`. Base URL from `AI_SERVICE_URL`, timeout `AI_TIMEOUT_MS` (1500 ms) |
| **Backend libraries** | Express 5, `jsonwebtoken` (JWT HS256), `bcryptjs` (cost 10), `helmet` (security headers), `express-rate-limit`, `cors`, `cookie-parser`, `validator` (email and password rules) |
| **Frontend libraries** | React 18, React Router v6 (client-side routing), zustand (session store), axios (HTTP with credentials), Tailwind CSS, Framer Motion, react-hot-toast, `qrcode.react` |
| **Runtime / Deployment** | Docker Compose: `rail-mysql` (mysql:8), `rail-backend` (node:20-alpine), `rail-frontend` (nginx:alpine serving the Vite build), `rail-ai` (python:3.12-slim, profile `ai`) |

### 8.3 Communication Interfaces

| Aspect | Specification |
|--------|--------------|
| **Protocol** | HTTP (development), HTTPS (production) |
| **API Base URL** | `http://localhost:5000/api` (backend container); `http://localhost:5173/api` through the nginx proxy (what the SPA uses in Docker). A locally run backend without `PORT` listens on 4000 |
| **Data Format** | JSON (`Content-Type: application/json`) |
| **Response Envelope** | Success: `{ "success": true, "message": string, "data": any }`. Error: `{ "success": false, "message": string }`. Exception: route-planner and AI endpoints return their fields at top level next to `success` and `message`, and errors carry a machine-readable `code` |
| **HTTP Status Codes** | 200, 201, 400, 401, 403, 404, 409, 429, 500 (generic message only), 503 (health check with database down) |
| **Authentication** | JWT in an HTTP-only, SameSite=Strict cookie named `accessToken` (Secure in production and in the Docker setup; `COOKIE_SECURE` overrides it). `Authorization: Bearer <token>` is also accepted for API clients |
| **CORS** | Only origins listed in `CORS_ORIGIN` (default `http://localhost:5173`), with credentials |
| **Rate-limit headers** | Standard `RateLimit-*` headers; 429 with an envelope message when exceeded |
| **Health check** | `GET /api/health` → 200 when the database answers, 503 otherwise |
| **Email Protocol** | Brevo HTTP API (replaces SMTP for reliability) |
| **Character Encoding** | UTF-8 (utf8mb4 in the database, full Unicode including Arabic) |

---

## 9. Non-Functional Requirements

Requirements marked *(added v1.4)* were derived from behaviour that the delivered code implements and that is now part of the specification.

### 9.1 Performance Requirements

| ID | Requirement |
|----|-------------|
| NFR-P01 | The seat availability API shall respond within 2 seconds for journeys with up to 500 seats |
| NFR-P02 | The booking creation transaction shall complete within 3 seconds under normal load |
| NFR-P03 | The search results page shall render within 2 seconds after receiving API data; filtering, sorting and paging shall not issue further requests |
| NFR-P04 | The system shall support at least 10 concurrent active booking sessions without response degradation or locking deadlocks |
| NFR-P05 | A route recommendation shall never wait more than 1.5 seconds for the AI Delay Service; delay predictions are cached for 60 seconds *(added v1.4)* |
| NFR-P06 | The route search, from the loaded journey rows to all recommendations, shall take at most 100 ms (median) on a network of 2,500 stations and about 88,000 trips; measured: 57 ms on 87,648 trips (§6.3) *(added v1.6)* |

### 9.2 Security Requirements

Details of each control and its threat are in [SECURITY.md](SECURITY.md).

| ID | Requirement |
|----|-------------|
| NFR-S01 | Passwords shall be stored as bcrypt hashes (cost factor at least 10); plaintext passwords shall never be stored or logged |
| NFR-S02 | JWT access tokens shall be stored in HTTP-only, SameSite=Strict cookies to prevent XSS-based token theft |
| NFR-S03 | All database queries shall use parameterised (prepared) statements to prevent SQL injection |
| NFR-S04 | Role-based middleware shall be enforced at route level for all admin endpoints before any controller logic executes |
| NFR-S05 | Ticket prices shall be computed exclusively on the server; any client-supplied price values shall be ignored |
| NFR-S06 | The password validator shall require at least 8 characters with an uppercase letter, a lowercase letter, a number and a symbol (registration, change and reset) |
| NFR-S07 | Error responses shall not expose internal details (stack traces, SQL errors) to the client; unexpected errors return a generic 500 message and are logged server-side |
| NFR-S08 | Requests shall be rate-limited per client IP: 1000 requests / 15 min overall; 20 requests / hour for register, login, OTP and password-reset endpoints; 600 requests / 15 min for route-planner and AI endpoints; 30 messages / minute per user for the journey assistant, which is not counted in the overall limit. Excess requests receive 429 *(added v1.4, chat limit v1.5)* |
| NFR-S09 | HTTP security headers shall be set on every response by `helmet` (e.g. Content-Security-Policy, X-Content-Type-Options, frame protection) *(added v1.4)* |
| NFR-S10 | JWTs shall be verified with an explicit algorithm (HS256) and expire (default 30 minutes); the user is reloaded from the database on every request, so deleted accounts lose access immediately *(added v1.4)* |
| NFR-S11 | API responses shall never contain password hashes or OTP / reset codes *(added v1.4)* |
| NFR-S12 | Resources owned by another user shall be answered with the same 404 as missing resources, and the password-reset request shall answer identically for known and unknown emails, so that IDs and accounts cannot be enumerated *(added v1.4)* |
| NFR-S13 | Cross-origin requests shall be accepted only from configured origins (`CORS_ORIGIN`) *(added v1.4)* |
| NFR-S14 | OTP and reset codes shall be generated with a cryptographically secure random generator, expire (3 min / 10 min) and be invalidated by the first wrong attempt *(added v1.4, one attempt v1.6)* |

### 9.3 Reliability Requirements

| ID | Requirement |
|----|-------------|
| NFR-R01 | Booking creation shall use database transactions; a failure at any step shall cause a full rollback, leaving no partial data |
| NFR-R02 | The database shall enforce `UNIQUE (seat_id, journey_id, active_flag)` on `ticket`, with `active_flag = NULL` for cancelled tickets, so that at most one live ticket exists per seat and journey at the data layer even under concurrent requests |
| NFR-R03 | Booking cancellation shall atomically update the booking and all its tickets within a single transaction |
| NFR-R04 | Cancelling a booking shall not delete or reassign its tickets: re-booking a released seat creates a new ticket, and the cancelled booking keeps its full history *(added v1.4)* |
| NFR-R05 | Failure of an optional dependency shall not fail the user's request: email failures are logged only (C-10); AI Delay Service failure falls back to historical averages (C-13) *(added v1.4)* |
| NFR-R06 | Referential integrity shall be enforced by foreign keys; deleting a record still in use (train with journeys, station with routes, route with journeys, carriage or journey with tickets) shall be refused with 409 *(added v1.4)* |

### 9.4 Availability and Deployability Requirements *(added v1.4)*

| ID | Requirement |
|----|-------------|
| NFR-A01 | The complete system shall start with one command (`docker compose up --build`), creating the schema, applying migrations and loading demo data on first start |
| NFR-A02 | Containers shall restart automatically after a failure (`restart: unless-stopped`); the backend shall wait for a healthy database (MySQL health check) and keep running if the database is temporarily unavailable |
| NFR-A03 | The backend shall expose `GET /api/health` reporting database connectivity (200 / 503) for monitoring |

### 9.5 Usability Requirements

| ID | Requirement |
|----|-------------|
| NFR-U01 | A new user shall be able to complete registration within 2 minutes |
| NFR-U02 | A registered user shall be able to search for and complete a seat booking within 5 minutes |
| NFR-U03 | Error messages shall be descriptive enough for the user to understand what went wrong and how to correct it; the UI shows the server's message |
| NFR-U04 | Booked seats shall be visually distinct (red with X icon) from available (green) and selected (amber) seats |

### 9.6 Maintainability Requirements

| ID | Requirement |
|----|-------------|
| NFR-M01 | Backend code shall be organised in three layers: Routes, Controllers, Repositories (plus Services for route planning) |
| NFR-M02 | Schema changes shall be applied through versioned, re-runnable migration scripts (no ad-hoc manual changes) |
| NFR-M03 | Environment-specific configuration (database credentials, JWT secret, API keys, pricing rates, AI URL) shall live in environment variables, never in source code |
| NFR-M04 | Every API response shall follow a consistent JSON structure with a `success` boolean and a `message` string, data under `data` (Section 8.3) |
| NFR-M05 | The backend shall have automated tests runnable with `npm test` (unit tests for the validators, one-time codes, pricing, booking rules, route planner and journey assistant), an HTTP integration suite for the main API flows, and a browser end-to-end suite for the main user flows (`e2e/`) *(added v1.4, extended v1.7)* |

### 9.7 Portability Requirements

| ID | Requirement |
|----|-------------|
| NFR-PO01 | The web application shall work correctly on the latest versions of Chrome, Firefox and Microsoft Edge |
| NFR-PO02 | The backend shall run on any operating system with Node.js 18+ and MySQL 8+ installed (the Docker image uses Node.js 20) |
| NFR-PO03 | The system shall run on any host with Docker and Docker Compose, without other local installations *(added v1.4)* |

---

## 10. System Models and Diagrams

All diagrams are maintained as Mermaid and PlantUML sources (kept with the project files); the rendered PNG images are in `diagrams/`. They were checked against the delivered code (routes, controllers, repositories, `schema.sql`, `docker-compose.yml`).

### 10.1 Use Case Diagrams

Standard UML notation: stick-figure actors, oval use cases inside the system boundary, solid lines (no arrowheads) for associations,
hollow-headed arrows for actor generalisation, dashed arrows for «include» and «extend». The system is also shown in two
diagrams, one per user group, so each stays readable, preceded by an overview of the complete system.

**Overview — complete system (all actors)**

![Use case diagram — complete system](diagrams/use-case-overview.png)

*Source: `diagrams/use-case-overview.puml` (PlantUML, kept with the project files)*

**Diagram 1 — Guest and Passenger**

![Use case diagram — Guest and Passenger](diagrams/use-case-passenger.png)

*Source: `diagrams/use-case-passenger.puml` (PlantUML, kept with the project files)*

**Diagram 2 — Admin and Super Admin**

![Use case diagram — Admin and Super Admin](diagrams/use-case-admin.png)

*Source: `diagrams/use-case-admin.puml` (PlantUML, kept with the project files)*

**Relationships and rationale:**
- **Actor generalisation:** a Passenger is a Guest who has logged in; Admin specialises Passenger and Super Admin specialises Admin, so each actor inherits every use case of the actor it specialises (SRS §5.1). Diagram 2 therefore only shows the use cases that are new for administrators.
- **«include» (always performed):** *Book Seats* includes *View Seat Availability* (seats are chosen on the seat map) and *Make Payment* (every booking records a payment method). *Plan Smart Route*, *View Delay Heatmap* and *View Trip Notifications* include *Predict Delays*.
- **«extend» (optional, at the user's choice):** *Filter Search Results* extends *Search Journeys*; *Cancel Booking* and *View / Print Ticket* extend *View Booking History*; *Reset Forgotten Password* extends *Log In*; *Replay Route Search* and *Re-plan Around Missed Leg* extend *Plan Smart Route*; *Cancel Any Booking* and *Correct Ticket Status* extend *Oversee All Bookings*.
- **Journey assistant:** *Ask Journey Assistant* is a passenger use case (so administrators inherit it). It only reads data, so it has no «include» to booking or cancelling.
- **Privilege partitioning:** *Create Journey* is available to Admin; *Update / Delete Journey*, *Delete Train* and *Delete Admin Account* are Super Admin only. Passengers cancel only their own upcoming bookings; administrators can cancel any booking.
- **Secondary actors:** the *Email Service (Brevo)* delivers verification, password-reset, welcome and account-deletion emails; the *AI Delay Prediction Service* supplies delay predictions. Both are optional — the system keeps working without them (historical delays are used instead).

### 10.2 Class Diagram

A class diagram is a UML **structure** diagram. It shows the system's classes and interfaces, their features (attributes and methods), constraints, and the relationships between them (associations, generalizations and dependencies).

![Class diagram — Rail Egypt](diagrams/class-diagram.png)

*Source: `diagrams/class-diagram.puml` (PlantUML, kept with the project files)*

**Notation used (standard UML):**

| Element | Symbol | Where it is used |
|---------|--------|------------------|
| Class | Box with three compartments: name / attributes / methods | Every class; abstract class names are in *italics* (`User`) |
| Visibility | `-` private, `+` public | Attributes are private (encapsulation); methods are public. `paretoSearch` is a private helper |
| Derived attribute | `/name` | `/fullName` is computed from first and last name |
| Interface | «interface», italic name | `EmailService`, `DelayPredictor` |
| Enumeration | «enumeration» | `TrainType`, `TrainStatus`, `CarriageClass`, `SeatType`, `JourneyStatus`, `BookingStatus`, `PaymentMethod`, `PaymentStatus`, `TicketStatus` |
| Generalization | Solid line, hollow triangle | `Passenger`, `Admin` and `SuperAdmin` (same hierarchy as the use case actors in §10.1) |
| Realization | Dashed line, hollow triangle | `BrevoEmailService` implements `EmailService`; `AiModelPredictor` and `HistoricalAveragePredictor` implement `DelayPredictor` |
| Association | Solid line, name, reading direction ▸, multiplicity at both ends | e.g. Passenger `1` — makes ▸ — `0..*` Booking |
| Composition | Filled diamond on the whole | The part cannot exist without the whole: Booking ◆ Ticket / Payment, Train ◆ Carriage, Carriage ◆ Seat, User ◆ Address, JourneyAssistant ◆ ChatSession |
| Dependency | Dashed arrow «use» | A class uses another only within one operation, e.g. Booking uses `PricingPolicy`, RoutePlanner uses `DelayPredictor`, JourneyAssistant uses `RoutePlanner` and `Booking` |
| Constraint | `{…}` in braces or in a note | `{unique}`, `{14 digits}`, `{1..500}`, `{origin ≠ destination}`, `{arrivalDateTime > departureDateTime}` |

**Multiplicities and why:**
- A Passenger makes `0..*` Bookings, and each Booking belongs to exactly `1` Passenger.
- A Booking contains `1..10` Tickets (C-12: at most 10 seats per booking) and exactly `1` Payment.
- A Ticket is for exactly `1` Seat on exactly `1` JourneyInstance. A Seat or a JourneyInstance can appear on `0..*` Tickets over time, but a seat holds at most one *valid* ticket per journey (the unique index from migration 005).
- A Train has `0..*` Carriages, so a new train may start empty. A Carriage contains `1..500` Seats, because seats are generated from its capacity.
- A JourneyInstance is operated by `1` Train and follows `1` Route; a Train or Route can serve `0..*` journeys.
- A Route has exactly `1` origin Station and `1` destination Station. These are two separate associations, each with its own role name.
- The JourneyAssistant keeps `0..*` ChatSessions, one per user (`0..1` per User): each remembers the last stations and date for 30 minutes so a follow-up question can leave them out.

**How the design maps to the code:**
- The `User` hierarchy is stored in one `users` table, and the `role` column (`passenger` / `admin` / `super_admin`) picks the subclass (single-table inheritance). Admin specialises Passenger because administrators can also do everything a passenger can.
- The `Address` and `Payment` parts are stored as columns of `users` and `booking`. They are drawn as separate classes because each is a separate concept with its own behaviour.
- `AiModelPredictor` calls the Python AI service. When that service is unavailable or times out, it falls back to `HistoricalAveragePredictor` (SQL average of past delays) — `backend/src/services/aiDelay.service.js`.
- `PricingPolicy` is `backend/src/config/pricing.js`; `RoutePlanner` is `backend/src/services/routePlanner.service.js` with the McRAPTOR Pareto search in `services/routing/` (§6.3); `EmailService` is `backend/src/utils/emails.js` (Brevo); `JourneyAssistant` is `backend/src/services/chatbot/` (its sessions are kept in memory, not in the database).
- The methods on the entity classes are carried out by the controllers of the application tier (Section 6.1) (for example, `Booking.cancel()` → `PUT /api/bookings/:id/cancel`).

### 10.3 Scenarios and Sequence Diagrams

A **scenario** is one path through a use case. Each scenario below is written as steps and then drawn as a **sequence diagram**. In each diagram, the actor (stick figure) uses a page (boundary), the page calls a controller (control), and the controller reads or changes stored data (entity). Solid arrows are messages, dashed arrows are replies, and boxes labelled `alt`, `opt` or `loop` show conditions:

- `alt [condition]` — only one of the branches happens (if / else).
- `opt [condition]` — the steps happen only if the condition is true.
- `loop [condition]` — the steps repeat.

#### Scenario 1 — Register

| | |
|---|---|
| **Actor** | Guest |
| **Main flow** | The guest fills in the registration form. The system checks that the email and national ID are not used, creates the account, emails a verification code and opens the home page. |
| **Alternative flow** | The email or national ID is already registered: an error is shown. |
| **Postcondition** | The account exists and the guest is logged in. |

![Sequence diagram — Register](diagrams/sequence/sd-1-register.png)

#### Scenario 2 — Log In

| | |
|---|---|
| **Actor** | Passenger or Admin |
| **Main flow** | The user enters email and password. The system checks them and logs the user in. Passengers see the home page; admins see the admin dashboard. |
| **Alternative flow** | Wrong email or password: the error "invalid email or password" is shown. |
| **Postcondition** | The user is logged in. |

![Sequence diagram — Log In](diagrams/sequence/sd-2-login.png)

#### Scenario 3 — Search Journeys

| | |
|---|---|
| **Actor** | Passenger |
| **Main flow** | The passenger enters origin, destination and date. The system shows the scheduled journeys. The passenger can filter them by train type, class, time and price. |
| **Alternative flow** | No journeys match: a "no journeys found" message is shown. |
| **Postcondition** | The passenger can choose a journey to book. |

![Sequence diagram — Search Journeys](diagrams/sequence/sd-3-search.png)

#### Scenario 4 — Book Seats

| | |
|---|---|
| **Actor** | Passenger |
| **Precondition** | The passenger has chosen a journey. |
| **Main flow** | On the journey details page the passenger selects up to 10 seats, then enters the passenger details and a payment method on the booking page, and confirms. The system checks the journey is open, calculates the price, saves the booking with one ticket per seat and shows the confirmation. |
| **Alternative flows** | Invalid input (no seats, more than 10, a badly formed national ID): an error is shown. The journey is closed, the train is out of service, or a seat is not on this train: an error is shown. A seat was taken by someone else in the meantime: the passenger is asked to choose other seats. |
| **Postcondition** | The booking and its tickets are saved, and the seats are no longer available. |

![Sequence diagram — Book Seats](diagrams/sequence/sd-4-book.png)

#### Scenario 5 — Cancel Booking

| | |
|---|---|
| **Actor** | Passenger |
| **Main flow** | The passenger clicks *Cancel* on a booking and confirms. The system cancels the booking and its tickets and shows the updated list. |
| **Alternative flow** | The booking does not exist or is not theirs, is already cancelled, or the journey has departed: an error is shown. |
| **Postcondition** | The booking is cancelled and its seats can be booked again. |

![Sequence diagram — Cancel Booking](diagrams/sequence/sd-5-cancel.png)

#### Scenario 6 — Admin Creates a Journey

| | |
|---|---|
| **Actor** | Admin |
| **Main flow** | The admin chooses a train and a route and enters departure and arrival times. The system checks the times and checks that the train is free, then creates the journey. |
| **Alternative flows** | The times are invalid, or the train or route does not exist: an error is shown. The train already has a journey at that time: an error is shown. |
| **Postcondition** | The new journey appears in passenger search. |

![Sequence diagram — Admin Creates a Journey](diagrams/sequence/sd-6-create-journey.png)

#### Scenario 7 — Ask the Journey Assistant

| | |
|---|---|
| **Actor** | Passenger |
| **Main flow** | The passenger types a question, for example "routes from Cairo to Aswan tomorrow". The assistant works out what is asked, gets the answer from the route planner or from the passenger's own bookings, and replies with links to the matching pages. |
| **Alternative flow** | The message is empty or longer than 500 characters: an error is shown. |
| **Postcondition** | Nothing in the system changes; the assistant only reads data. |

![Sequence diagram — Ask the Journey Assistant](diagrams/sequence/sd-7-ask-assistant.png)

*Sources: `diagrams/sequence/*.puml` (PlantUML, kept with the project files).*

---

## 11. Verification and Testing *(added v1.7)*

This section summarises how the requirements in Sections 7 and 9 were verified. The full testing documents are in [testing/](testing/README.md):

- the test plan;
- every test case with its result;
- the traceability matrix;
- the defect log;
- the test summary report;
- the security test report;
- the white-box testing report;
- the UAT checklist;
- run logs, screenshots and coverage reports.

### 11.1 Test Levels and Techniques

| Level | What it checks | Tool | Cases |
|---|---|---|---|
| Unit | One module alone, with no database: validators, one-time codes, pricing, booking rules, error handling, route planner, journey assistant; white-box tests from control-flow graphs (§11.4) | `node:test` (`backend/tests`), c8 | 113 |
| Integration | HTTP route → middleware → controller → repository → MySQL, on the seeded database | `node:test` + `fetch` | 9 |
| System (E2E) | The main flows in a real browser: register → sign in → search → book → ticket QR → cancel; admin adds a journey; a passenger is refused the admin panel; search page speed (NFR-P03) | Playwright, Chromium (`e2e/`) | 9 |
| System (security) | One attack per security control, grouped by the OWASP Top 10 (2021): SQL injection, forged tokens, access to other users' data, admin actions without the role, client-set prices, brute force, headers, error leakage. Also a scan of the web front end and an audit of third-party packages | `node:test` + `fetch` (`backend/tests/security*.test.js`), OWASP ZAP baseline scan, `npm audit` | 23 |
| System (performance) | NFR-P01, P02 and P04 against the running stack | Load script (`backend/benchmarks/nfr-load.js`) | 3 |
| Acceptance | Scenarios 1–7, the administration screens, e-mail flows, usability times, other browsers | UAT checklist, signed by team members | 17 items |

Test inputs were chosen with named black-box techniques, and the technique is written in each test's name:

- **Equivalence partitioning:** e.g. one invalid class per broken password rule.
- **Boundary value analysis:**
  - 0, 1, 10 and 11 seats per booking;
  - national IDs of 13, 14 and 15 digits;
  - a one-time code 1 ms before, at and after its expiry;
  - the 500-seat journey in NFR-P01.
- **Decision tables:**
  - booking allowed = journey status × departure time × train status;
  - cancellation allowed = booking state × requester × departure;
  - access = role × guard.
- **State transitions:** a journey becomes completed after arrival; a booking goes from confirmed to cancelled.
- **Back-to-back testing:** McRAPTOR against the reference Time-Expanded Dijkstra.

White-box testing (control-flow graphs, statement, branch and loop coverage, mocks) is described in §11.4; coverage was measured with c8. Static testing consisted of code review and two audits of the code against this SRS.

### 11.2 Results

| Measure | Result |
|---|---|
| Automated test cases | **157 run, 157 passed, 0 failed** (19 Dec 2026). One more white-box test (WB-P6) is ignored on purpose until EV-09 is built |
| Backend line / branch coverage, unit + integration + security | **88.8 % / 84.1 %**. Business-rule modules: 100 % lines under unit tests alone |
| Defects recorded | 32 (5 critical, 20 major, 7 minor), **all closed**. Each one names the test case that now guards it |
| Security testing | All 23 attack cases pass. The OWASP ZAP scan reports no failure. The backend has no known vulnerability in its production packages. Security testing found 6 of the 32 defects, among them a critical one: the Docker setup signed sessions with a secret that was public in the repository, so anyone could have forged an administrator's token. Remaining risks are listed in the [Security Test Report](testing/SECURITY_TEST_REPORT.md) |
| Requirements traced | 25 of 25 FRs have passing automated tests or a UAT item. 14 FRs are fully verified by automated tests, 6 partly, and 5 (administration screens) by UAT only |

**Measured performance** (Docker stack on one machine; 500-seat journey; ten concurrent passenger sessions):

| Requirement | Limit | Worst measured | Result |
|---|---|---|---|
| NFR-P01 Seat availability, up to 500 seats | 2 s | 85 ms (10 sessions at once) | Pass |
| NFR-P02 Booking transaction | 3 s | 10 ms | Pass |
| NFR-P03 Search results render after the data; no requests for filter, sort or paging | 2 s; 0 requests | 31 ms; 0 requests | Pass |
| NFR-P04 10 concurrent booking sessions, no degradation or deadlock | No 5xx; every request answered within NFR-P02 | 100 / 100 booked, p95 49 ms; in 10 same-seat races exactly one booking won each time; 0 server errors | Pass |

![Measured time against each performance limit](testing/evidence/performance/nfr-limits.png)

### 11.3 Exit Criteria

Testing is complete when all of the following hold:

- all automated cases pass;
- every *Must* requirement is traced;
- NFR-P01 to P04 are within their limits;
- no critical or major defect is open;
- the business-rule modules have 100 % line coverage;
- backend line coverage is at least 80 %;
- the UAT checklist is signed by at least two members.

The first six criteria are met (see the [Test Summary Report](testing/TEST_SUMMARY_REPORT.md)). The UAT sign-off is the last step before acceptance.

### 11.4 White-Box Testing: Statement and Branch Coverage

White-box test cases are derived from the code, not from the requirements. Three functions were analysed with the method of the course. Each one gets:

- a control-flow graph (CFG);
- its cyclomatic complexity V(G);
- its independent paths;
- a test set that reaches 100 % **statement coverage**, then the extra tests that reach 100 % **branch coverage**.

The tests are in `backend/tests/whitebox.test.js` (IDs WB-…). The full analysis, with every path and ratio, is in [WHITE_BOX_TESTING.md](testing/WHITE_BOX_TESTING.md).

**Tools.** The course uses Java tools. The backend is JavaScript, so the same work is done with the standard tools of Node.js:

| Course (Java) | Rail Egypt (Node.js) |
|---|---|
| JUnit `@Test`, `assertEquals` | `node:test` `test`, `assert.equal` |
| `@BeforeClass`, `@AfterClass`, `@Before`, `@After` | `before`, `after`, `beforeEach`, `afterEach` |
| `@Test(expected = …)`, `@Test(timeout = 100)`, `@Ignore` | `assert.throws(…)`, `{ timeout: 100 }`, `{ skip: 'reason' }` |
| Mockito `mock`, `when(…).thenReturn(…)`, `verify(…)` | `mock.fn`, `mock.method`, `fn.mock.callCount()`, a mocked clock |
| JaCoCo coverage report | c8 (V8 coverage, istanbul HTML report) |

**Method.**

1. Number the lines and draw the CFG. A compound condition (`a && b`, `a || b`) is split into one decision node per simple condition.
2. Compute V(G) three ways: E − N + 2, P + 1 (P = simple predicates), and the number of regions.
3. Write one test per independent path.
4. **Statement coverage** = nodes executed / all nodes. **Branch coverage** = edges executed / all edges.
5. Loops are also run 0 times, once and many times.

**Example 1: `assertCancellable`** (`services/bookingRules.js`, FR-11). It decides who may cancel a booking.

![Control-flow graph of assertCancellable](testing/evidence/white-box/cfg-assertCancellable.png)

N = 13, E = 20, P = 8, so V(G) = 20 − 13 + 2 = 8 + 1 = **9**, and the graph has 9 regions.

| ID | Path | Input → expected | Statement (cumulative) | Branch (cumulative) |
|---|---|---|---|---|
| WB-C1 | 1-2-3-4-5-7-9-10-11-12-13 | no `now` (mocked clock), owner, train left 1 h ago → 400 | 11/13 | 10/20 |
| WB-C2 | 1-3-6-13 | booking not found → 404 | 12/13 | 13/20 |
| WB-C3 | 1-3-4-5-7-8-13 | owner, booking already cancelled → 400 | **13/13 (100 %)** | **15/20 (75 %)** |
| WB-C4 | 1-3-4-5-6-13 | passenger, someone else's booking → 404 | 13/13 | 16/20 |
| WB-C5 | 1-3-4-7-9-13 | admin, journey already left → allowed | 13/13 | 18/20 |
| WB-C6 | 1-3-4-5-7-9-10-13 | owner, departure unknown → allowed | 13/13 | 19/20 |
| WB-C7 | 1-3-4-5-7-9-10-11-13 | owner, train leaves in 1 h → allowed | 13/13 | **20/20 (100 %)** |
| WB-C8 | 1-3-4-7-8-13 | admin, booking already cancelled → 400 | 13/13 | 20/20 |
| WB-C9 | 1-3-4-5-7-9-10-11-12-13 | owner, departure equal to `now` → 400 | 13/13 | 20/20 |

The first three tests already run every statement (100 %), but they take only 75 % of the branches. They never test edge 5→6, *a passenger cannot cancel someone else's booking*. So a test set with 100 % statement coverage would still pass if the ownership check were deleted. Branch coverage finds that gap; statement coverage does not. WB-C4 … C7 add the missing edges, and WB-C8 and C9 complete the 9 independent paths.

**Example 2: `assertTextFields`, a loop** (`utils/validate.js`, FR-01, FR-05). It rejects a name, phone or address sent as an object or array instead of text.

![Control-flow graph of assertTextFields](testing/evidence/white-box/cfg-assertTextFields.png)

N = 6, E = 9, P = 4, so V(G) = 9 − 6 + 2 = 4 + 1 = **5**.

| Test set | Tests | Statement | Branch |
|---|---|---|---|
| Statement set | WB-T1 (an object → 400) | 6/6 (100 %) | 5/9 (56 %) |
| + branch set | WB-T2 … T5 (no fields; null; text; a number) | 6/6 (100 %) | 9/9 (100 %) |
| Loop coverage | WB-T2 (0 times), WB-T3 … T5 (once), WB-T6 (4 fields; 10 000 fields within a 100 ms timeout) | | |

**Example 3: `pricePerSeat`** (`config/pricing.js`, FR-09, NFR-S05). The function has no `if` statement. Its four decisions are hidden in `?.`, `??`, `||` and `Math.max`.

![Control-flow graph of pricePerSeat](testing/evidence/white-box/cfg-pricePerSeat.png)

N = 12, E = 15, P = 4, so V(G) = 15 − 12 + 2 = 4 + 1 = **5**.

| Test set | Tests | Statement (CFG nodes) | Branch (CFG edges) | c8 report |
|---|---|---|---|---|
| Statement set | WB-P1 (100 km, economy → 50.00) | 9/12 | 8/15 | 100 % statements, **50 % branches (2/4)** |
| + branch set | WB-P2 (no class), WB-P4 (no distance → minimum fare) | 12/12 | 15/15 | 100 % statements, **100 % branches (5/5)** |
| + basis paths | WB-P3 (unknown class), WB-P5 (10 km → minimum fare) | 12/12 | 15/15 | 5 of 5 independent paths |

The c8 report shows the same result as the hand analysis. After WB-P1 alone every line is green, but the `??` and `||` parts are marked as branches not taken. After the branch set nothing is marked:

![c8 report for pricing.js after the statement set](testing/evidence/white-box/c8-pricing-statement-set.png)

![c8 report for pricing.js after the branch set](testing/evidence/white-box/c8-pricing-branch-set.png)

*Functions 1/2:* the second function in the file is covered by the pricing unit tests, not by this set.

c8 measures V8 block coverage. It does not split `a && b` into two decisions, so for Examples 1 and 2 it already shows 100 % branches after the statement set. The CFGs show that only 75 % and 56 % of the edges were taken. JaCoCo counts each condition separately. This is why the CFG is still drawn by hand.

A fourth test, WB-P6 (*a first-class seat is charged the first-class rate*), is marked `skip`, the `node:test` form of `@Ignore`. It waits for EV-09, because bookings use the economy rate today (C-09). It is not counted as a test case.

**Mocking.** The route-planner controller receives its planner as a parameter, so the tests give it a mock:

- **WB-M1:** a valid query calls the mock once, with the parsed input (`verify(times(1))`).
- **WB-M2:** a bad train-id list never calls it (`verify(never())`).
- **WB-M3:** a failing planner gives a generic 500, and a spy on `console.error` shows that the error is logged once.

**Results.** All 23 white-box tests pass. Each of the three functions reaches 100 % statement coverage and 100 % branch coverage, and runs all of its independent paths. The whole backend, under unit, integration and security tests, is covered at 88.8 % of lines and 84.1 % of branches:

![c8 coverage summary, unit + integration + security](testing/evidence/coverage-system.png)

![Test results of the white-box tests](testing/evidence/white-box/whitebox-test-run.png)

---

## 12. System Evolution

**Current Assumptions:**
- Payment processing is simulated
- All seat prices use a flat economy rate (EGP 0.50/km) regardless of carriage class
- All data is stored in a single MySQL database
- Train schedules and recorded delays are maintained manually by administrators
- User accounts are fully functional immediately after registration (OTP is optional verification)
- The AI delay model is trained offline (`ai-service/train.py`) on synthetic plus recorded journey data and is optional at run time

**Anticipated Future Enhancements:**

| ID | Enhancement | Rationale |
|----|-------------|-----------|
| EV-01 | Integration with a real payment gateway (e.g., PayMob, Stripe) | To enable actual financial transactions; this would introduce a `confirmed` booking status upon successful gateway callback |
| EV-02 | Temporary seat holds during checkout (e.g., via WebSocket) | To prevent the scenario where a seat becomes unavailable between selection and payment confirmation |
| EV-03 | Mobile application (React Native) | To serve passengers who prefer mobile apps. The existing REST API can be reused without modification. |
| EV-04 | Real-time GPS-based train tracking | To show passengers the live location of their train |
| EV-05 | Push notifications for journey status changes | To alert passengers about delays or cancellations |
| EV-06 | Loyalty points and discount system | To reward frequent travellers and increase customer retention |
| EV-07 | Client-side/server-side PDF ticket export | Generate downloadable PDF e-tickets with embedded QR code for offline storage and printing |
| EV-08 | Multi-language support (Arabic / English) | To serve the broader Egyptian population |
| EV-09 | Per-carriage-class dynamic pricing | Currently all seats use the economy rate. A future version should look up the carriage class during booking and apply the corresponding rate (EGP 0.50, 1.00, or 1.50 per km); the rates already exist in `config/pricing.js`. |
| EV-10 | Station Staff verification portal | A dedicated interface for station employees to scan QR codes and verify passenger tickets |
| EV-11 | Book all legs of a smart-route trip in one transaction | Today only the first leg is opened for booking; a combined booking would guarantee the connection |
| EV-12 | Refresh tokens and account lockout | Longer sessions without long-lived access tokens; per-account lockout in addition to per-IP rate limiting |
| EV-13 | Language-model assistant | Let the journey assistant understand free wording with a language model while keeping the same tools and access rules |

**Design for Evolvability:**
- The 3-tier architecture ensures the frontend can be replaced (e.g., with a mobile app) without changing the backend
- Environment variables for pricing rates allow adjustments without redeployment
- The modular Routes → Controllers → Repositories pattern allows new features to be added without modifying existing code
- The database uses InnoDB with foreign keys and idempotent migration scripts, making schema evolution straightforward
- The AI model sits behind a narrow HTTP interface with a statistical fallback, so it can be retrained or replaced independently

---

## 13. Time Plan

### 13.1 Work Breakdown Structure

| WBS ID | Phase | Tasks | Responsible | Duration |
|--------|-------|-------|-------------|----------|
| 1.0 | **Planning** | | All Members | Week 1–2 |
| 1.1 | | Team formation and role assignment | All | Week 1 |
| 1.2 | | Tool setup (Node.js, MySQL, React, Git) | Members 3, 4 | Week 1 |
| 1.3 | | Requirements elicitation and analysis | Members 1, 2 | Week 2 |
| 2.0 | **Analysis & Design** | | Members 1, 2 | Week 3–4 |
| 2.1 | | Stakeholder and user identification | Member 1 | Week 3 |
| 2.2 | | Use case modelling | Member 1 | Week 3 |
| 2.3 | | Database schema design | Member 2 | Week 3 |
| 2.4 | | UML diagrams (class, sequence, activity, state) | Members 1, 2 | Week 4 |
| 2.5 | | SRS document v1.0 | All | Week 4 |
| 3.0 | **Implementation** | | Members 2, 3, 4 | Week 5–10 |
| 3.1 | | Database setup and seeding | Member 2 | Week 5 |
| 3.2 | | Backend: Auth module (register, login, OTP, logout) | Member 4 | Week 5–6 |
| 3.3 | | Backend: Train/Carriage/Station/Route CRUD | Member 4 | Week 6–7 |
| 3.4 | | Backend: Journey and Seat availability | Member 4 | Week 7 |
| 3.5 | | Backend: Booking and Ticket module | Members 2, 4 | Week 7–8 |
| 3.6 | | Frontend: Auth pages (Login, Register) | Member 3 | Week 5–6 |
| 3.7 | | Frontend: Home, Search, Journey Details | Member 3 | Week 7–8 |
| 3.8 | | Frontend: Booking flow, seat map, ticket view | Member 3 | Week 8–9 |
| 3.9 | | Frontend: My Bookings, Profile, Admin pages | Member 3 | Week 9–10 |
| 3.10 | | Integration and bug fixes | Members 3, 4 | Week 10 |
| 4.0 | **Testing** | | Member 5 (with all) | Week 11–12 |
| 4.1 | | Test case design | Member 5 | Week 11 |
| 4.2 | | Functional testing execution | All | Week 11 |
| 4.3 | | Bug fixing and regression testing | Members 3, 4 | Week 12 |
| 4.4 | | Test report documentation | Member 5 | Week 12 |
| 5.0 | **Documentation & Submission** | | All | Week 13 |
| 5.1 | | Final SRS and report compilation | Member 1 | Week 13 |
| 5.2 | | Review and submission | All | Week 13 |

### 13.2 Gantt Chart

```
Week:        1   2   3   4   5   6   7   8   9  10  11  12  13
             ├───┼───┼───┼───┼───┼───┼───┼───┼───┼───┼───┼───┤
Planning     ████████
Analysis             ████████
& Design
DB Setup                     ████
Backend Auth                 ████████
Backend CRUD                     ████████
Backend Booking                      ████████
Frontend Auth                ████████
Frontend Pages                       ████████████
Frontend Booking                         ████████
Integration                                  ████
Testing                                          ████████
Documentation                                            ████
             ├───┼───┼───┼───┼───┼───┼───┼───┼───┼───┼───┼───┤
Milestones:  M1          M2                      M3      M4  M5
```

### 13.3 Milestones

| # | Milestone | Target Date | Deliverable |
|---|-----------|-------------|-------------|
| M1 | Project Kick-off | Week 1 | Team formed, tools set up |
| M2 | Requirements Freeze | Week 4 | SRS v1.0 approved |
| M3 | Working Prototype | Week 10 | Fully integrated system |
| M4 | Testing Complete | Week 12 | Test report with all test cases |
| M5 | Final Submission | Week 13 | Complete report with documentation |

---

## 14. Appendices

### Appendix A — Complete API Endpoint Reference

"Authenticated" = any logged-in role; "Admin" = `admin` or `super_admin`.

| Method | Endpoint | Access Level | Description | FR |
|--------|----------|-------------|-------------|----|
| GET | /api/health | Public | Backend and database health (200 / 503) | NFR-A03 |
| POST | /api/auth/register | Public · auth limit | Register a passenger account; sets the `accessToken` cookie | FR-01 |
| POST | /api/auth/login | Public · auth limit | Log in; sets the `accessToken` cookie | FR-02 |
| POST | /api/auth/logout | Public | Clear the `accessToken` cookie | FR-03 |
| POST | /api/auth/forgot-password | Public · auth limit | Email a password-reset link | FR-21 |
| POST | /api/auth/reset-password | Public · auth limit | Reset the password with the emailed code | FR-21 |
| GET | /api/auth/is-authenticated | Authenticated | Current session user | FR-05 |
| GET | /api/auth/profile | Authenticated | Own profile | FR-05 |
| PUT | /api/auth/profile | Authenticated | Update own profile (email and role cannot change) | FR-05 |
| PUT | /api/auth/change-password | Authenticated | Change password (`current_password`, `new_password`) | FR-06 |
| POST | /api/auth/generate-otp | Authenticated · auth limit | Send a new OTP (429 while the previous one is valid) | FR-04 |
| POST | /api/auth/verify-otp | Authenticated · auth limit | Verify the OTP code | FR-04 |
| DELETE | /api/auth/delete-account | Authenticated | Delete own account and bookings | FR-05 |
| GET | /api/journeys/search | Authenticated | Upcoming scheduled journeys; optional `from`, `to` (cities), `date` | FR-07 |
| GET | /api/journeys | Authenticated | All journey instances with train/route/station details | FR-17 |
| GET | /api/journeys/:id | Authenticated | Journey details with the seat price `price_per_seat` | FR-08, FR-09 |
| GET | /api/journeys/:id/seats | Authenticated | Seat availability for a journey | FR-08 |
| GET | /api/journeys/count | Admin | Journey count per train | FR-17 |
| GET | /api/journeys/reports | Admin | Journey report grouped by route | FR-19 |
| POST | /api/journeys | Admin | Create a journey | FR-17 |
| PUT | /api/journeys/:id | **Super Admin** | Update schedule and/or status (partial) | FR-17 |
| DELETE | /api/journeys/:id | **Super Admin** | Delete a journey without tickets | FR-17 |
| GET | /api/trains | Admin | List trains | FR-13 |
| GET | /api/trains/type/:type | Admin | Filter trains by type (express, normal) | FR-13 |
| GET | /api/trains/status/:status | Admin | Filter trains by status | FR-13 |
| GET | /api/trains/counts | Admin | Train counts by type and status | FR-13, FR-19 |
| GET | /api/trains/capacity | Admin | Fleet capacity report | FR-13, FR-19 |
| POST | /api/trains | Admin | Create a train | FR-13 |
| PUT | /api/trains/:id | Admin | Update a train | FR-13 |
| DELETE | /api/trains/:id | **Super Admin** | Delete a train without journeys | FR-13 |
| POST | /api/bookings | Authenticated | Book seats (server computes the price) | FR-09 |
| GET | /api/bookings/history/user | Authenticated | Own booking history | FR-10 |
| GET | /api/bookings/history | Admin | All bookings | FR-24 |
| GET | /api/bookings/:id | Owner or Admin | Booking tickets (one row per seat) | FR-12 |
| PUT | /api/bookings/:id/cancel | Owner or Admin | Cancel a booking (passengers: upcoming journeys only) | FR-11 |
| PUT | /api/bookings/:id | Admin | Correct a booking's amount and payment fields | FR-24 |
| DELETE | /api/bookings/:id | Admin | Delete a booking (tickets cascade) | FR-24 |
| GET | /api/tickets | Admin | List all tickets | FR-24 |
| GET | /api/tickets/bookings | Admin | Tickets with booking details | FR-24 |
| GET | /api/tickets/:id | Owner or Admin | Ticket details | FR-12 |
| PUT | /api/tickets/:id | Admin | Correct a ticket's status (`valid`, `cancelled`) | FR-24 |
| DELETE | /api/tickets/:id | Admin | Delete a ticket | FR-24 |
| GET | /api/carriages | Admin | List all carriages | FR-14 |
| GET | /api/carriages/classes | Admin | Carriage count per class | FR-14 |
| GET | /api/carriages/train/:trainId | Admin | Carriages of a train | FR-14 |
| GET | /api/carriages/train/:trainId/capacity | Admin | Capacity of a train by carriage | FR-14 |
| GET | /api/carriages/:id | Admin | Carriage details | FR-14 |
| POST | /api/carriages | Admin | Create a carriage with its seats | FR-14 |
| PUT | /api/carriages/:id | Admin | Change a carriage's number and class | FR-14 |
| DELETE | /api/carriages/:id | Admin | Delete a carriage (and its seats) | FR-14 |
| GET | /api/seats/availability | Authenticated | Seat availability (optional `journey_id`) | FR-08 |
| GET | /api/seats | Admin | List all seats | FR-14 |
| GET | /api/seats/counts-per-carriage | Admin | Seat count per carriage | FR-14 |
| GET | /api/seats/train-details | Admin | Seats with carriage and train | FR-14 |
| GET | /api/stations | Public | List all stations | FR-15 |
| GET | /api/stations/:id | Public | Station details | FR-15 |
| GET | /api/stations/report | Admin | Station count per city | FR-15 |
| POST | /api/stations | Admin | Create a station | FR-15 |
| PUT | /api/stations/:id | Admin | Update a station | FR-15 |
| DELETE | /api/stations/:id | Admin | Delete a station without routes | FR-15 |
| GET | /api/routes | Authenticated | List all routes | FR-16 |
| GET | /api/routes/details | Authenticated | Routes with origin/destination stations | FR-16 |
| GET | /api/routes/:id | Authenticated | Route details | FR-16 |
| GET | /api/routes/recommend | Authenticated · planner limit | Smart route recommendations | FR-22 |
| GET | /api/routes/delay-heatmap | Authenticated · planner limit | Predicted delay per route | FR-23 |
| POST | /api/routes | Admin | Create a route | FR-16 |
| PUT | /api/routes/:id | Admin | Change a route's name and distance | FR-16 |
| DELETE | /api/routes/:id | Admin | Delete a route without journeys | FR-16 |
| GET | /api/ai/status | Authenticated · planner limit | AI service availability / fallback mode | FR-23 |
| GET | /api/ai/model-info | Authenticated · planner limit | Model metrics and feature importances | FR-22, FR-23 |
| POST | /api/chat | Authenticated · chat limit | Ask the journey assistant | FR-25 |
| GET | /api/users | Admin | List all users | FR-18 |
| GET | /api/users/report | Admin | Booking/payment report per user | FR-18 |
| GET | /api/users/:id | Admin | User details | FR-18 |
| DELETE | /api/users/:id | Admin | Delete a user (admin accounts: Super Admin only) | FR-18 |

All responses use the envelope `{ "success": boolean, "message": string, "data": any }` (NFR-M04); route-planner and AI endpoints return their fields at top level (Section 8.3, [contracts.md](contracts.md)).

### Appendix B — Pricing Configuration

**Current version:** all seats are priced using the **economy rate** regardless of carriage class (C-09). The search page shows the same formula as an estimate; the server's value is authoritative.

| Metric | Value |
|--------|-------|
| Rate per km | EGP 0.50 |
| Minimum price per seat | EGP 10.00 |
| Cairo – Alexandria (225 km) | EGP 112.50 |
| Cairo – Luxor (700 km) | EGP 350.00 |
| Cairo – Aswan (900 km) | EGP 450.00 |
| Alexandria – Mansoura (150 km) | EGP 75.00 |

(Example distances; actual prices follow each route's `distance_km` in the database.)

**Future version (EV-09) — per-class rates already defined in `backend/src/config/pricing.js`:**

| Class | Rate (EGP per km) |
|-------|-------------------|
| Economy | 0.50 |
| Business | 1.00 |
| First Class | 1.50 |

Pricing rates are configurable via environment variables: `PRICE_ECONOMY_PER_KM`, `PRICE_BUSINESS_PER_KM`, `PRICE_FIRST_PER_KM`, `PRICE_MIN_SEAT`.

### Appendix C — Database Constraints Summary

The full database schema is in `backend/src/queries/schema.sql`.

| Constraint | Purpose |
|---|---|
| `users.email` UNIQUE, `users.national_id` UNIQUE | One account per email and per national ID |
| `train.train_number` UNIQUE | Train numbers identify trains |
| `carriage (train_id, carriage_number)` UNIQUE | Carriage numbers are unique within a train |
| `ticket (seat_id, journey_id, active_flag)` UNIQUE, `active_flag` = generated `IF(status='cancelled', NULL, 1)` | At most one live ticket per seat and journey; cancelled tickets kept (C-05, NFR-R02) |
| `journey_instance` CHECK (`arrival_date_time > departure_date_time`) | No impossible schedules |
| FK `carriage → train`, `seat → carriage` ON DELETE CASCADE | Removing a train/carriage removes its fleet structure |
| FK `ticket → booking` ON DELETE CASCADE | Deleting a booking deletes its tickets |
| FK `booking → users`, `ticket → journey_instance`, `ticket → seat`, `journey_instance → train` ON DELETE RESTRICT; `route → station`, `journey_instance → route` (no action) | Records in use cannot be deleted (NFR-R06) |
| `users.full_name`, `users.address` generated columns | Derived values always consistent with their parts |
| InnoDB, utf8mb4 / utf8mb4_unicode_ci on all tables | Transactions, foreign keys, Arabic text (C-08) |

### Appendix D — Demonstration Data

`docker/seed.sql`, generated by `scripts/generate-seed.mjs`, is loaded automatically on the first `docker compose up`. It holds 22 stations in the main Egyptian cities (with coordinates for the route planner), 78 routes, about 110 express and normal trains with economy/business/first carriages, a daily timetable of about 270 departures created relative to `NOW()` (so upcoming trips always exist), completed journeys with recorded delays (input for delay prediction), and six months of booking history (live and cancelled). Every station has a direct line to Cairo Ramses, and a daily wave of trains through Cairo lets any station reach any other one with at most one change. Counts vary slightly with the day the database is initialised; see the header of `docker/seed.sql`. Seeded accounts:

| Role | Email | Password |
|------|-------|----------|
| Super Admin | admin@rail.eg | Admin123! |
| Admin | manager@rail.eg | Admin123! |
| Passenger | passenger@rail.eg | Passenger123! |

The login page offers one-click demo buttons for the passenger and admin views.

### Appendix E — Requirements Traceability

Each functional requirement is traced to its user objectives, system functions, implementing code and the test cases that verify it. Test case IDs: **UT** unit, **IT** integration, **E2E** end-to-end, **PERF** performance, **ST** security, **UAT** acceptance. Their results are in [TEST_CASES.md](testing/TEST_CASES.md); the full matrix, including every NFR, is [TRACEABILITY_MATRIX.md](testing/TRACEABILITY_MATRIX.md).

| FR | User Objectives | System Functions | Implemented in (backend) | Verified by (test cases) |
|----|----|----|----|----|
| FR-01 | UO-02 | SF-01 | `auth.controller.register` | UT-VAL-01…10; IT-03; E2E-01; UAT-01 |
| FR-02 | UO-03 | SF-02 | `auth.controller.login`, `utils/auth` | UT-AUTH-06; IT-02; E2E-02 |
| FR-03 | UO-15 | SF-02 | `auth.controller.logout` | UT-AUTH-07; E2E-02 |
| FR-04 | UO-04 | SF-03 | `auth.controller.verifyOTP / generateOTPCode`, `utils/codes` | UT-AUTH-01…05; IT-03; UAT-03 |
| FR-05 | UO-12, UO-14 | SF-04 | `auth.controller.*Profile / deleteAccount` | UT-AUTH-08; UT-VAL-11; IT-03; ST-14, 21; UAT-05, 06 |
| FR-06 | UO-13 | SF-04 | `auth.controller.changePassword` | UT-VAL-06, 07; ST-10, 22; UAT-05 |
| FR-07 | UO-05 | SF-05 | `journey.repository.searchJourneys`, `SearchResultsPage` | IT-04; E2E-03, E2E-09 |
| FR-08 | UO-06 | SF-06 | `journey.repository.retrieveJourneySeats` | IT-04; E2E-04; PERF-01 |
| FR-09 | UO-07, UO-08 | SF-07, SF-08, SF-09, SF-22 | `booking.controller.createBookingHandler`, `services/bookingRules`, `booking.repository.createBookingWithTickets` | UT-BKG-01…07; UT-PRC-01…06; IT-05, 06; E2E-04; PERF-02, 04 |
| FR-10 | UO-09 | SF-10 | `booking.repository.retrieveBookingHistoryForUser` | IT-07; E2E-06 |
| FR-11 | UO-10, UO-24 | SF-11 | `booking.controller.cancelBookingHandler`, `services/bookingRules.assertCancellable` | UT-BKG-08, 09; IT-07, 08; E2E-06; ST-11 |
| FR-12 | UO-11 | SF-12 | `booking.repository.retrieveBookingTickets`, `BookingDetailsPage` | IT-07, 08; E2E-05 |
| FR-13 | UO-18, UO-27 | SF-13 | `train.controller` | UAT-07 |
| FR-14 | UO-19 | SF-14 | `carriage.controller`, `carriage.repository.createCarriageWithSeats` | UAT-08 |
| FR-15 | UO-20 | SF-15 | `station.controller` | UAT-09 |
| FR-16 | UO-21 | SF-16 | `route.controller` | UAT-10 |
| FR-17 | UO-22, UO-26 | SF-17 | `journey.controller` | UT-BKG-06; UT-JRN-01, 02; IT-09; E2E-07; UAT-11 |
| FR-18 | UO-23, UO-31 | SF-18 | `users.controller` | IT-09; ST-12, 13; UAT-12 |
| FR-19 | UO-17 | SF-20 | `DashboardPage`, report repositories | UAT-13 |
| FR-20 | all | SF-21 | `authMiddleware.protect`, `roleMiddleware` | UT-AUTH-09; IT-04, 08, 09; E2E-08; ST-05, 12, 13 |
| FR-21 | UO-28 | SF-23 | `auth.controller.forgotPassword / resetPassword`, `utils/codes` | UT-AUTH-01…04; UAT-04 |
| FR-22 | UO-29 | SF-24 | `routePlanner.controller`, `routePlanner.service` | UT-RP-01…15; UT-RPC-01…04; UT-RAP-01…07; UAT-14 |
| FR-23 | UO-30 | SF-25 | `aiDelay.service`, `ai-service/app.py` | UT-RP-08; UT-RPC-05, 06; UAT-14 |
| FR-24 | UO-24 | SF-19 | `booking.controller.getBookingHistory`, `ticket.repository.updateTicketStatus`, `admin/BookingsPage` | IT-08, 09; UAT-15 |
| FR-25 | UO-32 | SF-26 | `chatbot.controller`, `services/chatbot/*` | UT-CHAT-01…17; UAT-16 |
| NFR-P01 … PO03 | — | — | see [TRACEABILITY_MATRIX.md](testing/TRACEABILITY_MATRIX.md) §2 and [SECURITY.md](SECURITY.md) | PERF-01 … 04; UT-AUTH, UT-SEC, UT-ERR, IT-01, 02; ST-01 … 23 (security, see [SECURITY_TEST_REPORT.md](testing/SECURITY_TEST_REPORT.md)) |

---

## 15. References

1. Sommerville, I. (2016). *Software Engineering* (10th ed.). Pearson Education.
2. Pressman, R. S., & Maxim, B. R. (2020). *Software Engineering: A Practitioner's Approach* (9th ed.). McGraw-Hill Education.
3. IEEE Std 830-1998 — *IEEE Recommended Practice for Software Requirements Specifications*. IEEE Computer Society.
4. React Documentation — Official React library documentation. Available at: https://react.dev
5. Express.js Documentation — Official Express.js web framework documentation. Available at: https://expressjs.com
6. MySQL 8.0 Reference Manual — Official MySQL documentation. Available at: https://dev.mysql.com/doc/refman/8.0/en/
7. RFC 7519 — *JSON Web Tokens (JWT)*. Available at: https://datatracker.ietf.org/doc/html/rfc7519
8. Brevo (Sendinblue) API Documentation — Transactional email API. Available at: https://developers.brevo.com
9. TailwindCSS Documentation — Utility-first CSS framework. Available at: https://tailwindcss.com/docs
10. Framer Motion Documentation — Animation library for React. Available at: https://www.framer.com/motion/
11. PlantUML and Mermaid Documentation — Diagram tools used for the models in this document (PlantUML for the use case, class and sequence diagrams; Mermaid for the deployment view). Available at: https://plantuml.com and https://mermaid.js.org
12. scikit-learn Documentation — RandomForestRegressor. Available at: https://scikit-learn.org
13. Dijkstra, E. W. (1959). A note on two problems in connexion with graphs. *Numerische Mathematik*, 1, 269–271.
14. Delling, D., Pajor, T., & Werneck, R. F. (2015). Round-Based Public Transit Routing. *Transportation Science*, 49(3), 591–604.
15. Dibbelt, J., Pajor, T., Strasser, B., & Wagner, D. (2018). Connection Scan Algorithm. *ACM Journal of Experimental Algorithmics*, 23, 1.7.
16. Pyrga, E., Schulz, F., Wagner, D., & Zaroliagis, C. (2008). Efficient models for timetable information in public transportation systems. *ACM Journal of Experimental Algorithmics*, 12, 2.4.

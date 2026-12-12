# Software Requirements Specification (SRS)

# Rail Egypt — Online Railway Ticket Booking System

**Version 1.3 — Fully Reconciled & Conflict-Free**

---

| Field | Details |
|---|---|
| **Course Title** | Software Engineering |
| **Project Title** | Rail Egypt — Online Railway Ticket Booking System |
| **Submission Date** | November 2026 |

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

This document is the Software Requirements Specification (SRS) for the **Rail Egypt** system. Its purpose is to formally define all functional and non-functional requirements of the system in a complete, consistent, and unambiguous manner. It serves as the contractual basis between the development team and the project stakeholders, and as the primary reference document for design, implementation, and testing activities.

This document describes **what** the system shall do — not **how** it is implemented internally.

### 1.2 Target Users

This SRS is intended for the following audiences:

| Audience | How They Use This Document |
|----------|---------------------------|
| **Customers / Project Evaluators** | To verify that the specified requirements meet the expected system behaviour |
| **Project Managers** | To plan development phases, define milestones, and allocate resources |
| **System Engineers / Developers** | To understand the full scope of what must be built and how the parts relate |
| **Testers** | To derive test cases and validation criteria from the stated requirements |

### 1.3 Revision History

| Version | Date | Author(s) | Description of Change |
|---------|------|-----------|----------------------|
| 0.1 | October 2026 | All members | Initial draft — requirements gathering |
| 0.5 | October 2026 | Members 1, 2 | Added system architecture and UML diagrams |
| 1.0 | November 2026 | All members | Complete SRS baseline |
| 1.1 | November 2026 | All members | Initial conflict resolution and missing FRs/UCs added |
| 1.2 | November 2026 | All members | Alignment of actor roles, permissions, OTP lifecycle, and derived booking states |
| 1.3 | November 2026 | All members | Full alignment: unified train types (express/normal), cancellation sequence diagram updated for Admin, search filters, and glossary refined |

---

## 2. Introduction

### 2.1 Purpose

The purpose of the **Rail Egypt** software system is to provide a web-based platform that enables passengers to search for scheduled train journeys across Egypt, view real-time seat availability, select seats interactively, and complete bookings online. The system also provides administrators with tools to manage the railway infrastructure including trains, carriages, stations, routes, journey schedules, and user accounts.

### 2.2 Scope

**Objectives:**
- Digitise the railway ticket booking process for Egyptian National Railways
- Reduce physical queues at stations by enabling online reservations
- Provide administrators with centralised control over fleet and schedule data
- Ensure booking integrity through double-booking prevention mechanisms

**Benefits:**
- Passengers can book tickets from anywhere, at any time
- Administrators can update schedules and manage the fleet through a dedicated dashboard
- The system enforces data consistency through transactional operations and database constraints

**Boundaries — The system covers:**
- User registration, email verification (OTP), authentication, and profile management
- Journey search with filtering by origin, destination, and date (for authenticated users)
- Interactive carriage-based seat map with real-time availability
- Multi-seat booking with per-passenger details
- Server-side price calculation based on route distance (using a default economy rate in the current version)
- Booking history viewing and cancellation
- Administrative CRUD operations for all railway entities
- Role-based access control (Passenger, Admin, Super Admin)

**Boundaries — The system does NOT cover:**
- Physical ticket printing hardware
- Real-time GPS-based train tracking
- Integration with third-party payment gateways (payment is simulated)
- Mobile native applications
- Per-carriage-class dynamic pricing (planned for a future version; see Section 11, EV-09)

### 2.3 Overview

The remainder of this SRS is organised as follows:

- **Section 3** defines key terms and abbreviations used throughout this document.
- **Section 4** identifies system users, stakeholders, and their objectives.
- **Section 5** presents user requirements, system functions, and constraints.
- **Section 6** describes the system architecture at a high level.
- **Section 7** details all system functional requirements.
- **Section 8** specifies interface requirements (user, software, communication).
- **Section 9** defines non-functional requirements (performance, security, reliability, etc.).
- **Section 10** contains UML system models and diagrams.
- **Section 11** discusses anticipated system evolution and future enhancements.
- **Section 12** presents the project time plan and milestones.
- **Section 13** contains the appendices.
- **Section 14** lists all references.

---

## 3. Glossary

| Term / Abbreviation | Definition |
|---------------------|------------|
| SRS | Software Requirements Specification — this document |
| API | Application Programming Interface — the backend REST service that the frontend communicates with |
| REST | Representational State Transfer — the architectural style used for the API |
| JWT | JSON Web Token — a compact token format used for stateless user authentication |
| OTP | One-Time Password — a 6-digit code sent to the user's email for identity verification |
| CRUD | Create, Read, Update, Delete — the four basic data operations |
| SPA | Single-Page Application — the frontend architectural pattern (React) |
| HTTP | HyperText Transfer Protocol — the communication protocol between client and server |
| JSON | JavaScript Object Notation — the data interchange format used by the API |
| SQL | Structured Query Language — used for database operations |
| EGP | Egyptian Pound — the currency used for ticket pricing in the system |
| UI | User Interface — the visual components the user interacts with |
| FK | Foreign Key — a database constraint that links two tables |
| PK | Primary Key — a unique identifier for each record in a database table |
| Journey | A specific scheduled train trip on a defined route, date, and time |
| Route | A fixed path between an origin station and a destination station, with a known distance |
| Carriage | A physical coach attached to a train, belonging to a specific class (economy, business, first) |
| Booking | A reservation containing one or more tickets for seats on a journey |
| Ticket | A single seat reservation record linked to a booking, containing passenger details |
| Passenger | A registered end-user who searches for journeys and makes bookings |
| Admin | A privileged user who manages railway data (trains, carriages, routes, stations, journeys) |
| Super Admin | The highest-privilege administrator who inherits all Admin capabilities and can additionally delete trains and update/delete journeys |

---

## 4. System Users and Stakeholders

### 4.1 System Stakeholders

| Stakeholder | Characteristics | Interest in the System |
|-------------|----------------|----------------------|
| **Passengers** | General public, varying technical skill levels, access the system via web browsers | Need a convenient and reliable way to search for trains and book tickets without visiting a station |
| **Railway Administration** | Organisation operating the railway infrastructure | Need a digital platform to manage operations, reduce manual workload, and increase revenue |
| **Station Staff** | Employees at physical stations who verify passenger tickets | Indirect stakeholders — they consume the artifacts produced by the system (booking records, ticket QR codes presented by passengers) but do not have a dedicated user account in the current prototype. A staff scanning portal is planned for a future version (EV-10). |
| **System Administrators** | Technical staff responsible for maintaining the system | Need administrative tools to manage trains, schedules, routes, and user accounts |
| **Development Team** | Software engineers building and maintaining the system | Need clear, unambiguous requirements to implement and test the system correctly |
| **Project Evaluators** | Course instructors evaluating the project | Need well-documented requirements and design to assess project quality |

### 4.2 Users Objectives

#### Guest (Unauthenticated) Objectives
| ID | Objective |
|----|-----------|
| UO-01 | View the home page and learn about the system |
| UO-02 | Register for a new account |
| UO-03 | Log in to an existing account |

#### Passenger (Authenticated) Objectives
| ID | Objective |
|----|-----------|
| UO-04 | Verify their email address via OTP (or request a resend of the OTP code); converts account status from unverified to verified, while booking functionality remains accessible in both states |
| UO-05 | Search for available train journeys by specifying origin city, destination city, and travel date |
| UO-06 | View seat availability for a selected journey on a visual, carriage-based seat map |
| UO-07 | Select one or more available seats and provide passenger details for each |
| UO-08 | Choose a payment method and complete the booking |
| UO-09 | View their booking history with filtering by derived status (Upcoming, Completed, Cancelled) |
| UO-10 | Cancel an upcoming booking when plans change |
| UO-11 | View a detailed ticket for any booking, including journey details and a QR code |
| UO-12 | Update personal profile information |
| UO-13 | Change their password |
| UO-14 | Delete their user account permanently |
| UO-15 | Log out of the system |

#### Admin Objectives
| ID | Objective |
|----|-----------|
| UO-16 | Inherit all Passenger objectives (UO-04 through UO-15) |
| UO-17 | View a dashboard displaying key statistics (total trains, journeys, users, bookings, fleet capacity) |
| UO-18 | Create, read, and update train records, and filter fleet by type or status |
| UO-19 | Create and delete carriage records assigned to specific trains |
| UO-20 | Create and delete station records |
| UO-21 | Create and delete route records linking two stations with a known distance |
| UO-22 | Create journey instances (scheduled trips) |
| UO-23 | View all registered user accounts and remove users if necessary |
| UO-24 | View all booking records and booking history across the entire system, and cancel any booking if required for administrative or operational reasons |

#### Super Admin Objectives
| ID | Objective |
|----|-----------|
| UO-25 | Inherit all Admin objectives (UO-16 through UO-24) |
| UO-26 | Update journey schedules/status and delete journey instances (exclusive to Super Admin) |
| UO-27 | Delete train records (exclusive to Super Admin) |

---

## 5. User Requirements Definition

### 5.1 System Functions (High-Level Summary)

| ID | Function | Description |
|----|----------|-------------|
| SF-01 | User Registration | Allow new users to create an account with email, password, and personal details |
| SF-02 | User Authentication | Allow users to log in via email/password and log out, using JWT sessions |
| SF-03 | Email OTP Verification & Resend | Send, verify, and resend a 6-digit OTP to the user's email for identity verification |
| SF-04 | Profile Management | Allow users to view/update their profile, change password, and delete their account |
| SF-05 | Journey Search and Filtering | Allow authenticated passengers to search journeys by origin, destination, and date, and filter results |
| SF-06 | Seat Availability Display | Show all seats for a journey grouped by carriage with real-time status |
| SF-07 | Seat Selection and Booking | Allow selection of multiple seats, entry of passenger details, and booking completion |
| SF-08 | Server-Side Price Calculation | Compute ticket prices on the server based on route distance (economy rate by default) |
| SF-09 | Payment Processing | Accept payment method selection and simulate payment (credit card, wallet, cash) |
| SF-10 | Booking History & Tracking | Allow users to view past and upcoming bookings with derived status filters |
| SF-11 | Booking Cancellation | Allow users to cancel their own bookings; allow administrators to cancel any booking across the system |
| SF-12 | Ticket Viewing | Display a detailed styled ticket with journey info and QR code for each booking |
| SF-13 | Admin: Train Management | Create, read, update, and filter trains by type/status (Admin); delete trains (Super Admin only) |
| SF-14 | Admin: Carriage Management | Admin create/delete operations for carriage records |
| SF-15 | Admin: Station Management | Admin create/delete operations for station records |
| SF-16 | Admin: Route Management | Admin create/delete operations for route records |
| SF-17 | Admin: Journey Management | Admin creates journeys; Super Admin updates journey schedules/status and deletes journeys |
| SF-18 | Admin: User Management | Admin can view all users and delete accounts |
| SF-19 | Admin: Booking Oversight | Admin can view all bookings and booking history system-wide |
| SF-20 | Admin: Dashboard | Display aggregate system statistics, fleet capacity metrics, and route reports |
| SF-21 | Role-Based Access Control | Restrict access to features based on user role (Passenger, Admin, Super Admin) |
| SF-22 | Double-Booking Prevention | Prevent two users from booking the same seat on the same journey |

### 5.2 Constraints

| ID | Constraint |
|----|-----------|
| C-01 | The system shall be a web application accessible via modern browsers (Chrome, Firefox, Edge) |
| C-02 | All passwords shall be hashed using bcrypt with a minimum cost factor of 10; plaintext passwords shall never be stored |
| C-03 | Authentication shall use JWT tokens transmitted via HTTP-only cookies |
| C-04 | Ticket prices shall be calculated exclusively on the server; the client cannot supply price values |
| C-05 | The system shall prevent double-booking through a database-level UNIQUE constraint on (seat_id, journey_id) combined with transactional row locking |
| C-06 | Only users with role `admin` or `super_admin` may access administrative features |
| C-07 | Payment processing is simulated; no real third-party payment gateway is integrated |
| C-08 | The database shall use the InnoDB engine with utf8mb4 character set to support Arabic text |
| C-09 | In the current version, all seat prices are calculated using the economy rate regardless of carriage class. Per-class pricing is deferred to a future version (see EV-09). |
| C-10 | Email delivery requires an active network connection to the Brevo HTTP API |

---

## 6. System Architecture

The system follows a **3-Tier Client-Server Architecture** consisting of a Presentation Layer, a Business Logic Layer, and a Data Layer.

```
┌──────────────────────────────────────┐
│         PRESENTATION LAYER           │
│    React SPA (Single-Page App)       │
│    Vite + TailwindCSS + React Router │
│    Runs in user's web browser        │
└──────────────────┬───────────────────┘
                   │
                   │  HTTP REST API calls (JSON)
                   │
┌──────────────────▼───────────────────┐
│        BUSINESS LOGIC LAYER          │
│     Node.js + Express.js Server      │
│                                      │
│  ┌─────────┐ ┌──────────┐ ┌───────┐ │
│  │ Routes  │→│Controllers│→│Queries│ │
│  └─────────┘ └──────────┘ └───────┘ │
│                                      │
│  ┌──────────────┐ ┌───────────────┐  │
│  │ Auth Middleware│ │Role Middleware│  │
│  │   (JWT)       │ │(admin check) │  │
│  └──────────────┘ └───────────────┘  │
└──────────────┬──────────────────┬────┘
               │                  │
  mysql2 pool  │                  │  Brevo API
               │                  ▼
┌──────────────▼───────┐   ┌───────────────┐
│      DATA LAYER      │   │ External Svc  │
│ MySQL 8 Relational DB│   │ Brevo Email   │
│ InnoDB · utf8mb4     │   └───────────────┘
└──────────────────────┘
```

**Architecture Decisions:**
- The frontend and backend are separate applications communicating via REST API, enabling independent deployment
- The backend is organised into three sub-layers: **Routes** (define endpoints and apply middleware), **Controllers** (handle request/response logic), **Repositories** (execute database queries)
- Authentication middleware validates JWTs on every protected request
- Role middleware checks user roles before granting access to admin endpoints

---

## 7. System Functional Requirements

### FR-01: User Registration

| Field | Description |
|-------|-------------|
| **Input** | first_name, last_name, email, password, national_id, phone, birth_date |
| **Processing** | 1. Validate email format. 2. Validate password strength (min 8 chars, uppercase, lowercase, number, symbol). 3. Check that no user with the same email exists. 4. Hash password using bcrypt (cost=10). 5. Generate a 6-digit OTP code valid for 3 minutes. 6. Insert user record with role = 'passenger' and `is_verified = false`. 7. Send a welcome email containing the OTP code via Brevo Email API. |
| **Output** | HTTP 201 with user profile data and JWT cookie, OR HTTP 400 with error message |
| **Constraints** | Email must be unique. Password must pass strength validation. Role is always 'passenger' for self-registration. The user account is immediately usable upon registration for searching and booking even while `is_verified = false`; verification via OTP is optional but encouraged to verify identity. |

### FR-02: User Login

| Field | Description |
|-------|-------------|
| **Input** | email, password |
| **Processing** | 1. Look up user by email. 2. Compare the provided password with the stored bcrypt hash. 3. If valid, generate a JWT access token. 4. Set the token in an HTTP-only cookie. |
| **Output** | HTTP 200 with user profile data and JWT cookie, OR HTTP 401 with generic error |
| **Constraints** | Failed login shall not reveal whether the email or password was incorrect (generic message only). |

### FR-03: User Logout

| Field | Description |
|-------|-------------|
| **Input** | JWT cookie (authenticated user) |
| **Processing** | Clear the JWT access token cookie. |
| **Output** | HTTP 200 with success message |

### FR-04: OTP Email Verification & Resend

| Field | Description |
|-------|-------------|
| **Sub-functions** | 1. **Verify OTP** (`POST /api/auth/verify-otp`): Validates the 6-digit OTP code against the stored value; on valid unexpired match, updates user record to set `is_verified = true`.<br>2. **Resend OTP** (`POST /api/auth/generate-otp`): Allows an authenticated user to request a fresh 6-digit OTP code if the previous code expired or was not received. The system generates a new OTP, resets the expiry timestamp to `Date.now() + 3 minutes`, and dispatches an email via Brevo. |
| **Verify Input** | 6-digit OTP code submitted by the user |
| **Resend Input** | JWT cookie (authenticated user) |
| **Output** | For verify: HTTP 200 with verification confirmation, or HTTP 400 if invalid/expired.<br>For resend: HTTP 200 with "OTP sent successfully to email", or HTTP 500 with a generic error message if email dispatch fails. |
| **Note** | OTP verification is optional. User accounts are fully functional immediately after registration (`is_verified = false`). Submitting a valid OTP converts the status to `is_verified = true`. |

### FR-05: Profile Management & Account Deletion

| Field | Description |
|-------|-------------|
| **Sub-functions** | View profile, Update profile, Delete account |
| **View Profile Input** | JWT cookie (authenticated user) |
| **Update Profile Input** | first_name, last_name, phone, city, street, building, birth_date, national_id |
| **Delete Account Input** | JWT cookie (authenticated user) |
| **Processing** | Retrieve or update the authenticated user's record. For deletion: permanently remove the user record from the database and send an account-deleted confirmation email via Brevo. |
| **Output** | HTTP 200 on success with updated data, OR HTTP 400 on validation failure |

### FR-06: Change Password

| Field | Description |
|-------|-------------|
| **Input** | current_password, new_password |
| **Processing** | 1. Verify the current password matches the stored hash. 2. Validate the new password for strength. 3. Hash the new password and update the record. |
| **Output** | HTTP 200 on success, OR HTTP 400 if current password is wrong or new password is weak |

### FR-07: Journey Search and Multi-Criteria Filtering

| Field | Description |
|-------|-------------|
| **Input** | origin city (optional), destination city (optional), travel date (optional) |
| **Processing** | 1. If origin and destination are provided, query journeys matching the route between those cities.<br>2. If a travel date is provided, filter for journeys whose departure date matches that specific calendar date (`DATE(departure_date_time) = travel_date`).<br>3. If no search parameters are specified, return all scheduled journeys.<br>4. Join with train, route, and station tables to include complete journey metadata (departure/arrival datetimes, duration, train number, and train type).<br>5. Provide dynamic client-side filtering on the search results page: filter by train type (`express`, `normal`), departure time slot (Morning: 05:00–11:59, Afternoon: 12:00–16:59, Evening: 17:00+), seat class, and price range slider. |
| **Output** | Array of matching journey objects, each containing: journey_id, train_number, train_type, route_name, origin station, destination station, departure_date_time, arrival_date_time, distance_km |
| **Access** | Authenticated users only (Passenger, Admin, Super Admin). Guests cannot search. |

### FR-08: Seat Availability Display

| Field | Description |
|-------|-------------|
| **Input** | journey_id |
| **Processing** | 1. Query all seats belonging to the train assigned to this journey. 2. LEFT JOIN with the ticket table to determine booking status. 3. A seat is 'booked' if a non-cancelled ticket exists for it on this journey; otherwise 'available'. |
| **Output** | Array of seat objects: seat_id, seat_number, seat_type (window/aisle), carriage_id, carriage_number, carriage class, status (available/booked) |
| **Access** | Authenticated users only. |

### FR-09: Booking Creation

| Field | Description |
|-------|-------------|
| **Input** | journey_id, seats[ ] (each with: seat_id, passenger_name, passenger_national_id), payment_method, payment_transaction_id |
| **Processing** | 1. Validate payment_method is one of: credit_card, wallet, cash. 2. Validate payment_transaction_id is present. 3. Retrieve journey details including route distance. 4. Compute total price server-side using the economy rate: `price_per_seat = distance_km × 0.50 EGP/km` (minimum EGP 10.00). 5. Begin database transaction. 6. Lock selected seat rows using SELECT ... FOR UPDATE. 7. Check if any seat already has a non-cancelled ticket. 8. If conflict: rollback and return HTTP 409. 9. Insert booking record with `status = 'pending'`, and initialize `payment_status = 'paid'` (for electronic methods: credit_card, wallet) or `payment_status = 'pending'` (for cash). 10. Insert one ticket per seat with `status = 'valid'`. 11. Commit transaction. |
| **Output** | HTTP 201 with booking_id and booking details, OR HTTP 409 with conflicting seat numbers, OR HTTP 400 for validation errors, OR HTTP 404 if journey not found |
| **Price Note** | The current version uses a flat economy rate (EGP 0.50/km) for all seat classes. Per-class dynamic pricing is planned for a future version (see Section 11, EV-09). |

### FR-10: Booking History & Tracking

| Field | Description |
|-------|-------------|
| **Input** | JWT cookie (user identity) |
| **Processing** | Query all bookings for the authenticated user, joining with ticket, journey, route, and station tables. |
| **Output** | Array of booking records with: booking_id, booking_date, total_amount, payment_status, route_name, origin, destination, departure/arrival times. |
| **Derived Status Note** | The database stores the booking lifecycle status as `pending` (active reservation) or `cancelled`. The frontend display tabs (`Upcoming` and `Completed`) are dynamically derived states computed based on whether the journey's departure date-time is in the future (`Upcoming`) or in the past (`Completed`) relative to the current timestamp. They are not stored as separate static status values in the database. |

### FR-11: Booking Cancellation

| Field | Description |
|-------|-------------|
| **Input** | booking_id (from URL), JWT cookie (user identity) |
| **Processing** | 1. **Ownership & Role Check:** If the requesting user has the role `admin` or `super_admin`, they are authorized to cancel any booking across the system. If the user is a standard `passenger`, verify that they own the booking (`booking.user_id = auth.user_id`).<br>2. Check that the booking is not already cancelled.<br>3. Begin database transaction.<br>4. Update booking `status = 'cancelled'` and `payment_status = 'cancelled'`.<br>5. Update all associated tickets to `status = 'cancelled'`.<br>6. Commit transaction. |
| **Output** | HTTP 200 on success, HTTP 404 if booking not found or not owned (for passengers), HTTP 400 if already cancelled |
| **Constraints** | Cancellation is atomic — both the booking and all its tickets are updated within a single transaction, or neither is. |

### FR-12: View Ticket Details

| Field | Description |
|-------|-------------|
| **Input** | booking_id (from URL), JWT cookie (user identity) |
| **Processing** | 1. Retrieve the booking with its associated journey, route, station, and passenger details. 2. Generate a visual ticket display including a deterministic QR-like code based on the booking_id. |
| **Output** | Booking detail object containing: booking_id, route_name, origin, destination, departure/arrival times, passenger name, total amount, payment status. Rendered as a styled printable ticket with a QR code and a browser Print button. |
| **Access** | Authenticated user can view only their own bookings; admins can view any booking. |

### FR-13: Admin — Train Management

| Field | Description |
|-------|-------------|
| **Operations** | Create, Read, Update, Delete trains; query train counts by status (`GET /api/trains/counts`), train fleet capacity (`GET /api/trains/capacity`), and filter trains by type or status (`GET /api/trains/type/:type`, `GET /api/trains/status/:status`) |
| **Create Input** | train_number (unique), type (express/normal), driver_name, status |
| **Access** | **Admin: create, read, update, filter. Super Admin: delete.** |

### FR-14: Admin — Carriage Management

| Field | Description |
|-------|-------------|
| **Operations** | Create, Read, Delete carriages |
| **Create Input** | train_id (FK), carriage_number, class (economy/business/first), capacity |
| **Constraints** | Deleting a carriage cascades to delete all its seats |
| **Access** | Admin and Super Admin |

### FR-15: Admin — Station Management

| Field | Description |
|-------|-------------|
| **Operations** | Create, Read, Delete stations |
| **Create Input** | station_name, city, state |
| **Access** | Admin and Super Admin |

### FR-16: Admin — Route Management

| Field | Description |
|-------|-------------|
| **Operations** | Create, Read, Delete routes |
| **Create Input** | route_name, origin_station_id (FK), destination_station_id (FK), distance_km |
| **Access** | Admin and Super Admin |

### FR-17: Admin — Journey Management

| Field | Description |
|-------|-------------|
| **Operations** | Create, Read, Update, Delete journey instances |
| **Create Input** | train_id (FK), route_id (FK), departure_date_time, arrival_date_time, status |
| **Validation** | Departure must be in the future. Arrival must be after departure. |
| **Access** | **Admin: create and read only. Super Admin: create, read, update, and delete.** |
| **Design Rationale** | To preserve schedule integrity and prevent accidental alterations to active journeys with existing passenger reservations, modifying departure/arrival schedules or journey operational statuses is restricted to Super Administrators. Regular Administrators can schedule new journeys and view existing schedules, but any modification or deletion requires Super Admin privileges. |

### FR-18: Admin — User Management

| Field | Description |
|-------|-------------|
| **Operations** | Read all users, Delete a user |
| **Access** | Admin and Super Admin |

### FR-19: Admin — Dashboard & Reporting

| Field | Description |
|-------|-------------|
| **Display** | Aggregate fleet and operational statistics: total trains, active/maintenance train status breakdown (`GET /api/trains/counts`), fleet passenger capacity metrics (`GET /api/trains/capacity`), total journeys, total registered users, total bookings, and journey summary reports grouped by route |
| **Access** | Admin and Super Admin |

### FR-20: Role-Based Access Control

| Role | Permissions |
|------|-------------|
| **Guest (unauthenticated)** | View home page, register, login only |
| **Passenger** | Search journeys, filter results, view seats, book, view/cancel own bookings, view own tickets, manage profile, change password, delete own account, verify/resend OTP, logout |
| **Admin** | All Passenger permissions + create/read/update trains, view train fleet reports & counts, create/delete carriages/stations/routes, create journeys, view all bookings/users, cancel any user booking, view dashboard |
| **Super Admin** | All Admin permissions + delete trains, update journey schedules/status, delete journeys |

> [!IMPORTANT]
> Guests (unauthenticated users) **cannot** search for journeys or view seat availability. All search and booking endpoints require authentication.

---

## 8. Interface Requirements

### 8.1 User Interfaces

| Screen | Description |
|--------|-------------|
| **Home Page** | Hero section with an overview of services and a search form (origin, destination, date) directing to the search page |
| **Search Results Page** | List of journey cards showing: train type badge, origin → destination, departure/arrival times, duration, and a "Book Now" button. Sidebar filter panel for train type (express, normal), departure time slots, seat class, and price range. Pagination (5 per page). |
| **Journey Details / Seat Map** | Carriage tabs at the top. Visual seat grid: columns A/B on left, aisle in centre, columns C/D on right. Legend: green = available, amber = selected, red with X = booked. Selection panel on the right showing selected seats, price breakdown, and "Proceed to Book" button. |
| **Booking Flow (4-Step Wizard)** | Step 1: Route Summary. Step 2: Passenger Details (name + national ID per seat). Step 3: Payment Method selection (credit card form, wallet, cash). Step 4: Confirmation with booking details. |
| **My Bookings Page** | Filterable tabs based on derived status (All / Upcoming / Completed / Cancelled). Booking cards with status badge, route, date/time, and Cancel/View Details buttons. |
| **Booking Details / Ticket Page** | Styled printable ticket with: train name, route, date, departure/arrival times, passenger name, booking ID, total paid, payment status badge, QR code. Includes a Print button (opens browser print dialog). |
| **Profile Page** | Editable form fields for personal information. Password change section with current/new password fields. Delete account button with confirmation. |
| **Admin Dashboard** | Statistics cards for total trains, journeys, users, bookings, active vs maintenance train status breakdown, and fleet passenger capacity metrics. Journey reports table grouped by route. |
| **Admin Management Pages** | Tabular management pages for: Trains, Carriages, Stations, Routes, Journeys, Users. In the Journeys management page, Edit and Delete controls are accessible exclusively to Super Admins; regular Admins have Add and View capabilities. In the Trains page, Delete is restricted to Super Admin. |
| **Error Displays** | Toast notifications (react-hot-toast) for success (green) and error (red) messages. Access Denied page (HTTP 403). Not Found page (HTTP 404). |

**UI Standards:**
- All screens use a dark navy theme with glass-morphism effects
- Accent colours: Cyan (#00e5ff) for interactive elements, Amber (#f59e0b) for pricing/gold elements, Green (#4ade80) for success, Red (#ef4444) for errors
- Responsive layout supporting desktop and tablet viewports
- Smooth page transitions using Framer Motion animations

### 8.2 Software Interfaces

| Software Component | Interface Description |
|--------------------|----------------------|
| **MySQL 8 Database** | The backend connects via the mysql2/promise driver using a connection pool. All queries use parameterised statements to prevent SQL injection. |
| **Brevo (Sendinblue) Email API** | The backend sends transactional emails (welcome, OTP, account deletion) via the Brevo HTTP API using an API key |
| **React Router v6** | Client-side routing for SPA navigation without full page reloads |
| **bcryptjs** | Library used for password hashing (cost factor 10) |
| **jsonwebtoken** | Library used for JWT generation and verification |

### 8.3 Communication Interfaces

| Aspect | Specification |
|--------|--------------|
| **Protocol** | HTTP (development), HTTPS (production) |
| **Data Format** | JSON (Content-Type: application/json) |
| **Authentication** | JWT stored in HTTP-only, SameSite=Strict cookie named `accessToken` |
| **API Base URL** | `http://localhost:3000/api` (development) |
| **Email Protocol** | Brevo HTTP API (replaces SMTP for reliability) |
| **Character Encoding** | UTF-8 (utf8mb4 in database for full Unicode support including Arabic) |

---

## 9. Non-Functional Requirements

### 9.1 Performance Requirements

| ID | Requirement |
|----|-------------|
| NFR-P01 | The seat availability API shall respond within 2 seconds for journeys with up to 500 seats |
| NFR-P02 | The booking creation transaction shall complete within 3 seconds under normal load |
| NFR-P03 | The search results page shall render within 2 seconds after receiving API data |
| NFR-P04 | The system shall support at least 10 concurrent active booking sessions without response degradation or locking deadlocks |

### 9.2 Security Requirements

| ID | Requirement |
|----|-------------|
| NFR-S01 | All user passwords shall be stored as bcrypt hashes (cost factor ≥ 10); plaintext passwords shall never be stored or logged |
| NFR-S02 | JWT access tokens shall be stored in HTTP-only, SameSite=Strict cookies to prevent XSS-based token theft |
| NFR-S03 | All database queries shall use parameterised statements (prepared statements) to prevent SQL injection attacks |
| NFR-S04 | Role-based middleware shall be enforced at the route level for all admin endpoints before any controller logic executes |
| NFR-S05 | Ticket prices shall be computed exclusively on the server; any client-supplied price values shall be ignored |
| NFR-S06 | The password strength validator shall require: minimum 8 characters, at least one uppercase letter, one lowercase letter, one number, and one symbol |
| NFR-S07 | Error responses shall not expose internal system details (stack traces, SQL errors) to the client |

### 9.3 Reliability Requirements

| ID | Requirement |
|----|-------------|
| NFR-R01 | Booking creation shall use database transactions; a failure at any step shall cause a full rollback, leaving no partial data |
| NFR-R02 | The database shall enforce a UNIQUE constraint on (seat_id, journey_id) to prevent double-booking at the data layer |
| NFR-R03 | Booking cancellation shall atomically update both the booking record and all associated ticket records within a single transaction |

### 9.4 Usability Requirements

| ID | Requirement |
|----|-------------|
| NFR-U01 | A new user shall be able to complete the registration process within 2 minutes |
| NFR-U02 | A registered user shall be able to search for and complete a seat booking within 5 minutes |
| NFR-U03 | All error messages shall be descriptive enough for the user to understand what went wrong and how to correct it |
| NFR-U04 | Booked seats shall be visually distinct (red with X icon) from available seats (green) and selected seats (amber) on the seat map |

### 9.5 Maintainability Requirements

| ID | Requirement |
|----|-------------|
| NFR-M01 | Backend code shall be organised into three layers: Routes → Controllers → Repositories |
| NFR-M02 | Database schema changes shall be applied through versioned, re-runnable migration scripts (not ad-hoc manual changes) |
| NFR-M03 | Environment-specific configuration (database credentials, JWT secret, API keys) shall be stored in environment variables, never hard-coded in source code |
| NFR-M04 | Each API response shall follow a consistent JSON structure with a `success` boolean and a `message` string |

### 9.6 Portability Requirements

| ID | Requirement |
|----|-------------|
| NFR-PO01 | The web application shall function correctly on the latest versions of Chrome, Firefox, and Microsoft Edge |
| NFR-PO02 | The backend server shall run on any operating system with Node.js ≥ 18 and MySQL ≥ 8 installed |

---

## 10. System Models and Diagrams

### 10.1 Use Case Diagram

```mermaid
graph TB
    subgraph "Rail Egypt System"
        UC01["UC-01: View Home Page"]
        UC02["UC-02: Register Account"]
        UC03["UC-03: Login"]
        UC04["UC-04: Logout"]
        UC05a["UC-05a: Verify Email OTP"]
        UC05b["UC-05b: Resend Email OTP"]
        UC06["UC-06: Search & Filter Journeys"]
        UC07["UC-07: View Seat Map"]
        UC08["UC-08: Book Seats"]
        UC09["UC-09: View Booking History"]
        UC10["UC-10: Cancel Booking"]
        UC11["UC-11: View Ticket Details"]
        UC12["UC-12: Update Profile"]
        UC13["UC-13: Change Password"]
        UC14["UC-14: Delete Account"]
        UC15["UC-15: View Dashboard"]
        UC16["UC-16: Manage Trains (Create/Update)"]
        UC16b["UC-16b: Delete Train"]
        UC17["UC-17: Manage Carriages"]
        UC18["UC-18: Manage Stations"]
        UC19["UC-19: Manage Routes"]
        UC20a["UC-20a: Create Journey"]
        UC20b["UC-20b: Update & Delete Journey"]
        UC21["UC-21: Manage Users"]
        UC22["UC-22: View All Bookings"]
    end

    Guest(("👤 Guest"))
    Passenger(("👤 Passenger"))
    Admin(("👤 Admin"))
    SuperAdmin(("👤 Super Admin"))
    EmailService(("📧 Brevo Email Service"))

    Guest --> UC01
    Guest --> UC02
    Guest --> UC03

    Passenger --> UC04
    Passenger --> UC05a
    Passenger --> UC05b
    Passenger --> UC06
    Passenger --> UC08
    Passenger --> UC09
    Passenger --> UC10
    Passenger --> UC11
    Passenger --> UC12
    Passenger --> UC13
    Passenger --> UC14

    UC08 -. "<<include>>" .-> UC07

    Admin -.->|"▷ generalizes"| Passenger
    SuperAdmin -.->|"▷ generalizes"| Admin

    Admin --> UC15
    Admin --> UC16
    Admin --> UC17
    Admin --> UC18
    Admin --> UC19
    Admin --> UC20a
    Admin --> UC21
    Admin --> UC22

    SuperAdmin --> UC16b
    SuperAdmin --> UC20b

    UC02 --- EmailService
    UC05a --- EmailService
    UC05b --- EmailService
    UC14 --- EmailService
```

**Use Case Relationships & Rationale:**
- **Actor Generalization:** `Super Admin` generalizes `Admin`, and `Admin` generalizes `Passenger`. An Admin inherits all Passenger capabilities (booking, profile, viewing tickets), and a Super Admin inherits all Admin capabilities.
- **Includes:** `UC-08: Book Seats` **includes** `UC-07: View Seat Map` because a passenger cannot complete a seat reservation without first viewing and selecting seats on the carriage seat map.
- **Privilege Partitioning:** `UC-20a (Create Journey)` is accessible to regular Admins, whereas `UC-20b (Update & Delete Journey)` and `UC-16b (Delete Train)` are restricted exclusively to Super Admins.
- **Secondary Actor:** `Brevo Email Service` is an external system actor communicating with the system to deliver registration welcome emails with OTP, resend OTP codes, and confirm account deletion.

#### Standard UML (PlantUML) Specification
*You can copy the code below into [PlantUML / PlantText](http://www.plantuml.com/plantuml) or StarUML to generate the formal standard UML diagram with stick figures and boundary boxes:*

```plantuml
@startuml
left to right direction
skinparam packageStyle rectangle

actor "Guest" as guest
actor "Passenger" as passenger
actor "Admin" as admin
actor "Super Admin" as superAdmin
actor "Brevo Email Service" as email <<system>>

passenger -up-|> guest : <<authenticated>>
admin -up-|> passenger
superAdmin -up-|> admin

rectangle "Rail Egypt System" {
  usecase "UC-01: View Home Page" as UC01
  usecase "UC-02: Register Account" as UC02
  usecase "UC-03: Login" as UC03
  usecase "UC-04: Logout" as UC04
  usecase "UC-05a: Verify Email OTP" as UC05a
  usecase "UC-05b: Resend Email OTP" as UC05b
  usecase "UC-06: Search & Filter Journeys" as UC06
  usecase "UC-07: View Seat Map" as UC07
  usecase "UC-08: Book Seats" as UC08
  usecase "UC-09: View Booking History" as UC09
  usecase "UC-10: Cancel Booking" as UC10
  usecase "UC-11: View Ticket Details" as UC11
  usecase "UC-12: Update Profile" as UC12
  usecase "UC-13: Change Password" as UC13
  usecase "UC-14: Delete Account" as UC14

  usecase "UC-15: View Dashboard" as UC15
  usecase "UC-16: Manage Trains (Create/Update)" as UC16
  usecase "UC-16b: Delete Train" as UC16b
  usecase "UC-17: Manage Carriages" as UC17
  usecase "UC-18: Manage Stations" as UC18
  usecase "UC-19: Manage Routes" as UC19
  usecase "UC-20a: Create Journey" as UC20a
  usecase "UC-20b: Update & Delete Journey" as UC20b
  usecase "UC-21: Manage Users" as UC21
  usecase "UC-22: View All Bookings" as UC22
}

guest --> UC01
guest --> UC02
guest --> UC03

passenger --> UC04
passenger --> UC05a
passenger --> UC05b
passenger --> UC06
passenger --> UC08
passenger --> UC09
passenger --> UC10
passenger --> UC11
passenger --> UC12
passenger --> UC13
passenger --> UC14

UC08 ..> UC07 : <<include>>

admin --> UC15
admin --> UC16
admin --> UC17
admin --> UC18
admin --> UC19
admin --> UC20a
admin --> UC21
admin --> UC22

superAdmin --> UC16b
superAdmin --> UC20b

UC02 -- email
UC05a -- email
UC05b -- email
UC14 -- email
@enduml
```

### 10.2 Class Diagram

```mermaid
classDiagram
    class User {
        +int user_id PK
        +String first_name
        +String last_name
        +String full_name
        +String email
        +String password_hash
        +String national_id
        +String phone
        +Date birth_date
        +String role
        +Boolean is_verified
        +String OTPCode
        +register()
        +login()
        +logout()
        +updateProfile()
        +changePassword()
        +deleteAccount()
    }

    class Train {
        +int train_id PK
        +String train_number
        +String type
        +String driver_name
        +String status
    }

    class Carriage {
        +int carriage_id PK
        +int train_id FK
        +String carriage_number
        +String class
        +int capacity
    }

    class Seat {
        +int seat_id PK
        +int carriage_id FK
        +String seat_number
        +String seat_type
    }

    class Station {
        +int station_id PK
        +String station_name
        +String city
        +String state
    }

    class Route {
        +int route_id PK
        +String route_name
        +int origin_station_id FK
        +int destination_station_id FK
        +Decimal distance_km
    }

    class JourneyInstance {
        +int journey_id PK
        +int train_id FK
        +int route_id FK
        +DateTime departure_date_time
        +DateTime arrival_date_time
        +String status
    }

    class Booking {
        +int booking_id PK
        +int user_id FK
        +Timestamp booking_date
        +Decimal total_amount
        +String payment_status
        +String payment_method
        +String payment_transaction_id
        +String status
        +cancel()
    }

    class Ticket {
        +int ticket_id PK
        +int booking_id FK
        +int journey_id FK
        +int seat_id FK
        +String passenger_name
        +String passenger_national_id
        +Decimal price_paid
        +String status
    }

    User "1" --> "*" Booking : makes
    Booking "1" --> "*" Ticket : contains
    Ticket "*" --> "1" JourneyInstance : for journey
    Ticket "*" --> "1" Seat : reserves
    JourneyInstance "*" --> "1" Train : uses
    JourneyInstance "*" --> "1" Route : follows
    Route "*" --> "1" Station : origin
    Route "*" --> "1" Station : destination
    Train "1" --> "*" Carriage : has
    Carriage "1" --> "*" Seat : contains
```

### 10.3 Sequence Diagram — Book a Seat

```mermaid
sequenceDiagram
    actor P as Passenger
    participant F as Frontend SPA
    participant B as Backend API
    participant DB as MySQL Database

    P->>F: Search journeys (origin, destination, date)
    F->>B: GET /journeys/search?from=...&to=...
    B->>B: Verify JWT (auth middleware)
    B->>DB: SELECT journeys with route/station joins
    DB-->>B: Journey rows
    B-->>F: JSON journey list
    F-->>P: Display search results

    P->>F: Click "Book Now" on a journey
    F->>B: GET /journeys/:id/seats
    B->>DB: SELECT seats LEFT JOIN tickets
    DB-->>B: Seat rows with availability status
    B-->>F: JSON seat list
    F-->>P: Display interactive seat map

    P->>F: Select seats, enter passenger details
    P->>F: Choose payment method, click Confirm

    F->>B: POST /bookings (journey_id, seats[], payment_method)
    B->>B: Validate payment_method and transaction_id
    B->>B: Calculate price server-side (distance × 0.50 EGP/km)
    B->>DB: BEGIN TRANSACTION
    B->>DB: SELECT ... FOR UPDATE (lock selected seats)
    DB-->>B: No conflicts found

    B->>DB: INSERT INTO booking (status='pending', payment_status='paid')
    DB-->>B: booking_id

    B->>DB: INSERT INTO ticket (status='valid') × N seats
    DB-->>B: ticket_ids

    B->>DB: COMMIT
    B-->>F: HTTP 201 - booking_id, booking details
    F-->>P: Display confirmation page (Step 4)
```

### 10.4 Sequence Diagram — Cancel a Booking

```mermaid
sequenceDiagram
    actor U as User (Passenger / Admin)
    participant F as Frontend SPA
    participant B as Backend API
    participant DB as MySQL Database

    U->>F: Click "Cancel" on a booking
    F->>B: PUT /bookings/:id/cancel
    B->>B: Verify JWT, extract role and user_id
    alt User has role Admin or Super Admin
        B->>DB: SELECT booking WHERE booking_id (Admin can cancel any booking)
    else User has role Passenger
        B->>DB: SELECT booking WHERE booking_id AND user_id (Ownership check)
    end
    DB-->>B: Booking record found, status != 'cancelled'

    B->>DB: BEGIN TRANSACTION
    B->>DB: UPDATE booking SET status='cancelled', payment_status='cancelled'
    B->>DB: UPDATE ticket SET status='cancelled' WHERE booking_id=?
    B->>DB: COMMIT
    B-->>F: HTTP 200 "Booking cancelled successfully"
    F-->>U: Update card status to "Cancelled", show success toast
```

### 10.5 Activity Diagram — Complete Booking Flow

```mermaid
flowchart TD
    A([Start]) --> B[Search for Journeys]
    B --> C[Browse Search Results]
    C --> D[Select a Journey]
    D --> E[View Seat Map by Carriage]
    E --> F[Select Available Seats]
    F --> G{At least 1 seat selected?}
    G -- No --> F
    G -- Yes --> H[Enter Passenger Details for Each Seat]
    H --> I{All fields valid?}
    I -- No --> J[Show Validation Error Toast]
    J --> H
    I -- Yes --> K[Select Payment Method]
    K --> L[Confirm Payment]
    L --> M{Server: Seats still available?}
    M -- No --> N["Show Conflict Error (HTTP 409)"]
    N --> O([End])
    M -- Yes --> P["Create Booking + Tickets (Transaction)"]
    P --> Q[Show Confirmation Page with Summary]
    Q --> O
```

### 10.6 State Diagram — Booking Lifecycle

```mermaid
stateDiagram-v2
    [*] --> pending : Booking created via POST /bookings
    pending --> cancelled : User or Admin cancels booking
    cancelled --> [*] : Booking revoked
    pending --> [*] : Journey departure passes (Derived: Completed)
```

> [!NOTE]
> The database stores the booking status as `pending` while active, or `cancelled` if revoked. The frontend dynamically categorizes active bookings as `Upcoming` or `Completed` based on the journey departure timestamp relative to the current wall-clock time.

### 10.7 State Diagram — Ticket Lifecycle

```mermaid
stateDiagram-v2
    [*] --> valid : Ticket created during booking
    valid --> cancelled : Parent booking is cancelled
    cancelled --> valid : Same seat re-booked by new booking (reactivated)
    valid --> [*] : Journey completed
    cancelled --> [*] : Record archived
```

---

## 11. System Evolution

This section describes the fundamental assumptions underlying the current system and anticipates future changes.

**Current Assumptions:**
- The system operates as a prototype with simulated payment processing
- All seat prices use a flat economy rate (EGP 0.50/km) regardless of carriage class
- All data is stored in a single MySQL database on a single server
- Train schedules are managed manually by administrators
- User accounts are fully functional immediately after registration (OTP is optional verification)

**Anticipated Future Enhancements:**

| ID | Enhancement | Rationale |
|----|-------------|-----------|
| EV-01 | Integration with a real payment gateway (e.g., PayMob, Stripe) | To enable actual financial transactions; this would introduce a `confirmed` booking status upon successful gateway callback |
| EV-02 | Real-time seat locking during checkout (via WebSocket) | To prevent the scenario where a seat becomes unavailable between selection and payment confirmation |
| EV-03 | Mobile application (React Native) | To serve passengers who prefer mobile apps. The existing REST API can be reused without modification. |
| EV-04 | Real-time GPS-based train tracking | To show passengers the live location of their train |
| EV-05 | Push notifications for journey status changes | To alert passengers about delays or cancellations |
| EV-06 | Loyalty points and discount system | To reward frequent travellers and increase customer retention |
| EV-07 | Client-side/server-side PDF ticket export | Generate downloadable PDF e-tickets with embedded barcode/QR code for offline storage and printing |
| EV-08 | Multi-language support (Arabic / English) | To serve the broader Egyptian population |
| EV-09 | Per-carriage-class dynamic pricing | Currently all seats use the economy rate. A future version should look up the actual carriage class (economy/business/first) during booking and apply the corresponding rate (EGP 0.50, 1.00, or 1.50 per km). |
| EV-10 | Station Staff verification portal | A dedicated interface for station employees to scan QR codes and verify passenger tickets |

**Design for Evolvability:**
- The 3-tier architecture ensures the frontend can be replaced (e.g., with a mobile app) without changing the backend
- Environment variables for pricing rates allow adjustments without redeployment
- The modular Routes → Controllers → Repositories pattern allows new features to be added without modifying existing code
- The database uses InnoDB with foreign keys, making schema migrations straightforward
- The system should function correctly on any future operating system version that supports Node.js and MySQL

---

## 12. Time Plan

### 12.1 Work Breakdown Structure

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

### 12.2 Gantt Chart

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

### 12.3 Milestones

| # | Milestone | Target Date | Deliverable |
|---|-----------|-------------|-------------|
| M1 | Project Kick-off | Week 1 | Team formed, tools set up |
| M2 | Requirements Freeze | Week 4 | SRS v1.0 approved |
| M3 | Working Prototype | Week 10 | Fully integrated system |
| M4 | Testing Complete | Week 12 | Test report with all test cases |
| M5 | Final Submission | Week 13 | Complete report with documentation |

---

## 13. Appendices

### Appendix A — Complete API Endpoint Reference

| Method | Endpoint | Access Level | Description |
|--------|----------|-------------|-------------|
| POST | /api/auth/register | Public | Register a new passenger account |
| POST | /api/auth/login | Public | Log in; sets the HttpOnly `accessToken` cookie |
| POST | /api/auth/logout | Public | Clear the `accessToken` cookie |
| POST | /api/auth/forgot-password | Public | Email a password-reset code |
| POST | /api/auth/reset-password | Public | Reset the password with the emailed code |
| GET | /api/auth/is-authenticated | Authenticated | Current session user |
| GET | /api/auth/profile | Authenticated | Retrieve own profile |
| PUT | /api/auth/profile | Authenticated | Update own profile (email cannot change) |
| PUT | /api/auth/change-password | Authenticated | Change password (`current_password`, `new_password`) |
| POST | /api/auth/generate-otp | Authenticated | Generate and send OTP email |
| POST | /api/auth/verify-otp | Authenticated | Verify submitted OTP code |
| DELETE | /api/auth/delete-account | Authenticated | Permanently delete own account |
| GET | /api/journeys/search | Authenticated | Upcoming scheduled journeys; optional `from`, `to` (cities), `date` |
| GET | /api/journeys | Authenticated | List all journey instances |
| GET | /api/journeys/:id | Authenticated | Journey details |
| GET | /api/journeys/:id/seats | Authenticated | Seat availability for a journey |
| GET | /api/journeys/count | Admin | Journey count per train |
| GET | /api/journeys/reports | Admin | Journey report grouped by route |
| POST | /api/journeys | Admin | Create a journey |
| PUT | /api/journeys/:id | **Super Admin** | Update a journey (partial) |
| DELETE | /api/journeys/:id | **Super Admin** | Delete a journey |
| GET | /api/trains | Admin | List trains |
| GET | /api/trains/type/:type | Admin | Filter trains by type (express, normal) |
| GET | /api/trains/status/:status | Admin | Filter trains by status |
| GET | /api/trains/counts | Admin | Train count statistics |
| GET | /api/trains/capacity | Admin | Train capacity report |
| POST | /api/trains | Admin | Create a train |
| PUT | /api/trains/:id | Admin | Update a train |
| DELETE | /api/trains/:id | **Super Admin** | Delete a train |
| POST | /api/bookings | Authenticated | Book seats (server computes the price) |
| GET | /api/bookings/history/user | Authenticated | Own booking history |
| GET | /api/bookings/history | Admin | All bookings |
| GET | /api/bookings/:id | Owner or Admin | Booking tickets (one row per seat) |
| PUT | /api/bookings/:id/cancel | Owner or Admin | Cancel a booking (passengers: upcoming journeys only) |
| PUT | /api/bookings/:id | Admin | Update a booking's payment fields |
| DELETE | /api/bookings/:id | Admin | Delete a booking |
| GET | /api/tickets | Admin | List all tickets |
| GET | /api/tickets/bookings | Admin | Tickets with booking details |
| GET | /api/tickets/:id | Owner or Admin | Ticket details |
| PUT | /api/tickets/:id | Admin | Update a ticket's status |
| DELETE | /api/tickets/:id | Admin | Delete a ticket |
| GET | /api/carriages | Admin | List all carriages |
| GET | /api/carriages/classes | Admin | Carriage count per class |
| GET | /api/carriages/train/:trainId | Admin | Carriages of a train |
| POST | /api/carriages | Admin | Create a carriage with its seats |
| DELETE | /api/carriages/:id | Admin | Delete a carriage |
| GET | /api/seats/availability | Authenticated | Seat availability |
| GET | /api/stations | Public | List all stations |
| GET | /api/stations/report | Admin | Station count per city |
| POST | /api/stations | Admin | Create a station |
| PUT | /api/stations/:id | Admin | Update a station |
| DELETE | /api/stations/:id | Admin | Delete a station |
| GET | /api/routes | Authenticated | List all routes |
| GET | /api/routes/details | Authenticated | Routes with origin/destination stations |
| GET | /api/routes/recommend | Authenticated | Smart route recommendations |
| GET | /api/routes/delay-heatmap | Authenticated | Predicted delay heatmap |
| POST | /api/routes | Admin | Create a route |
| DELETE | /api/routes/:id | Admin | Delete a route |
| GET | /api/users | Admin | List all users |
| GET | /api/users/report | Admin | Booking/payment report |
| DELETE | /api/users/:id | Admin | Delete a user (admins only by a Super Admin) |

All responses use the envelope `{ "success": boolean, "message": string, "data": any }` (NFR-M04).

### Appendix B — Pricing Configuration

**Current Version (v1.0):**

All seats are priced using the **economy rate** regardless of carriage class:

| Metric | Value |
|--------|-------|
| Rate per km | EGP 0.50 |
| Minimum price per seat | EGP 10.00 |
| Cairo – Alexandria (225 km) | EGP 112.50 |
| Cairo – Luxor (700 km) | EGP 350.00 |
| Cairo – Aswan (900 km) | EGP 450.00 |
| Alexandria – Mansoura (150 km) | EGP 75.00 |

**Future Version (EV-09) — planned per-class rates:**

| Class | Rate (EGP per km) |
|-------|-------------------|
| Economy | 0.50 |
| Business | 1.00 |
| First Class | 1.50 |

Pricing rates are configurable via environment variables: `PRICE_ECONOMY_PER_KM`, `PRICE_BUSINESS_PER_KM`, `PRICE_FIRST_PER_KM`, `PRICE_MIN_SEAT`.

### Appendix C — Database Entity-Relationship Summary

```
users (1) ──────────────── (N) booking
booking (1) ─────────────── (N) ticket
ticket (N) ──────────────── (1) journey_instance
ticket (N) ──────────────── (1) seat
journey_instance (N) ───── (1) train
journey_instance (N) ───── (1) route
route (N) ───────────────── (1) station [as origin]
route (N) ───────────────── (1) station [as destination]
train (1) ───────────────── (N) carriage
carriage (1) ────────────── (N) seat
```

**Key Database Constraints:**
- `users.email` — UNIQUE
- `train.train_number` — UNIQUE
- `carriage (train_id, carriage_number)` — UNIQUE
- `ticket (seat_id, journey_id)` — UNIQUE (prevents double-booking)
- `journey_instance` — CHECK (arrival_date_time > departure_date_time)
- All tables use InnoDB engine with utf8mb4 collation

### Appendix D — Current Data Summary

| Entity | Records | Examples |
|--------|---------|---------|
| Trains | 3 | T001 (Express, Active), T002 (Normal, Maintenance), T003 (Express, Delayed) |
| Stations | 5 | Cairo Station, Sidi Gaber (Alexandria), Aswan, Luxor, Mansoura |
| Routes | 4 | Cairo–Alexandria (225 km), Cairo–Aswan (900 km), Cairo–Luxor (700 km), Alexandria–Mansoura (150 km) |
| Carriages | 5 | 2 per T001, 1 per T002, 2 per T003; classes: economy and first |
| Seats | 240 | 48 seats per carriage (rows 1–12, columns A/B/C/D) |
| Users | 7 | 1 admin, 6 passengers |

---

## 14. References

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

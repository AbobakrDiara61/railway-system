# Rail Egypt — User Acceptance Test (UAT) Checklist

**Purpose.** Team members, acting as passengers and administrators, check that the delivered system meets the user objectives and SRS scenarios. The checklist covers what the automated tests do not: the administration screens, e-mail flows, usability times and other browsers. See the [traceability matrix](TRACEABILITY_MATRIX.md).

**Setup.**
1. Start the stack with `docker compose up -d --build` and open http://localhost:5173.
2. For UAT-03 and UAT-04, set `BREVO_API_KEY` and `SMTP_SENDER` in `.env` so e-mails are sent.
3. Use these accounts:

| Account | E-mail | Password |
|---|---|---|
| Super admin | `admin@rail.eg` | `Admin123!` |
| Admin | `manager@rail.eg` | `Admin123!` |
| Passenger | `passenger@rail.eg` | `Passenger123!` |

**How to record.**
- Tick **Pass** or **Fail** for each item.
- For timed items, write the time taken.
- Report every failure as a defect in [DEFECT_LOG.md](DEFECT_LOG.md) and write its DEF id in *Notes*.

## Passenger

| ID | Scenario / requirement | Steps | Expected result | Pass | Fail | Notes |
|---|---|---|---|---|---|---|
| UAT-01 | Scenario 1 and 2; FR-01, FR-02; NFR-U01, NFR-U03 | Start a timer. Register a new account through the four steps, then sign out and sign in. Also try a weak password and a 13-digit national ID once | Done within **2 minutes**; each wrong input shows a message that says how to fix it | ☐ | ☐ | Time: |
| UAT-02 | Scenarios 3, 4 and 5; FR-07 … FR-12; NFR-U02, NFR-U04 | Start a timer. Search Cairo → Alexandria for tomorrow, choose 2 seats, enter both passengers, pay. Open the ticket and print it. In My Trips, find the booking, check the expected-delay line and the notification bell, then cancel it | Booked within **5 minutes**; seat colours are clear (green free, amber selected, red with X booked); the print shows the ticket only; after cancelling, the booking is under *Cancelled* | ☐ | ☐ | Time: |
| UAT-03 | FR-04 *(needs Brevo)* | Profile → Verify: request a code and enter it from the e-mail. Then enter a wrong code | The right code verifies the account; a wrong code is refused and a new code must be requested | ☐ | ☐ | |
| UAT-04 | FR-21 *(needs Brevo)* | Sign in page → Forgot password: open the link in the e-mail, set a new password, sign in with it | The new password works; the link cannot be used a second time | ☐ | ☐ | |
| UAT-05 | FR-05, FR-06 | Profile: change name and phone, reload the page. Change the password (try a wrong current password once), then sign in with the new one | Changes stay after reload; a wrong current password is refused; the new password works | ☐ | ☐ | |
| UAT-06 | FR-05 | Profile → Delete account on a throw-away account that has a booking | Account and bookings are removed; signing in again fails | ☐ | ☐ | |
| UAT-14 | FR-22, FR-23 | Smart Route: Cairo → Aswan. Move the weight sliders, open an alternative, play the search replay, open the delay heatmap | Routes and Pareto options appear; changing the weights changes the order; the replay runs; the heatmap shows delays by station and hour | ☐ | ☐ | |
| UAT-16 | Scenario 7; FR-25 | Ask the assistant: "trains from Cairo to Luxor tomorrow", "why that one?", "my bookings" | Useful answers; the follow-up reuses the stations; only your own bookings are shown | ☐ | ☐ | |

## Administrator

| ID | Scenario / requirement | Steps | Expected result | Pass | Fail | Notes |
|---|---|---|---|---|---|---|
| UAT-07 | FR-13 | As **admin**: add a train, edit its driver, try to delete it. As **super admin**: delete it. Try a duplicate train number | The admin cannot delete; the super admin can; a duplicate number is refused | ☐ | ☐ | |
| UAT-08 | FR-14 | Add a carriage (capacity 40) to the new train; edit its class; open the seat map of a journey on that train | 40 seats appear on the seat map; the edit is saved | ☐ | ☐ | |
| UAT-09 | FR-15; NFR-R06 | Add a station, edit it, delete it. Then try to delete *Cairo Ramses* | The new station is deleted; Cairo Ramses is refused with a message (still used by routes) | ☐ | ☐ | |
| UAT-10 | FR-16 | Add a route between two stations with its distance; edit the distance | The route is listed with the new distance; its journeys use the new price | ☐ | ☐ | |
| UAT-11 | Scenario 6; FR-17 | As super admin: create a journey; edit its time; cancel it; restore it. Then create a second journey on the same train at the same time | Each change is saved; the overlapping journey is refused with 409 | ☐ | ☐ | |
| UAT-12 | FR-18 | Users: search for a user, view them, delete a throw-away passenger | The list is filled; the deleted user can no longer sign in | ☐ | ☐ | |
| UAT-13 | FR-19 | Dashboard: compare the totals with the Trains, Journeys and Bookings pages | The figures agree; the charts show data | ☐ | ☐ | |
| UAT-15 | FR-24 | Bookings: find a passenger's booking, correct one ticket's status, then cancel a booking | The booking total and status stay consistent; the passenger sees the change in My Trips | ☐ | ☐ | |

## Portability

| ID | Requirement | Steps | Expected result | Pass | Fail | Notes |
|---|---|---|---|---|---|---|
| UAT-17 | NFR-PO01 | Repeat UAT-02 in Firefox and in Microsoft Edge, and once with the browser 390 px wide (phone) | Works the same; no broken layout | ☐ | ☐ | Browsers: |

## Sign-off

The system is accepted when every item passes, or each failure has a DEF entry that the team agrees does not block delivery.

| Name | Role | Items run | Result | Signature | Date |
|---|---|---|---|---|---|
| | Tester (passenger items) | | | | |
| | Tester (administrator items) | | | | |
| | Team lead | | | | |

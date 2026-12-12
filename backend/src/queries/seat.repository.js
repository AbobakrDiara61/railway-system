import { query } from "../config/db.js";

export const retrieveAllSeats = () =>
    query(`SELECT * FROM seat ORDER BY carriage_id, seat_id`);

export const retrieveSeatsCountsPerCarriage = () =>
    query(`SELECT carriage_id, COUNT(*) AS seat_count FROM seat GROUP BY carriage_id`);

export const retrieveSeatCarriageTrainDetails = () =>
    query(`
        SELECT t.train_id, t.train_number, c.carriage_id, c.carriage_number, c.class,
               s.seat_id, s.seat_number, s.seat_type
        FROM train t
        JOIN carriage c ON c.train_id = t.train_id
        JOIN seat s     ON s.carriage_id = c.carriage_id
        ORDER BY t.train_number, c.carriage_number, s.seat_id`);

// Booked / available counts per carriage; journeyId is optional (null = every journey).
export const retrieveSeatsAvailability = (journeyId = null) =>
    query(`
        SELECT j.journey_id, t.train_number, c.carriage_number, c.class,
               COUNT(s.seat_id)                                   AS total_seats,
               COUNT(CASE WHEN tk.ticket_id IS NULL THEN 1 END)   AS available_seats,
               COUNT(tk.ticket_id)                                AS used_seats
        FROM carriage c
        JOIN seat s             ON s.carriage_id = c.carriage_id
        JOIN train t            ON t.train_id    = c.train_id
        JOIN journey_instance j ON j.train_id    = t.train_id
        LEFT JOIN ticket tk     ON tk.seat_id    = s.seat_id
                               AND tk.journey_id = j.journey_id
                               AND tk.status    <> 'cancelled'
        ${journeyId ? 'WHERE j.journey_id = ?' : ''}
        GROUP BY j.journey_id, c.carriage_id
        ORDER BY j.journey_id, c.carriage_id`,
        journeyId ? [journeyId] : []);

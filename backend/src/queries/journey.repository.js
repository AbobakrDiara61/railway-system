import { query, queryOne, execute } from "../config/db.js";
import { RUNNING_TRAIN_STATUSES } from '../config/constants.js';

// Journey + train + route + both stations. Train columns are aliased so they
// never overwrite journey columns with the same name (e.g. `status`).
const JOURNEY_DETAILS_SELECT = `
    SELECT j.*,
           t.train_number, t.type AS train_type, t.status AS train_status,
           r.route_name, r.distance_km,
           s1.station_name AS origin_station_name, s1.city AS origin_city,
           s2.station_name AS destination_station_name, s2.city AS destination_city
    FROM journey_instance j
    JOIN train t    ON t.train_id = j.train_id
    JOIN route r    ON r.route_id = j.route_id
    JOIN station s1 ON s1.station_id = r.origin_station_id
    JOIN station s2 ON s2.station_id = r.destination_station_id`;

export const retrieveAllJourneys = () =>
    query(`${JOURNEY_DETAILS_SELECT} ORDER BY j.departure_date_time`);

export const retrieveJourneyById = (id) =>
    queryOne(`${JOURNEY_DETAILS_SELECT} WHERE j.journey_id = ?`, [id]);

/**
 * FR-07 search. Every filter is optional: with none, all upcoming scheduled
 * journeys are returned. Only future departures are ever bookable.
 */
export const searchJourneys = ({ originCity, destinationCity, date } = {}) => {
    const conditions = [`j.status = 'scheduled'`, 'j.departure_date_time > NOW()', 't.status IN (?)'];
    const params = [RUNNING_TRAIN_STATUSES];
    if (originCity)      { conditions.push('s1.city = ?'); params.push(originCity); }
    if (destinationCity) { conditions.push('s2.city = ?'); params.push(destinationCity); }
    if (date)            { conditions.push('DATE(j.departure_date_time) = ?'); params.push(date); }
    // seat_classes: the carriage classes the train offers, for the client-side class filter.
    return query(
        `SELECT details.*,
                (SELECT GROUP_CONCAT(DISTINCT c.class ORDER BY c.class)
                 FROM carriage c WHERE c.train_id = details.train_id) AS seat_classes
         FROM (${JOURNEY_DETAILS_SELECT} WHERE ${conditions.join(' AND ')}) AS details
         ORDER BY details.departure_date_time`,
        params,
    );
};

// FR-19: journey summary report grouped by route.
export const retrieveJourneysReports = () =>
    query(`
        SELECT r.route_id, r.route_name,
               s1.station_name AS origin, s2.station_name AS destination,
               COUNT(j.journey_id)                                    AS journey_count,
               COUNT(CASE WHEN j.status = 'scheduled' THEN 1 END)     AS scheduled_count,
               COUNT(CASE WHEN j.status = 'completed' THEN 1 END)     AS completed_count,
               COUNT(DISTINCT j.train_id)                             AS train_count
        FROM route r
        JOIN station s1 ON s1.station_id = r.origin_station_id
        JOIN station s2 ON s2.station_id = r.destination_station_id
        LEFT JOIN journey_instance j ON j.route_id = r.route_id
        GROUP BY r.route_id, r.route_name, s1.station_name, s2.station_name
        ORDER BY r.route_name`);

export const retrieveJourneysCountPerTrain = () =>
    query(`
        SELECT t.train_id, t.train_number, COUNT(*) AS journey_count
        FROM journey_instance j
        JOIN train t ON t.train_id = j.train_id
        GROUP BY t.train_id, t.train_number`);

// FR-08: every seat of the journey's train; booked = a non-cancelled ticket exists.
export const retrieveJourneySeats = (journeyId) =>
    query(`
        SELECT s.seat_id, s.seat_number, s.seat_type,
               c.carriage_id, c.carriage_number, c.class,
               t.train_number,
               CASE WHEN tk.ticket_id IS NULL THEN 'available' ELSE 'booked' END AS status
        FROM journey_instance j
        JOIN train t    ON t.train_id = j.train_id
        JOIN carriage c ON c.train_id = t.train_id
        JOIN seat s     ON s.carriage_id = c.carriage_id
        LEFT JOIN ticket tk ON tk.seat_id = s.seat_id
                           AND tk.journey_id = j.journey_id
                           AND tk.status <> 'cancelled'
        WHERE j.journey_id = ?
        ORDER BY c.carriage_number, s.seat_id`, [journeyId]);

export const createJourney = async ({ train_id, route_id, departure_date_time, arrival_date_time, status }) =>
    (await execute(
        `INSERT INTO journey_instance (train_id, route_id, departure_date_time, arrival_date_time, status)
         VALUES (?, ?, ?, ?, ?)`,
        [train_id, route_id, departure_date_time, arrival_date_time, status],
    )).insertId;

// Partial update: omitted fields keep their current value.
export const updateJourney = async (id, { departure_date_time, arrival_date_time, status }) =>
    (await execute(
        `UPDATE journey_instance
         SET departure_date_time = COALESCE(?, departure_date_time),
             arrival_date_time   = COALESCE(?, arrival_date_time),
             status              = COALESCE(?, status)
         WHERE journey_id = ?`,
        [departure_date_time ?? null, arrival_date_time ?? null, status ?? null, id],
    )).affectedRows;

// A train cannot run two journeys at once (cancelled journeys don't count).
export const trainHasOverlappingJourney = async ({ train_id, departure, arrival, excludeJourneyId = null }) =>
    Boolean(await queryOne(
        `SELECT 1 FROM journey_instance
         WHERE train_id = ? AND status <> 'cancelled'
           AND departure_date_time < ? AND arrival_date_time > ?
           AND (? IS NULL OR journey_id <> ?)
         LIMIT 1`,
        [train_id, arrival, departure, excludeJourneyId, excludeJourneyId],
    ));

export const deleteJourney = async (journeyId) =>
    (await execute(`DELETE FROM journey_instance WHERE journey_id = ?`, [journeyId])).affectedRows;

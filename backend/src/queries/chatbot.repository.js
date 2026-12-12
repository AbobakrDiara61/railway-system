import pool from '../config/db.js';
import { retrieveBookingHistoryForUser } from './booking.repository.js';
import { recommendRoutesFromDb, getDelayHeatmapFromDb } from '../services/routePlanner.service.js';
import { getBatchExpectedDelays } from '../services/aiDelay.service.js';

/**
 * Read functions the assistant may call. This is the whole of its access to
 * application data, and none of it accepts SQL or free text from a chat
 * message: the service passes station ids it resolved and the id of the
 * signed-in user.
 */

export const retrieveStationList = async () => {
    const [rows] = await pool.query('SELECT station_id, station_name, city FROM station ORDER BY station_id');
    return rows;
};

/**
 * Direct journeys, optionally filtered by origin, destination and date.
 * Every status is returned, so a cancelled journey can be reported as one.
 */
export const retrieveDepartures = async ({ fromId = null, toId = null, date = null, limit = 5, now = new Date() }) => {
    const conditions = [];
    const params = [];
    if (fromId) {
        conditions.push('r.origin_station_id = ?');
        params.push(fromId);
    }
    if (toId) {
        conditions.push('r.destination_station_id = ?');
        params.push(toId);
    }
    if (date) {
        conditions.push('DATE(j.departure_date_time) = ?');
        params.push(date);
    } else {
        conditions.push('j.departure_date_time > ?');
        params.push(now);
    }

    const [rows] = await pool.query(
        `SELECT (j.departure_date_time <= ?) AS has_departed,
                j.journey_id, j.status, j.departure_date_time, j.arrival_date_time,
                j.route_id, r.route_name, r.distance_km,
                s1.city AS origin_city, s2.city AS destination_city,
                t.train_number, t.type AS train_type,
                (SELECT COUNT(*)
                 FROM carriage c
                 JOIN seat st ON st.carriage_id = c.carriage_id
                 LEFT JOIN ticket tk
                     ON tk.seat_id = st.seat_id
                    AND tk.journey_id = j.journey_id
                    AND tk.status <> 'cancelled'
                 WHERE c.train_id = j.train_id
                   AND tk.ticket_id IS NULL) AS available_seats
         FROM journey_instance j
         JOIN route r ON r.route_id = j.route_id
         JOIN station s1 ON s1.station_id = r.origin_station_id
         JOIN station s2 ON s2.station_id = r.destination_station_id
         JOIN train t ON t.train_id = j.train_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY j.departure_date_time ASC
         LIMIT ?`,
        [now, ...params, Number(limit)]
    );
    return rows;
};

/** The passenger's own bookings, with the expected delay of the trips to come. */
export const retrieveMyBookings = async (userId, now = new Date()) => {
    const rows = await retrieveBookingHistoryForUser(userId);
    const upcoming = rows.filter(
        (row) => row.journey_status === 'scheduled' && new Date(row.departure_date_time) > now
    );
    let delaySource = null;
    if (upcoming.length > 0) {
        const delays = await getBatchExpectedDelays(upcoming);
        delaySource = delays.delaySource;
        for (const row of upcoming) {
            row.expected_delay_minutes = Number(delays.delaysByJourneyId.get(row.journey_id) ?? 0);
        }
    }
    return { rows, delaySource };
};

/** Counts for the administrators' overview. The queries are fixed; nothing is interpolated. */
export const retrieveSystemOverview = async () => {
    const count = async (sql) =>
        (await pool.query(sql))[0].map((row) => ({ ...row, count: Number(row.count) }));
    const [trains, journeys, bookings, tickets, users] = await Promise.all([
        count('SELECT status, COUNT(*) AS count FROM train GROUP BY status'),
        count('SELECT status, COUNT(*) AS count FROM journey_instance GROUP BY status'),
        count('SELECT payment_status AS status, COUNT(*) AS count FROM booking GROUP BY payment_status'),
        count('SELECT status, COUNT(*) AS count FROM ticket GROUP BY status'),
        count('SELECT role, COUNT(*) AS count FROM users GROUP BY role'),
    ]);
    return { trains, journeys, bookings, tickets, users };
};

/** Everything the assistant is allowed to read, as one object. */
export const chatbotData = {
    stations: retrieveStationList,
    planRoute: ({ from, to, date }) =>
        recommendRoutesFromDb({ originInput: from, destinationInput: to, date, priority: 'fastest' }),
    departures: retrieveDepartures,
    expectedDelays: getBatchExpectedDelays,
    heatmap: getDelayHeatmapFromDb,
    myBookings: retrieveMyBookings,
    overview: retrieveSystemOverview,
};

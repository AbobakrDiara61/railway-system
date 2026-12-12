//Done
import pool from "../config/db.js";

export const retrieveAllJourneys = async () => {
    try {
        const [journeys, _] = await pool.query(`
            SELECT 
                ji.*,
                r.route_name,
                s1.station_name AS origin_station_name,
                s1.city AS origin_city,
                s2.station_name AS destination_station_name,
                s2.city AS destination_city
            FROM journey_instance ji
            JOIN route r ON ji.route_id = r.route_id
            JOIN station s1 ON r.origin_station_id = s1.station_id
            JOIN station s2 ON r.destination_station_id = s2.station_id
        `)
        return journeys;
    } catch (error) {
        console.log("Error happened in retrieveAllJourneys query");
        console.error(error);
        throw error;
    }
}
export const retrieveTrainJourneys = async () => {
    try {
        const [result, _] = await pool.query(`
            SELECT j.*,
                t.train_number,
                t.type,
                t.driver_name,
                t.status AS train_status
         FROM journey_instance j
         JOIN train t ON j.train_id = t.train_id;
        `)
        return result;
    } catch (error) {
        console.log("Error happened in retrieveTrainJourneys query");
        console.error(error);
        throw error;
    }
}

export const retrieveJourneysReports = async () => {
    try {
        const [journeySummary, _] = await pool.query(`
            SELECT 
                J.train_id, 
                train_number, 
                COUNT(*) as 'Number of Journeies',
                route_name,
                S1.station_name as origin,
                S2.station_name as destination
            FROM journey_instance as J
            JOIN train as T
            ON J.train_id = T.train_id
            JOIN route as R1
            ON R1.route_id = J.route_id
            JOIN station as S1
            ON R1.origin_station_id = S1.station_id
            JOIN station as S2
            ON R1.destination_station_id = S2.station_id
            GROUP BY J.train_id, route_name, S1.station_name, S2.station_name -- or group by R1.route_id
            ORDER BY R1.route_name;
        `)
        return journeySummary;
    } catch (error) {
        console.log("Error happened in retrieveJourneysReports query");
        console.error(error);
        throw error;
    }
}

// Train, cities and the per-seat fare travel with the journey, so a page (or
// the assistant) does not have to guess them.
export const retrieveJourneyById = async (id) => {
    try {
        const [rows] = await pool.query(
            `SELECT ji.*,
                r.route_name,
                r.distance_km,
                t.train_number,
                t.type AS train_type,
                t.status AS train_status,
                s1.station_name AS origin_station_name,
                s1.city AS origin_city,
                s2.station_name AS destination_station_name,
                s2.city AS destination_city
             FROM journey_instance ji
             JOIN route r  ON ji.route_id = r.route_id
             JOIN train t  ON ji.train_id = t.train_id
             JOIN station s1 ON r.origin_station_id      = s1.station_id
             JOIN station s2 ON r.destination_station_id = s2.station_id
             WHERE ji.journey_id = ?`,
            [id]
        );
        return rows[0]; // undefined if not found — caller checks for falsy
    } catch (error) {
        console.error('Error in retrieveJourneyById query', error);
        throw error;
    }
}


// GET journeys count per train
export const retrieveJourneysCountPerTrain = async () => {
    try {
        const [rows,_] = await pool.query(
            `SELECT j.train_id, t.train_number, COUNT(*) as number_of_journeys
             FROM journey_instance as j
             JOIN train as t ON j.train_id = t.train_id
             GROUP BY j.train_id`
        );
        return rows;
    } catch (error) {
        console.log("Error happened in retrieveJourneysCountPerTrain query");
        console.error(error);
        throw error;
    }
}

// GET journey counts by status (admin dashboard)
export const retrieveJourneyStatusCounts = async () => {
    try {
        const [rows] = await pool.query(
            'SELECT status, COUNT(*) AS count FROM journey_instance GROUP BY status ORDER BY status'
        );
        return rows;
    } catch (error) {
        console.error('Error happened in retrieveJourneyStatusCounts query');
        throw error;
    }
}

// GET seat availability per journey
export const retrieveJourneySeats = async (journeyId) => {
    try {
        const [rows,_] = await pool.query(
            `SELECT 
                s.seat_id,
                s.seat_number,
                s.seat_type,
                c.carriage_id,
                c.carriage_number,
                c.class,
                CASE WHEN tk.ticket_id IS NOT NULL THEN 'booked' ELSE 'available' END AS status
             FROM journey_instance j
             JOIN train t ON j.train_id = t.train_id
             JOIN carriage c ON c.train_id = t.train_id
             JOIN seat s ON s.carriage_id = c.carriage_id
             LEFT JOIN ticket tk ON tk.seat_id = s.seat_id AND tk.journey_id = j.journey_id AND tk.status <> 'cancelled'
             WHERE j.journey_id = ?
             ORDER BY c.carriage_number, s.seat_number`,
            [journeyId]
        );
        return rows;
    } catch (error) {
        console.error("Error happened in retrieveJourneySeats query", error);
        throw error;
    }
}

// POST create journey (admin)
export const createJourney = async (data) => {
    try {
        const [result,_] = await pool.query(
            `INSERT INTO journey_instance 
             (train_id, route_id, departure_date_time, arrival_date_time, status)
             VALUES (?, ?, ?, ?, ?)`,
            [data.train_id, data.route_id, data.departure_date_time,
             data.arrival_date_time, data.status]
        );
        return result.insertId;
    } catch (error) {
        console.log("Error happened in createJourney query");
        console.error(error);
        throw error;
    }
}

/**
 * The SET clause of a journey update from the fields that were given.
 * `set` holds fixed column fragments only; the values go into `params`.
 */
export const buildJourneyChanges = (data) => {
    const set = [];
    const params = [];
    for (const column of ['departure_date_time', 'arrival_date_time', 'status']) {
        if (data[column] !== undefined) {
            set.push(`${column} = ?`);
            params.push(data[column]);
        }
    }
    return { set, params };
};

// PUT update journey (super_admin). Only the fields that are given are changed,
// so updating the status alone does not blank the times.
export const updateJourney = async (id, data) => {
    const { set, params } = buildJourneyChanges(data);
    if (set.length === 0) return 0;
    try {
        const [result] = await pool.query(
            `UPDATE journey_instance SET ${set.join(', ')} WHERE journey_id = ?`,
            [...params, id]
        );
        return result.affectedRows;
    } catch (error) {
        console.error('Error happened in updateJourney query');
        throw error;
    }
}

// Deleting journey (admin) 
export const deleteJourney = async (journeyId) => {
    try {
        const [deletedJourney, _] = await pool.query(`
            DELETE FROM journey_instance
            WHERE journey_id = ?;
        `, [journeyId])
        return deletedJourney.affectedRows;
    } catch (error) {
        console.log("Error happened in deleteJourney query");
        console.error(error);
        throw error;
    }
}

( async () => {
    // const res = await retrieveAllJourneys();
    // const res = await retrieveTrainJourneys();
    // const res = await retrieveJourneysReports();
    // console.log(res);
})()
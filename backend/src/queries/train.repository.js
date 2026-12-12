//Done
import pool from "../config/db.js";

export const retrieveAllTrains = async () => {
    try {
        const [trains, _] = await pool.query(`
            SELECT *
            FROM train;
        `)
        return trains;
    } catch (error) {
        console.log("Error happened in retrieveAllTrains query");
        console.error(error);
        throw error;
    }
}

// GET train (client)
export const retrieveTrainById = async (trainId) => {
    try {
        const [train, _] = await pool.query(`
            SELECT * FROM train WHERE train_id = ?;
        `, [trainId])
        return train;
    } catch (error) {
        console.log("Error happened in retrieveTrainById query");
        console.error(error);
        throw error;
    }
}

export const retrieveTrainByStatus = async (status) => {
    try {
        const [trains, _] = await pool.query(`
            SELECT * FROM train WHERE status = ?;
        `, [status])
        return trains;
    } catch (error) {
        console.log("Error happened in retrieveTrainByStatus query");
        console.error(error);
        throw error;
    }
}

export const retrieveTrainByType = async (type) => {
    try {
        const [trains, _] = await pool.query(`
            SELECT * FROM train WHERE type = ?;
        `, [type])
        return trains;
    } catch (error) {
        console.log("Error happened in retrieveTrainByType query");
        console.error(error);
        throw error;
    }
}

export const retrieveTrainTypeAndStatusCounts = async () => {
    try {
        const [trainsTypeCounts, _] = await pool.query(`
            SELECT type, COUNT(*) as Number
            FROM train
            GROUP BY type;
        `)

        const [trainsStatusCounts, __] = await pool.query(`
            SELECT status, COUNT(*) as Number
            FROM train
            GROUP BY status;
        `)
        return { trainsTypeCounts, trainsStatusCounts };
    } catch (error) {
        console.log("Error happened in retrieveTrainTypeAndStatusCounts query");
        console.error(error);
        throw error;
    }
}

export const retrieveTrainJourneys = async () => {
    try {
        // Table aliases are lower case everywhere: on Linux MySQL and MariaDB treat alias names as case-sensitive
        const [trains, _] = await pool.query(`
            SELECT DISTINCT t.train_id, t.train_number, t.type,
                j.journey_id, j.departure_date_time, j.arrival_date_time, r.route_name,
                r.distance_km, s1.station_name as origin, s2.station_name as destination
            FROM train AS t
            JOIN journey_instance AS j ON t.train_id = j.train_id
            JOIN route AS r ON j.route_id = r.route_id
            JOIN station AS s1 ON r.origin_station_id = s1.station_id
            JOIN station AS s2 ON r.destination_station_id = s2.station_id
            ORDER BY j.departure_date_time;
        `)
        return trains;
    } catch (error) {
        console.log("Error happened in retrieveTrainJourneys query");
        console.error(error);
        throw error;
    }
}

// Trips that can still be booked: scheduled, and not gone yet. A journey keeps the
// status 'scheduled' after it leaves, so the time decides, not the status alone.
export const retrieveScheduledTrainJourneys = async (conn = pool) => {
    try {
        // Table aliases are lower case everywhere: on Linux MySQL and MariaDB treat alias names as case-sensitive
        const [trains, _] = await conn.query(`
            SELECT DISTINCT t.train_id, t.train_number, t.type,
                j.journey_id, j.departure_date_time, j.arrival_date_time, r.route_name,
                r.distance_km, s1.station_name as origin, s2.station_name as destination
            FROM train AS t
            JOIN journey_instance AS j ON t.train_id = j.train_id
            JOIN route AS r ON j.route_id = r.route_id
            JOIN station AS s1 ON r.origin_station_id = s1.station_id
            JOIN station AS s2 ON r.destination_station_id = s2.station_id
            WHERE j.status = 'scheduled'
              AND j.departure_date_time > NOW()
            ORDER BY j.departure_date_time;
        `)
        return trains;
    } catch (error) {
        console.log("Error happened in retrieveScheduledTrainJourneys query");
        console.error(error);
        throw error;
    }
}

export const retrieveSpecificTrainJourney = async (params) => {
    const { originCity, destinationCity, date, status = "scheduled" } = params;
    try {
        // Table aliases are lower case everywhere: on Linux MySQL and MariaDB treat alias names as case-sensitive
        let query = `
            SELECT DISTINCT t.train_id, t.train_number, t.type,
                j.journey_id, j.departure_date_time, j.arrival_date_time, route_name,
                r.distance_km, s1.station_name as origin, s2.station_name as destination
            FROM train AS t
            JOIN journey_instance AS j ON t.train_id = j.train_id
            JOIN route AS r ON j.route_id = r.route_id
            JOIN station AS s1 ON r.origin_station_id = s1.station_id
            JOIN station AS s2 ON r.destination_station_id = s2.station_id
            WHERE s1.city = ?
                AND s2.city = ?
                AND j.status = ?
                AND j.departure_date_time > NOW()
        `;
        const queryParams = [originCity, destinationCity, status];

        if (date) {
            query += ` AND DATE(j.departure_date_time) = ?`;
            queryParams.push(date);
        }

        query += ` ORDER BY j.departure_date_time;`;

        const [trains, _] = await pool.query(query, queryParams);
        return trains;
    } catch (error) {
        console.error("Error happened in retrieveSpecificTrainJourney query", error);
        throw error;
    }
}

export const retrieveTrainCapacity = async () => {
    try {
        const [result, _] = await pool.query(`
            SELECT 
                train.train_id, 
                COUNT(carriage.carriage_id ) as 'Number of Carriages',
                SUM(carriage.capacity) AS 'Total Seats (MAX Capacity) per train'
            FROM train
            JOIN carriage 
            ON train.train_id = carriage.train_id
            GROUP BY train.train_id;
        `)
        return result;
    } catch (error) {
        console.log("Error happened in retrieveTrainCapacity query");
        console.error(error);
        throw error;
    }
}

// Creating train (admin only) 
export const createTrain = async (train) => {
    const { 
        train_number, 
        type, 
        driver_name, 
        status
    } = train;
    try {
        const [newTrain, _] = await pool.query(`
            INSERT INTO train (train_number, type, driver_name, status)
            VALUES (?, ?, ?, ?);
        `, [train_number, type, driver_name, status])
        return newTrain.insertId;
    } catch (error) {
        console.error("Error happened in createTrain query", error);
        throw error;
    }
}

// Updating train (admin only) 
export const updateTrain = async (train) => {
    const { 
        train_number, 
        type, 
        driver_name, 
        status,
        train_id
    } = train;
    try {
        const [updatedTrain, _] = await pool.query(`
            UPDATE train
            SET train_number = ?, type = ?, driver_name = ?, status = ?
            WHERE train_id = ?;
        `, [train_number, type, driver_name, status, train_id])
        return {
            info: updatedTrain.info,
            affectedRows: updatedTrain.affectedRows
        };
    } catch (error) {
        console.error("Error happened in updateTrain query", error);
        throw error;
    }
}

// Deleting train (admin only) 
export const deleteTrain = async (trainId) => {
    try {
        const [deletedTrain, _] = await pool.query(`
            DELETE FROM train
            WHERE train_id = ?;
        `, [trainId])
        return deletedTrain.affectedRows;
    } catch (error) {
        console.error("Error happened in deleteTrain query", error);
        throw error;
    }
}

(async () => {
    // console.log(await retrieveTrainByStatus("active"));
    // console.log(await retrieveTrainByType("Express"));
    // console.log(await retrieveTrainJourneys());
})()

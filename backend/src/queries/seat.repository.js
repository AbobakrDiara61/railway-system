//Done
import pool from "../config/db.js";

export const retrieveAllSeats = async () => {
    try {
        const [seats, _] = await pool.query(`
            SELECT * FROM seat;
        `)
        return seats;
    } catch (error) {
        console.log("Error happened in retrieveAllSeats query");
        console.error(error);
    }
}

// GET seat (client)
export const retrieveSeatById = async (seatId) => {
    try {
        const [seat, _] = await pool.query(`
            SELECT * FROM seat WHERE seat_id = ?;
        `, [seatId])
        return seat;
    } catch (error) {
        console.log("Error happened in retrieveSeatById query");
        console.error(error);
    }
}

export const retrieveSeatsCountsPerCarriage = async () => {
    try {
        const [counts, _] = await pool.query(`
            SELECT carriage_id, COUNT(*) as No_Seats
            FROM seat
            GROUP BY carriage_id;
        `)
        return counts;
    } catch (error) {
        console.log("Error happened in retrieveSeatsCountsPerCarriage query");
        console.error(error);
    }
}

export const retrieveSeatCarriageTrainDetails = async () => {
    try {
        const [result, _] = await pool.query(`
            SELECT *
            FROM train
            JOIN carriage 
            ON train.train_id = carriage.train_id
            JOIN seat
            ON carriage.carriage_id = seat.carriage_id;
        `)
        return result;
    } catch (error) {
        console.log("Error happened in retrieveSeatCarriageTrainDetails query");
        console.error(error);
    }
}

// Fixed D-06: added optional journey_id filter (was commented-out WHERE clause)
export const retrieveSeatsAvailability = async (journeyId) => {
    try {
        const params = [];
        const whereClause = journeyId
            ? (params.push(journeyId), 'WHERE J.journey_id = ?')
            : '';
        const [result] = await pool.query(`
            SELECT J.journey_id, T.train_number, C.carriage_number,
                COUNT(S.seat_id)                                              AS total_seats,
                C.class,
                COUNT(CASE WHEN TK.ticket_id IS NULL     THEN 1 END)          AS available_seats,
                COUNT(CASE WHEN TK.ticket_id IS NOT NULL THEN 1 END)          AS used_seats
            FROM carriage AS C
            JOIN seat             AS S  ON C.carriage_id = S.carriage_id
            JOIN train            AS T  ON T.train_id    = C.train_id
            JOIN journey_instance AS J  ON J.train_id   = T.train_id
            LEFT JOIN ticket      AS TK ON S.seat_id     = TK.seat_id
                                      AND TK.journey_id  = J.journey_id
                                      AND TK.status     <> 'cancelled'
            ${whereClause}
            GROUP BY J.journey_id, C.carriage_id
            ORDER BY J.journey_id, C.carriage_id;
        `, params);
        return result;
    } catch (error) {
        console.error("Error in retrieveSeatsAvailability query", error);
        throw error;
    }
}

// Creating seat (admin only)
// Fixed D-06: removed city/state cols — they were dropped in Phase 2 migration
export const createSeat = async (seat) => {
    const { carriage_id, seat_number, seat_type } = seat;
    try {
        const [newSeat] = await pool.query(`
            INSERT INTO seat (carriage_id, seat_number, seat_type)
            VALUES (?, ?, ?);
        `, [carriage_id, seat_number, seat_type]);
        return newSeat.insertId;
    } catch (error) {
        console.error("Error in createSeat query", error);
        throw error;
    }
}

// Updating seat (admin only)
// Fixed D-06: removed city/state cols — they were dropped in Phase 2 migration
export const updateSeat = async (seat) => {
    const { seat_id, carriage_id, seat_number, seat_type } = seat;
    try {
        const [updatedSeat] = await pool.query(`
            UPDATE seat
            SET carriage_id = ?,
                seat_number  = ?,
                seat_type    = ?
            WHERE seat_id = ?;
        `, [carriage_id, seat_number, seat_type, seat_id]);
        return { info: updatedSeat.info, affectedRows: updatedSeat.affectedRows };
    } catch (error) {
        console.error("Error in updateSeat query", error);
        throw error;
    }
}

// Deleting seat (admin only) 
export const deleteSeat = async (seatId) => {
    try {
        const [deletedSeat, _] = await pool.query(`
            DELETE FROM seat
            WHERE seat_id = ?;
        `, [seatId])
        return deletedSeat.affectedRows;
    } catch (error) {
        console.log("Error happened in deleteSeat query");
        console.error(error);
    }
}

( async () => {
    /* const seat = await updateSeat({
        seat_id: '3083',
        carriage_id: '13',
        city: 'Karachi',
        state: 'Karachi',
        seat_number: '13',
        seat_type: 'window'
    });
    console.log(seat); */
})()
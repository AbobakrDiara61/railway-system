import { query, queryOne, execute, transaction } from "../config/db.js";

export const retrieveAllCarriages = () =>
    query(`
        SELECT c.*, t.train_number
        FROM carriage c
        JOIN train t ON t.train_id = c.train_id
        ORDER BY t.train_number, c.carriage_number`);

export const retrieveCarriagesByTrain = (trainId) =>
    query(`SELECT * FROM carriage WHERE train_id = ? ORDER BY carriage_number`, [trainId]);

export const retrieveCarriageById = (id) =>
    queryOne(`SELECT * FROM carriage WHERE carriage_id = ?`, [id]);

export const retrieveCarriageClassCounts = () =>
    query(`SELECT class, train_id, COUNT(*) AS carriage_count FROM carriage GROUP BY class, train_id`);

export const retrieveTrainCapacityByCarriage = (trainId) =>
    queryOne(`
        SELECT train_id, COUNT(*) AS carriage_count, SUM(capacity) AS total_capacity
        FROM carriage
        WHERE train_id = ?
        GROUP BY train_id`, [trainId]);

// Seat layout shared with the frontend seat map + seed data:
// rows of 4 — A window | B aisle | C aisle | D window.
const SEAT_COLUMNS = [['A', 'window'], ['B', 'aisle'], ['C', 'aisle'], ['D', 'window']];

export const buildSeatRows = (carriageId, capacity) => {
    const total = Math.max(0, Math.floor(Number(capacity) || 0));
    return Array.from({ length: total }, (_, i) => {
        const [letter, seatType] = SEAT_COLUMNS[i % SEAT_COLUMNS.length];
        return [carriageId, `${Math.floor(i / SEAT_COLUMNS.length) + 1}${letter}`, seatType];
    });
};

// A carriage and its seats are created together, otherwise the new carriage
// would render an empty seat map (PDF FR-08 / FR-14).
export const createCarriageWithSeats = ({ train_id, carriage_number, class: carriageClass, capacity }) =>
    transaction(async (conn) => {
        const [result] = await conn.query(
            `INSERT INTO carriage (train_id, carriage_number, class, capacity) VALUES (?, ?, ?, ?)`,
            [train_id, carriage_number, carriageClass, capacity],
        );
        const seatRows = buildSeatRows(result.insertId, capacity);
        if (seatRows.length > 0)
            await conn.query(`INSERT INTO seat (carriage_id, seat_number, seat_type) VALUES ?`, [seatRows]);
        return result.insertId;
    });

// Capacity is not editable: seats are generated from it and may hold tickets.
export const updateCarriage = async ({ carriage_id, carriage_number, class: carriageClass }) =>
    (await execute(
        `UPDATE carriage SET carriage_number = ?, class = ? WHERE carriage_id = ?`,
        [carriage_number, carriageClass, carriage_id],
    )).affectedRows;

export const deleteCarriage = async (id) =>
    (await execute(`DELETE FROM carriage WHERE carriage_id = ?`, [id])).affectedRows;

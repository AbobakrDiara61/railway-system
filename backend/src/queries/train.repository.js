import { query, queryOne, execute } from "../config/db.js";

export const retrieveAllTrains = () =>
    query(`SELECT * FROM train ORDER BY train_number`);

export const retrieveTrainById = (trainId) =>
    queryOne(`SELECT * FROM train WHERE train_id = ?`, [trainId]);

export const retrieveTrainByStatus = (status) =>
    query(`SELECT * FROM train WHERE status = ? ORDER BY train_number`, [status]);

export const retrieveTrainByType = (type) =>
    query(`SELECT * FROM train WHERE type = ? ORDER BY train_number`, [type]);

export const retrieveTrainTypeAndStatusCounts = async () => ({
    trainsTypeCounts:   await query(`SELECT type, COUNT(*) AS count FROM train GROUP BY type`),
    trainsStatusCounts: await query(`SELECT status, COUNT(*) AS count FROM train GROUP BY status`),
});

export const retrieveTrainCapacity = () =>
    query(`
        SELECT t.train_id, t.train_number,
               COUNT(c.carriage_id)          AS carriage_count,
               COALESCE(SUM(c.capacity), 0)  AS total_capacity
        FROM train t
        LEFT JOIN carriage c ON c.train_id = t.train_id
        GROUP BY t.train_id, t.train_number
        ORDER BY t.train_number`);

export const createTrain = async ({ train_number, type, driver_name, status }) =>
    (await execute(
        `INSERT INTO train (train_number, type, driver_name, status) VALUES (?, ?, ?, ?)`,
        [train_number, type, driver_name, status],
    )).insertId;

export const updateTrain = async ({ train_id, train_number, type, driver_name, status }) =>
    (await execute(
        `UPDATE train SET train_number = ?, type = ?, driver_name = ?, status = ? WHERE train_id = ?`,
        [train_number, type, driver_name, status, train_id],
    )).affectedRows;

export const deleteTrain = async (trainId) =>
    (await execute(`DELETE FROM train WHERE train_id = ?`, [trainId])).affectedRows;

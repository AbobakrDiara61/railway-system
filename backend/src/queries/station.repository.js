import { query, queryOne, execute } from "../config/db.js";

export const retrieveAllStations = () =>
    query(`SELECT * FROM station ORDER BY city, station_name`);

export const retrieveStationById = (stationId) =>
    queryOne(`SELECT * FROM station WHERE station_id = ?`, [stationId]);

export const retrieveNumberOfStationsPerCity = () =>
    query(`SELECT city, COUNT(*) AS station_count FROM station GROUP BY city ORDER BY city`);

export const createStation = async ({ station_name, city, state }) =>
    (await execute(
        `INSERT INTO station (station_name, city, state) VALUES (?, ?, ?)`,
        [station_name, city, state],
    )).insertId;

export const updateStation = async ({ station_id, station_name, city, state }) =>
    (await execute(
        `UPDATE station SET station_name = ?, city = ?, state = ? WHERE station_id = ?`,
        [station_name, city, state, station_id],
    )).affectedRows;

export const deleteStation = async (stationId) =>
    (await execute(`DELETE FROM station WHERE station_id = ?`, [stationId])).affectedRows;

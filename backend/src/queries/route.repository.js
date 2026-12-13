import { query, queryOne, execute } from "../config/db.js";

const ROUTE_WITH_STATIONS = `
    SELECT r.route_id, r.route_name, r.distance_km,
           r.origin_station_id, s1.station_name AS origin_station, s1.city AS origin_city,
           r.destination_station_id, s2.station_name AS destination_station, s2.city AS destination_city
    FROM route r
    JOIN station s1 ON r.origin_station_id = s1.station_id
    JOIN station s2 ON r.destination_station_id = s2.station_id`;

export const retrieveAllRoutes = () =>
    query(`SELECT * FROM route ORDER BY route_name`);

export const retrieveRoutesWithStations = () =>
    query(`${ROUTE_WITH_STATIONS} ORDER BY r.route_name`);

export const retrieveRouteById = (id) =>
    queryOne(`${ROUTE_WITH_STATIONS} WHERE r.route_id = ?`, [id]);

export const createRoute = async ({ route_name, origin_station_id, destination_station_id, distance_km }) =>
    (await execute(
        `INSERT INTO route (route_name, origin_station_id, destination_station_id, distance_km)
         VALUES (?, ?, ?, ?)`,
        [route_name, origin_station_id, destination_station_id, distance_km],
    )).insertId;

// The stations are fixed once created: journeys and their tickets refer to them.
export const updateRoute = async ({ route_id, route_name, distance_km }) =>
    (await execute(
        `UPDATE route SET route_name = ?, distance_km = ? WHERE route_id = ?`,
        [route_name, distance_km, route_id],
    )).affectedRows;

export const deleteRoute = async (id) =>
    (await execute(`DELETE FROM route WHERE route_id = ?`, [id])).affectedRows;

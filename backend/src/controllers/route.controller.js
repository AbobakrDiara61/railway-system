import {
    retrieveAllRoutes,
    retrieveRoutesWithStations,
    retrieveRouteById,
    createRoute,
    updateRoute,
    deleteRoute,
} from '../queries/route.repository.js';
import { ok, created } from '../utils/http.js';
import { badRequest, orNotFound, whenInUse } from '../utils/httpError.js';
import { requireFields, positiveNumber } from '../utils/validate.js';

export const getAllRoutes          = async (req, res) => ok(res, await retrieveAllRoutes());
export const getRoutesWithStations = async (req, res) => ok(res, await retrieveRoutesWithStations());

export const getRouteById = async (req, res) =>
    ok(res, orNotFound(await retrieveRouteById(req.params.id), 'Route not found'));

// POST /api/routes — FR-16 input: route_name, origin/destination station ids, distance_km.
export const createRouteHandler = async (req, res) => {
    requireFields(req.body, ['route_name', 'origin_station_id', 'destination_station_id', 'distance_km']);
    const route = {
        route_name:             String(req.body.route_name).trim(),
        origin_station_id:      positiveNumber(req.body.origin_station_id, 'origin_station_id', { integer: true }),
        destination_station_id: positiveNumber(req.body.destination_station_id, 'destination_station_id', { integer: true }),
        distance_km:            positiveNumber(req.body.distance_km, 'distance_km'),
    };
    if (route.origin_station_id === route.destination_station_id)
        throw badRequest('Origin and destination stations must be different');

    const id = await createRoute(route);
    return created(res, await retrieveRouteById(id), 'Route created successfully');
};

// PUT /api/routes/:id — FR-16: name and distance. The distance sets the price of
// future bookings only; tickets keep the price they were sold at.
export const updateRouteHandler = async (req, res) => {
    requireFields(req.body, ['route_name', 'distance_km']);
    const affected = await updateRoute({
        route_id:    req.params.id,
        route_name:  String(req.body.route_name).trim(),
        distance_km: positiveNumber(req.body.distance_km, 'distance_km'),
    });
    orNotFound(affected, 'Route not found');
    return ok(res, await retrieveRouteById(req.params.id), 'Route updated successfully');
};

export const deleteRouteHandler = async (req, res) => {
    const affected = await deleteRoute(req.params.id)
        .catch(whenInUse('Cannot delete route: journeys use it'));
    orNotFound(affected, 'Route not found');
    return ok(res, null, 'Route deleted successfully');
};

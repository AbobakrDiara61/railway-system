import {
    createStation,
    updateStation,
    deleteStation,
    retrieveStationById,
    retrieveAllStations,
    retrieveNumberOfStationsPerCity,
} from '../queries/station.repository.js';
import { ok, created } from '../utils/http.js';
import { orNotFound, whenInUse } from '../utils/httpError.js';
import { requireFields } from '../utils/validate.js';

// FR-15 input: station_name, city, state.
const parseStation = (body) => {
    requireFields(body, ['station_name', 'city', 'state']);
    return {
        station_name: String(body.station_name).trim(),
        city:         String(body.city).trim(),
        state:        String(body.state).trim(),
    };
};

export const getAllStations = async (req, res) => ok(res, await retrieveAllStations());
export const getReport      = async (req, res) => ok(res, await retrieveNumberOfStationsPerCity());

export const getStationById = async (req, res) =>
    ok(res, orNotFound(await retrieveStationById(req.params.id), 'Station not found'));

export const createStationHandler = async (req, res) => {
    const id = await createStation(parseStation(req.body));
    return created(res, await retrieveStationById(id), 'Station created successfully');
};

export const updateStationHandler = async (req, res) => {
    orNotFound(await updateStation({ ...parseStation(req.body), station_id: req.params.id }), 'Station not found');
    return ok(res, await retrieveStationById(req.params.id), 'Station updated successfully');
};

export const deleteStationHandler = async (req, res) => {
    const affected = await deleteStation(req.params.id)
        .catch(whenInUse('Cannot delete station: routes use it'));
    orNotFound(affected, 'Station not found');
    return ok(res, null, 'Station deleted successfully');
};

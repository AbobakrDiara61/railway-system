import { pricePerSeat } from '../config/pricing.js';
import {
    retrieveAllJourneys,
    retrieveJourneyById,
    searchJourneys,
    retrieveJourneysReports,
    retrieveJourneysCountPerTrain,
    retrieveJourneySeats,
    createJourney,
    updateJourney,
    deleteJourney,
    trainHasOverlappingJourney,
} from '../queries/journey.repository.js';
import { JOURNEY_STATUSES } from '../config/constants.js';
import { ok, created } from '../utils/http.js';
import { badRequest, conflict, orNotFound, whenInUse } from '../utils/httpError.js';
import { requireFields, oneOf, positiveNumber, validDate } from '../utils/validate.js';

// FR-17: arrival must be after departure; a (new) departure must be in the future.
const assertSchedule = (departure, arrival, { departureChanged = true } = {}) => {
    if (departureChanged && departure <= new Date())
        throw badRequest('Departure time must be in the future');
    if (arrival <= departure)
        throw badRequest('Arrival time must be after departure time');
};

// GET /api/journeys/search?from=&to=&date= — FR-07 (all filters optional)
export const searchJourneysHandler = async (req, res) => {
    const { from, to, date } = req.query;
    if (date) validDate(date, 'date');
    return ok(res, await searchJourneys({ originCity: from, destinationCity: to, date }));
};

export const getAllJourneys           = async (req, res) => ok(res, await retrieveAllJourneys());
export const getJourneysReports       = async (req, res) => ok(res, await retrieveJourneysReports());
export const getJourneysCountPerTrain = async (req, res) => ok(res, await retrieveJourneysCountPerTrain());
export const getJourneySeats = async (req, res) => {
    orNotFound(await retrieveJourneyById(req.params.id), 'Journey not found');
    return ok(res, await retrieveJourneySeats(req.params.id));
};

const assertTrainFree = async (schedule) => {
    if (await trainHasOverlappingJourney(schedule))
        throw conflict('This train already has a journey during that time');
};

// The seat price is included so the booking page shows what the backend will charge (C-09)
export const getJourneyById = async (req, res) => {
    const journey = orNotFound(await retrieveJourneyById(req.params.id), 'Journey not found');
    return ok(res, { ...journey, price_per_seat: pricePerSeat(Number(journey.distance_km), 'economy') });
};

// POST /api/journeys — Admin
export const createJourneyHandler = async (req, res) => {
    requireFields(req.body, ['train_id', 'route_id', 'departure_date_time', 'arrival_date_time']);
    const departure = validDate(req.body.departure_date_time, 'departure_date_time');
    const arrival   = validDate(req.body.arrival_date_time, 'arrival_date_time');
    assertSchedule(departure, arrival);
    const train_id = positiveNumber(req.body.train_id, 'train_id', { integer: true });
    await assertTrainFree({ train_id, departure, arrival });

    const id = await createJourney({
        train_id,
        route_id:            positiveNumber(req.body.route_id, 'route_id', { integer: true }),
        departure_date_time: departure,
        arrival_date_time:   arrival,
        status:              oneOf(req.body.status ?? 'scheduled', JOURNEY_STATUSES, 'status'),
    });
    return created(res, await retrieveJourneyById(id), 'Journey created successfully');
};

// PUT /api/journeys/:id — Super Admin: schedule and/or status (partial update).
export const updateJourneyHandler = async (req, res) => {
    const current = orNotFound(await retrieveJourneyById(req.params.id), 'Journey not found');
    const { departure_date_time, arrival_date_time, status } = req.body;

    const departure = departure_date_time ? validDate(departure_date_time, 'departure_date_time') : new Date(current.departure_date_time);
    const arrival   = arrival_date_time   ? validDate(arrival_date_time, 'arrival_date_time')     : new Date(current.arrival_date_time);
    if (departure_date_time || arrival_date_time)
        assertSchedule(departure, arrival, {
            departureChanged: departure.getTime() !== new Date(current.departure_date_time).getTime(),
        });
    const newStatus = status ? oneOf(status, JOURNEY_STATUSES, 'status') : undefined;
    // A cancelled journey does not hold its train, so bringing one back is checked
    // against the train's other journeys just like a change of times (FR-17).
    const revived = current.status === 'cancelled' && newStatus && newStatus !== 'cancelled';
    const willHoldTrain = (newStatus ?? current.status) !== 'cancelled';
    if (willHoldTrain && (departure_date_time || arrival_date_time || revived))
        await assertTrainFree({ train_id: current.train_id, departure, arrival, excludeJourneyId: current.journey_id });

    await updateJourney(req.params.id, {
        departure_date_time: departure_date_time ? departure : undefined,
        arrival_date_time:   arrival_date_time ? arrival : undefined,
        status:              newStatus,
    });
    return ok(res, await retrieveJourneyById(req.params.id), 'Journey updated successfully');
};

// DELETE /api/journeys/:id — Super Admin
export const deleteJourneyHandler = async (req, res) => {
    const affected = await deleteJourney(req.params.id)
        .catch(whenInUse('Cannot delete journey: passengers have tickets for it'));
    orNotFound(affected, 'Journey not found');
    return ok(res, null, 'Journey deleted successfully');
};

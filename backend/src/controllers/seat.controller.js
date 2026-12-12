import {
    retrieveAllSeats,
    retrieveSeatsCountsPerCarriage,
    retrieveSeatCarriageTrainDetails,
    retrieveSeatsAvailability,
} from '../queries/seat.repository.js';
import { ok } from '../utils/http.js';

export const getAllSeats                 = async (req, res) => ok(res, await retrieveAllSeats());
export const getSeatsCountsPerCarriage   = async (req, res) => ok(res, await retrieveSeatsCountsPerCarriage());
export const getSeatCarriageTrainDetails = async (req, res) => ok(res, await retrieveSeatCarriageTrainDetails());

// GET /api/seats/availability?journey_id= — journey_id optional (all journeys)
export const getSeatsAvailability = async (req, res) =>
    ok(res, await retrieveSeatsAvailability(req.query.journey_id || null));

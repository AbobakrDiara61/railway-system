import {
  retrieveAllJourneys,
  retrieveTrainJourneys,
  retrieveJourneysReports,
  retrieveJourneyById,
  retrieveJourneysCountPerTrain,
  retrieveJourneyStatusCounts,
  retrieveJourneySeats,
  createJourney,
  updateJourney,
  deleteJourney,
} from "../queries/journey.repository.js";
import { respondError } from '../utils/errors.js';
import { toPositiveInt } from '../utils/validation.js';
import { pricePerSeat } from "../config/pricing.js";

// GET /api/journeys
export const getAllJourneys = async (req, res) => {
  try {
    const journeys = await retrieveAllJourneys();
    res.status(200).json({ success: true, data: journeys });
  } catch (error) {
        respondError(res, error);
  }
};

// GET /api/journeys/trains
export const getTrainJourneys = async (req, res) => {
  try {
    const journeys = await retrieveTrainJourneys();
    res.status(200).json({ success: true, data: journeys });
  } catch (error) {
        respondError(res, error);
  }
};

// GET /api/journeys/status-counts  (admin): how many journeys are scheduled, completed or cancelled
export const getJourneyStatusCounts = async (req, res) => {
  try {
    const rows = await retrieveJourneyStatusCounts();
    res.status(200).json({ success: true, data: rows.map((r) => ({ status: r.status, count: Number(r.count) })) });
  } catch (error) {
    respondError(res, error);
  }
};

// GET /api/journeys/reports
export const getJourneysReports = async (req, res) => {
  try {
    const reports = await retrieveJourneysReports();
    res.status(200).json({ success: true, data: reports });
  } catch (error) {
        respondError(res, error);
  }
};

// GET /api/journeys/count
export const getJourneysCountPerTrain = async (req, res) => {
  try {
    const counts = await retrieveJourneysCountPerTrain();
    res.status(200).json({ success: true, data: counts });
  } catch (error) {
        respondError(res, error);
  }
};

// GET /api/journeys/:id
export const getJourneyById = async (req, res) => {
  try {
    const { id } = req.params;
    const journey = await retrieveJourneyById(id);

    if (!journey) {
      return res.status(404).json({ success: false, message: "Journey not found" });
    }

    // Every seat is sold at the economy rate (SRS, Appendix B)
    res.status(200).json({
      success: true,
      data: { ...journey, price_per_seat: pricePerSeat(Number(journey.distance_km) || 0, "economy") },
    });
  } catch (error) {
        respondError(res, error);
  }
};

// GET /api/journeys/:id/seats
export const getJourneySeats = async (req, res) => {
  try {
    const { id } = req.params;
    const seats = await retrieveJourneySeats(id);
    // Return empty array (not 404) when no seats — a 404 would break Promise.all on the client
    res.status(200).json({ success: true, data: seats ?? [] });
  } catch (error) {
        respondError(res, error);
  }
};

// Statuses a journey can have
const JOURNEY_STATUSES = ['scheduled', 'completed', 'cancelled'];

// POST /api/journeys  (admin)
export const createJourneyHandler = async (req, res) => {
  try {
    const { train_id, route_id, departure_date_time, arrival_date_time, status = "scheduled" } = req.body;
    const trainId = toPositiveInt(train_id);
    const routeId = toPositiveInt(route_id);
    if (!trainId || !routeId)
      return res.status(400).json({ success: false, message: "train_id and route_id must be positive integers" });

    // Date objects are written in the server's time zone, like every other journey time
    const dep = new Date(departure_date_time);
    const arr = new Date(arrival_date_time);
    if (isNaN(dep.getTime()) || isNaN(arr.getTime()))
      return res.status(400).json({ success: false, message: "Invalid datetime format" });
    if (dep <= new Date())
      return res.status(400).json({ success: false, message: "Departure time must be in the future" });
    if (arr <= dep)
      return res.status(400).json({ success: false, message: "Arrival time must be after departure time" });
    if (!JOURNEY_STATUSES.includes(status))
      return res.status(400).json({ success: false, message: `status must be one of: ${JOURNEY_STATUSES.join(', ')}` });

    const newId = await createJourney({ train_id: trainId, route_id: routeId, departure_date_time: dep, arrival_date_time: arr, status });
    res.status(201).json({ success: true, journey_id: newId });
  } catch (error) {
    respondError(res, error);
  }
};

// PUT /api/journeys/:id  (super_admin)
export const updateJourneyHandler = async (req, res) => {
  try {
    const { id } = req.params;
    const { departure_date_time, arrival_date_time, status } = req.body;

    const existing = await retrieveJourneyById(id);
    if (!existing) return res.status(404).json({ success: false, message: "Journey not found" });

    // Only what was sent is changed; an empty string counts as "not sent"
    const parse = (value) => (value === undefined || value === '' ? null : new Date(value));
    const dep = parse(departure_date_time);
    const arr = parse(arrival_date_time);
    if ((dep && isNaN(dep.getTime())) || (arr && isNaN(arr.getTime())))
      return res.status(400).json({ success: false, message: "Invalid datetime format" });
    if (status !== undefined && status !== '' && !JOURNEY_STATUSES.includes(status))
      return res.status(400).json({ success: false, message: `status must be one of: ${JOURNEY_STATUSES.join(', ')}` });

    const changes = {};
    if (dep) changes.departure_date_time = dep;
    if (arr) changes.arrival_date_time = arr;
    if (status) changes.status = status;
    if (Object.keys(changes).length === 0)
      return res.status(400).json({ success: false, message: "Nothing to update" });

    // Compare against the times the journey will have after the change
    const finalDep = dep ?? new Date(existing.departure_date_time);
    const finalArr = arr ?? new Date(existing.arrival_date_time);
    if (finalArr <= finalDep)
      return res.status(400).json({ success: false, message: "Arrival must be after departure" });

    await updateJourney(id, changes);
    res.status(200).json({ success: true, message: "Journey updated successfully" });
  } catch (error) {
    respondError(res, error);
  }
};

// DELETE /api/journeys/:id  (super_admin)
export const deleteJourneyHandler = async (req, res) => {
  try {
    const { id } = req.params;
    const affected = await deleteJourney(id);
    if (!affected)
      return res.status(404).json({ success: false, message: "Journey not found" });
    res.status(200).json({ success: true, message: "Journey deleted successfully" });
  } catch (error) {
    // A journey that has tickets cannot be deleted: answered as 409 with the reason
    respondError(res, error);
  }
};

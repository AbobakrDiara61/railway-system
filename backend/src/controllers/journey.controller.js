import {
  retrieveAllJourneys,
  retrieveTrainJourneys,
  retrieveJourneysReports,
  retrieveJourneyById,
  retrieveJourneysCountPerTrain,
  retrieveJourneySeats,
  createJourney,
  updateJourney,
  deleteJourney,
} from "../queries/journey.repository.js";

// GET /api/journeys
export const getAllJourneys = async (req, res) => {
  try {
    const journeys = await retrieveAllJourneys();
    res.status(200).json({ success: true, data: journeys });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET /api/journeys/trains
export const getTrainJourneys = async (req, res) => {
  try {
    const journeys = await retrieveTrainJourneys();
    res.status(200).json({ success: true, data: journeys });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET /api/journeys/reports
export const getJourneysReports = async (req, res) => {
  try {
    const reports = await retrieveJourneysReports();
    res.status(200).json({ success: true, data: reports });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET /api/journeys/count
export const getJourneysCountPerTrain = async (req, res) => {
  try {
    const counts = await retrieveJourneysCountPerTrain();
    res.status(200).json({ success: true, data: counts });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal server error" });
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

    res.status(200).json({ success: true, data: journey });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal server error" });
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
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// POST /api/journeys  (admin)
export const createJourneyHandler = async (req, res) => {
  try {
    const { train_id, route_id, departure_date_time, arrival_date_time, status } = req.body;

    if (!train_id || !route_id || !departure_date_time || !arrival_date_time) {
      return res.status(400).json({ success: false, message: "All fields are required" });
    }

    // Validate datetimes (mirrors the DB CHECK constraint with a clearer error)
    const dep = new Date(departure_date_time);
    const arr = new Date(arrival_date_time);
    if (isNaN(dep.getTime()) || isNaN(arr.getTime()))
      return res.status(400).json({ success: false, message: "Invalid datetime format" });
    if (dep <= new Date())
      return res.status(400).json({ success: false, message: "Departure time must be in the future" });
    if (arr <= dep)
      return res.status(400).json({ success: false, message: "Arrival time must be after departure time" });

    const newId = await createJourney({
      train_id,
      route_id,
      departure_date_time,
      arrival_date_time,
      status: status || "scheduled",
    });

    res.status(201).json({ success: true, journey_id: newId });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// PUT /api/journeys/:id  (super_admin)
export const updateJourneyHandler = async (req, res) => {
  try {
    const { id } = req.params;
    const { departure_date_time, arrival_date_time, status } = req.body;

    // Validate datetimes if provided
    if (departure_date_time || arrival_date_time) {
      const dep = departure_date_time ? new Date(departure_date_time) : null;
      const arr = arrival_date_time   ? new Date(arrival_date_time)   : null;
      if (dep && isNaN(dep.getTime()))
        return res.status(400).json({ success: false, message: "Invalid departure datetime" });
      if (arr && isNaN(arr.getTime()))
        return res.status(400).json({ success: false, message: "Invalid arrival datetime" });
      if (dep && dep <= new Date())
        return res.status(400).json({ success: false, message: "Departure time must be in the future" });
      if (dep && arr && arr <= dep)
        return res.status(400).json({ success: false, message: "Arrival must be after departure" });
    }

    const affected = await updateJourney(id, { departure_date_time, arrival_date_time, status });

    if (!affected) {
      return res.status(404).json({ success: false, message: "Journey not found" });
    }

    res.status(200).json({ success: true, message: "Journey updated successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal server error" });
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
    if (error.code === "ER_ROW_IS_REFERENCED_2")
      return res.status(409).json({ success: false, message: "Cannot delete journey: tickets already exist for it" });
    console.error('Error in deleteJourneyHandler:', error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};
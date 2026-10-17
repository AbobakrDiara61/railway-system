import {
  retrieveAllTrains,
  retrieveTrainByStatus,
  retrieveTrainByType,
  retrieveTrainTypeAndStatusCounts,
  retrieveTrainJourneys,
  retrieveSpecificTrainJourney,
  retrieveTrainCapacity,
  retrieveScheduledTrainJourneys,
  createTrain,
  updateTrain,
  deleteTrain,
} from "../queries/train.repository.js";

// GET /api/trains
export const getAllTrains = async (req, res) => {
  try {
    const trains = await retrieveAllTrains();
    res.status(200).json({ success: true, data: trains });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/trains/status/:status
export const getTrainByStatus = async (req, res) => {
  try {
    const { status } = req.params;
    const trains = await retrieveTrainByStatus(status);

    if (!trains || trains.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No trains found with this status",
      });
    }

    res.status(200).json({ success: true, data: trains });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/trains/type/:type
export const getTrainByType = async (req, res) => {
  try {
    const { type } = req.params;
    const trains = await retrieveTrainByType(type);

    if (!trains || trains.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No trains found with this type",
      });
    }

    res.status(200).json({ success: true, data: trains });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/trains/counts
export const getTrainCounts = async (req, res) => {
  try {
    const counts = await retrieveTrainTypeAndStatusCounts();
    res.status(200).json({ success: true, data: counts });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/trains/journeys
export const getTrainJourneys = async (req, res) => {
  try {
    const journeys = await retrieveTrainJourneys();
    res.status(200).json({ success: true, data: journeys });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/trains/scheduled-journeys
export const getScheduledTrainJourneys = async (req, res) => {
  try {
    const journeys = await retrieveScheduledTrainJourneys();
    res.status(200).json({ success: true, data: journeys });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/trains/search?from=Cairo&to=Alexandria&date=2026-10-17&status=scheduled
export const searchTrains = async (req, res) => {
  try {
    const { from, to, date, status = "scheduled" } = req.query;

    if (!from || !to) {
      return res.status(400).json({
        success: false,
        message: "Please provide both origin and destination cities",
      });
    }

    const trains = await retrieveSpecificTrainJourney({
      originCity: from,
      destinationCity: to,
      date,
      status,
    });

    if (!trains || trains.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No trains found matching criteria",
      });
    }

    res.status(200).json({ success: true, data: trains });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/trains/capacity
export const getTrainCapacity = async (req, res) => {
  try {
    const capacity = await retrieveTrainCapacity();
    res.status(200).json({ success: true, data: capacity });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/trains (admin only)
export const createTrainHandler = async (req, res) => {
  try {
    const { train_number, type, driver_name, status = "active" } = req.body;
    if (!train_number || !type || !driver_name) {
      return res.status(400).json({
        success: false,
        message: "train_number, type, and driver_name are required",
      });
    }
    const newTrainId = await createTrain({ train_number, type, driver_name, status });
    return res.status(201).json({
      success: true,
      message: "Train created successfully",
      train_id: newTrainId,
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ success: false, message: "Train number already exists" });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

// PUT /api/trains/:id (admin only)
export const updateTrainHandler = async (req, res) => {
  try {
    const train_id = req.params.id || req.body.train_id;
    const { train_number, type, driver_name, status } = req.body;
    if (!train_id) {
      return res.status(400).json({ success: false, message: "train_id is required" });
    }
    const result = await updateTrain({ train_id, train_number, type, driver_name, status });
    if (!result || result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: "Train not found or no changes made" });
    }
    return res.status(200).json({ success: true, message: "Train updated successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE /api/trains/:id (admin only)
export const deleteTrainHandler = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ success: false, message: "train_id is required" });
    }
    const affected = await deleteTrain(id);
    if (!affected) {
      return res.status(404).json({ success: false, message: "Train not found" });
    }
    return res.status(200).json({ success: true, message: "Train deleted successfully" });
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({
        success: false,
        message: "Cannot delete train because it is referenced in journeys or carriages",
      });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};
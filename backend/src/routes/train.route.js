import express from "express";
import {
  getAllTrains,
  getTrainByStatus,
  getTrainByType,
  getTrainCounts,
  getTrainJourneys,
  searchTrains,
  getTrainCapacity,
  getScheduledTrainJourneys,
  createTrainHandler,
  updateTrainHandler,
  deleteTrainHandler,
} from "../controllers/train.controller.js";
import { protect } from "../middlewares/authMiddleware.js";
import { adminOnly, superAdminOnly } from "../middlewares/roleMiddleware.js";

const router = express.Router();

// GET /api/trains
// Returns all trains (the admin Trains and Carriages pages list them)
router.get("/", protect, getAllTrains);

// GET /api/trains/search?from=&to=&date=
router.get("/search", protect, searchTrains);

// GET /api/trains/journeys
router.get("/journeys", protect, getTrainJourneys);

// GET /api/trains/scheduled-journeys
router.get("/scheduled-journeys", protect, getScheduledTrainJourneys);

// ── Passenger (logged in) ─────────────────────────────────────


router.get("/type/:type", protect, getTrainByType);

// ── Admin only ────────────────────────────────────────────────
router.get("/counts", protect, adminOnly, getTrainCounts);
router.get("/capacity", protect, adminOnly, getTrainCapacity);
router.get("/status/:status", protect, adminOnly, getTrainByStatus);

// Admin Train CRUD
router.post("/", protect, adminOnly, createTrainHandler);
router.put("/:id", protect, adminOnly, updateTrainHandler);
router.put("/", protect, adminOnly, updateTrainHandler);
// SRS FR-20: only a super admin deletes a train
router.delete("/:id", protect, superAdminOnly, deleteTrainHandler);

export default router;
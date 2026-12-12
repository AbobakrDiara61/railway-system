import express from "express";
import {
  getAllJourneys,
  getTrainJourneys,
  getJourneysReports,
  getJourneysCountPerTrain,
  getJourneyStatusCounts,
  getJourneyById,
  getJourneySeats,
  createJourneyHandler,
  updateJourneyHandler,
  deleteJourneyHandler,
} from "../controllers/journey.controller.js";
import { protect } from "../middlewares/authMiddleware.js";
import { adminOnly, superAdminOnly } from "../middlewares/roleMiddleware.js";

const router = express.Router();

// ── Static routes first (before /:id) ────────────────────────
router.get("/",           protect, getAllJourneys);
router.get("/trains",     protect, getTrainJourneys);
router.get("/count",      protect, getJourneysCountPerTrain);
router.get("/status-counts", protect, adminOnly, getJourneyStatusCounts);
router.get("/reports",    protect, adminOnly, getJourneysReports);

// ── Create (admin) ────────────────────────────────────────────
router.post("/",          protect, adminOnly, createJourneyHandler);

// ── Parameterised routes (must be after all static ones) ──────
router.get("/:id/seats",  protect, getJourneySeats);
router.get("/:id",        protect, getJourneyById);
router.put("/:id",        protect, superAdminOnly, updateJourneyHandler);
router.delete("/:id",     protect, superAdminOnly, deleteJourneyHandler);

export default router;
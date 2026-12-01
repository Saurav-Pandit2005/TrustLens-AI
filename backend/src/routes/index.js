import { Router } from "express";
import mongoose from "mongoose";
import { requireAuth } from "../middleware/auth.js";
import { mlHealth } from "../services/mlClient.js";
import { asyncHandler } from "../utils/ApiError.js";
import * as auth from "../controllers/auth.controller.js";
import * as tx from "../controllers/transaction.controller.js";
import * as analytics from "../controllers/analytics.controller.js";
import * as alerts from "../controllers/alert.controller.js";

const router = Router();

/* ---- public ---- */
router.get(
  "/health",
  asyncHandler(async (_req, res) => {
    const ml = await mlHealth().then(
      (h) => h.model ?? "up",
      () => "down"
    );
    res.json({
      status: "healthy",
      service: "TrustLens AI API",
      database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
      ml_service: ml,
    });
  })
);
router.post("/auth/register", auth.register);
router.post("/auth/login", auth.login);

/* ---- protected ---- */
router.use(requireAuth);

router.get("/auth/me", auth.me);
router.get("/auth/settings", auth.getSettings);
router.patch("/auth/settings", auth.updateSettings);
router.get("/auth/sessions", auth.sessions);

router.post("/transactions/analyze", tx.analyze);
router.get("/transactions", tx.list);
router.get("/transactions/:id", tx.getOne);

router.get("/analytics/summary", analytics.summary);
router.get("/analytics", analytics.analytics);
router.get("/alerts", alerts.list);

export default router;

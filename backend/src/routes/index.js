import { Router } from "express";
import mongoose from "mongoose";
import { requireAuth } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { mlHealth } from "../services/mlClient.js";
import { asyncHandler } from "../utils/ApiError.js";
import * as auth from "../controllers/auth.controller.js";
import * as tx from "../controllers/transaction.controller.js";
import * as analytics from "../controllers/analytics.controller.js";
import * as alerts from "../controllers/alert.controller.js";

const router = Router();

const MIN = 60_000;
const emailKey = (req) => `${req.ip}|${String(req.body?.email ?? "").toLowerCase()}`;
const loginLimiter = rateLimit({ windowMs: 15 * MIN, max: 10, key: emailKey, message: "Too many sign-in attempts. Try again in a few minutes." });
const forgotLimiter = rateLimit({ windowMs: 15 * MIN, max: 5, key: emailKey, message: "Too many reset requests. Try again in a few minutes." });
const resetLimiter = rateLimit({ windowMs: 15 * MIN, max: 10, message: "Too many attempts. Try again in a few minutes." });
const otpLimiter = rateLimit({ windowMs: 15 * MIN, max: 15, message: "Too many code attempts. Try again in a few minutes." });
const registerLimiter = rateLimit({ windowMs: 60 * MIN, max: 20, message: "Too many sign-ups from this network. Try again later." });

/* ---- public ---- */
router.get(
  "/health",
  asyncHandler(async (_req, res) => {
    const ml = await mlHealth().then(
      (h) => h,
      () => null
    );
    res.json({
      status: "healthy",
      service: "TrustLens AI API",
      database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
      ml_service: ml ? (ml.model ?? "up") : "down",
      model_version: ml?.model_version ?? null,
      model_roc_auc: ml?.roc_auc ?? null,
    });
  })
);
router.post("/auth/register", registerLimiter, auth.register);
router.post("/auth/login", loginLimiter, auth.login);
router.post("/auth/verify-otp", otpLimiter, auth.verifyOtp);
router.post("/auth/resend-otp", otpLimiter, auth.resendOtp);
router.post("/auth/forgot-password", forgotLimiter, auth.forgotPassword);
router.post("/auth/reset-password", resetLimiter, auth.resetPassword);

/* ---- protected ---- */
router.use(requireAuth);

router.get("/auth/me", auth.me);
router.patch("/auth/profile", auth.updateProfile);
router.post("/auth/change-password", resetLimiter, auth.changePassword);
router.post("/auth/logout", auth.logout);
router.get("/auth/settings", auth.getSettings);
router.patch("/auth/settings", auth.updateSettings);
router.post("/auth/notifications/test", rateLimit({ windowMs: 10 * MIN, max: 10 }), auth.sendTestNotification);
router.get("/auth/sessions", auth.sessions);
router.delete("/auth/sessions", auth.revokeOtherSessions);
router.delete("/auth/sessions/:id", auth.revokeSession);

router.post("/transactions/analyze", tx.analyze);
router.get("/transactions", tx.list);
router.get("/transactions/:id", tx.getOne);

router.get("/analytics/summary", analytics.summary);
router.get("/analytics", analytics.analytics);
router.get("/alerts", alerts.list);

export default router;

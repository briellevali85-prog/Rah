
import express from "express";

import {
  registerCustomer,
  loginCustomer,
  loginOperations,
  getCurrentUser,
  updateCustomerAccount,
  requestPasswordReset,
  resetPassword,
  completeTwoFactorLogin,
  refreshSession,
  logoutSession,
} from "../controllers/authController.js";

import { authenticate, optionalAuthenticate } from "../middleware/authMiddleware.js";

const router = express.Router();
const requireAllowedAuthOrigin = (req, res, next) => {
  const origin = String(req.get("origin") || "").trim().replace(/\/+$/, "");
  if (!origin) return next();
  const allowed = new Set([
    "https://rihlaworldwide.com",
    "https://www.rihlaworldwide.com",
    "https://support.rihlaworldwide.com",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    process.env.CLIENT_URL || "",
    ...(process.env.CLIENT_ALLOWED_ORIGINS || "").split(","),
  ].map((item) => item.trim().replace(/\/+$/, "")).filter(Boolean));
  if (!allowed.has(origin)) return res.status(403).json({ success: false, message: "Origin is not allowed." });
  return next();
};

// Customer authentication.
router.post("/register", requireAllowedAuthOrigin, registerCustomer);
router.post("/login", requireAllowedAuthOrigin, loginCustomer);
router.post("/two-factor", requireAllowedAuthOrigin, completeTwoFactorLogin);
router.post("/refresh", requireAllowedAuthOrigin, refreshSession);
router.post("/logout", requireAllowedAuthOrigin, optionalAuthenticate, logoutSession);

// Staff and administrator authentication.
router.post("/operations-login", requireAllowedAuthOrigin, loginOperations);

// Current authenticated account.
router.get("/me", authenticate, getCurrentUser);
router.patch("/me", authenticate, updateCustomerAccount);
router.post("/forgot-password", requestPasswordReset);
router.post("/reset-password", resetPassword);

export default router;

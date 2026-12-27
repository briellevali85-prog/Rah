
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
} from "../controllers/authController.js";

import { authenticate } from "../middleware/authMiddleware.js";

const router = express.Router();

// Customer authentication.
router.post("/register", registerCustomer);
router.post("/login", loginCustomer);
router.post("/two-factor", completeTwoFactorLogin);

// Staff and administrator authentication.
router.post("/operations-login", loginOperations);

// Current authenticated account.
router.get("/me", authenticate, getCurrentUser);
router.patch("/me", authenticate, updateCustomerAccount);
router.post("/forgot-password", requestPasswordReset);
router.post("/reset-password", resetPassword);

export default router;

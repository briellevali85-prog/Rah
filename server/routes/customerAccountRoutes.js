import express from "express";
import rateLimit from "express-rate-limit";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import {
  changeCustomerPassword,
  createCustomerAddress,
  deleteCustomerAddress,
  getCustomerDocuments,
  getCustomerOverview,
  getCustomerQuotes,
  getCustomerShipment,
  requestAccountClosure,
  requestEmailVerification,
  updateBusinessProfile,
  updateCustomerAddress,
  updateCustomerPreferences,
  updateCustomerProfile,
  verifyCustomerEmail,
} from "../controllers/customerAccountController.js";

const router = express.Router();
const sensitiveAccountLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many account security requests. Please try again later." },
});

router.get("/overview", authenticate, authorize("customer"), getCustomerOverview);
router.get("/shipments/:trackingNumber", authenticate, authorize("customer"), getCustomerShipment);
router.patch("/profile", sensitiveAccountLimit, authenticate, authorize("customer"), updateCustomerProfile);
router.post("/addresses", authenticate, authorize("customer"), createCustomerAddress);
router.patch("/addresses/:addressId", authenticate, authorize("customer"), updateCustomerAddress);
router.delete("/addresses/:addressId", authenticate, authorize("customer"), deleteCustomerAddress);
router.patch("/preferences", authenticate, authorize("customer"), updateCustomerPreferences);
router.patch("/business-profile", authenticate, authorize("customer"), updateBusinessProfile);
router.post("/change-password", sensitiveAccountLimit, authenticate, authorize("customer"), changeCustomerPassword);
router.post("/closure", sensitiveAccountLimit, authenticate, authorize("customer"), requestAccountClosure);
router.post("/verify-email/request", sensitiveAccountLimit, authenticate, authorize("customer"), requestEmailVerification);
router.post("/verify-email/confirm", verifyCustomerEmail);
router.get("/documents", authenticate, authorize("customer"), getCustomerDocuments);
router.get("/quotes", authenticate, authorize("customer"), getCustomerQuotes);

export default router;

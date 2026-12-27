
import express from "express";

import {
  createShipment,
  trackShipment,
  getShipmentDetails,
  updateShipmentStatus,
  placeShipmentOnHold,
  updateShipmentHold,
  resolveShipmentHold
} from "../controllers/shipmentController.js";

import {
  getShipmentOverview,
  getAllShipments
} from "../controllers/dashboardController.js";

import {
  createCustomerShipment,
  getMyShipments
} from "../controllers/customerShipmentController.js";

import {
  getPendingBookings,
  getBookingDetails,
  approveBooking,
  rejectBooking
} from "../controllers/bookingController.js";

import {
  authenticate,
  authorize
} from "../middleware/authMiddleware.js";

const router = express.Router();

// CUSTOMER BOOKING
router.post(
  "/book",
  authenticate,
  authorize("customer"),
  createCustomerShipment
);

// CUSTOMER SHIPMENT HISTORY
router.get(
  "/my",
  authenticate,
  authorize("customer"),
  getMyShipments
);

// PUBLIC SHIPMENT TRACKING
router.get("/track/:trackingNumber", trackShipment);

// OPERATIONS DASHBOARD
router.get(
  "/overview",
  authenticate,
  authorize("staff", "admin"),
  getShipmentOverview
);

// PENDING BOOKING QUEUE
router.get(
  "/bookings/pending",
  authenticate,
  authorize("staff", "admin"),
  getPendingBookings
);

// BOOKING DETAILS FOR OPERATIONS
router.get(
  "/bookings/:trackingNumber",
  authenticate,
  authorize("staff", "admin"),
  getBookingDetails
);

// APPROVE CUSTOMER BOOKING
router.patch(
  "/bookings/:trackingNumber/approve",
  authenticate,
  authorize("staff", "admin"),
  approveBooking
);

// REJECT CUSTOMER BOOKING
router.patch(
  "/bookings/:trackingNumber/reject",
  authenticate,
  authorize("staff", "admin"),
  rejectBooking
);

// PLACE SHIPMENT ON HOLD
router.post(
  "/:trackingNumber/hold",
  authenticate,
  authorize("staff", "admin"),
  placeShipmentOnHold
);

// UPDATE INTERNAL HOLD DETAILS
router.patch(
  "/:trackingNumber/hold",
  authenticate,
  authorize("staff", "admin"),
  updateShipmentHold
);

// RESOLVE HOLD AND PUBLISH CUSTOMER UPDATE
router.patch(
  "/:trackingNumber/hold/resolve",
  authenticate,
  authorize("staff", "admin"),
  resolveShipmentHold
);

// ALL SHIPMENTS
router.get(
  "/",
  authenticate,
  authorize("staff", "admin"),
  getAllShipments
);

// PRIVATE SHIPMENT DETAILS
router.get(
  "/:trackingNumber/details",
  authenticate,
  authorize("staff", "admin"),
  getShipmentDetails
);

// STAFF-CREATED SHIPMENTS
router.post(
  "/",
  authenticate,
  authorize("staff", "admin"),
  createShipment
);

// SINGLE SHIPMENT PROGRESS OPERATION
router.patch(
  "/:trackingNumber/status",
  authenticate,
  authorize("staff", "admin"),
  updateShipmentStatus
);

export default router;

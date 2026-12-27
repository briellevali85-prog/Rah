import express from "express";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import ShipmentMovement from "../models/ShipmentMovement.js";
import Shipment from "../models/Shipment.js";
import movementEngine from "../services/movementEngine.js";

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// GET /api/movements/shipment/:shipmentId - Get movements for a shipment
router.get("/shipment/:shipmentId", async (req, res, next) => {
  try {
    const { type, status, limit = 100, skip = 0 } = req.query;
    
    const movements = await movementEngine.getMovements(req.params.shipmentId, {
      type,
      status,
      limit: parseInt(limit),
      skip: parseInt(skip)
    });
    
    res.json({ success: true, movements });
  } catch (error) {
    next(error);
  }
});

// GET /api/movements/hub/:hubCode - Get movements for a hub
router.get("/hub/:hubCode", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const { type, status, dateFrom, dateTo, limit = 100, skip = 0 } = req.query;
    
    const movements = await movementEngine.getHubMovements(req.params.hubCode, {
      type,
      status,
      dateFrom,
      dateTo,
      limit: parseInt(limit),
      skip: parseInt(skip)
    });
    
    res.json({ success: true, movements });
  } catch (error) {
    next(error);
  }
});

// GET /api/movements/shipment/:shipmentId/pending - Get pending movements for a shipment
router.get("/shipment/:shipmentId/pending", async (req, res, next) => {
  try {
    const movements = await movementEngine.getPendingMovements(req.params.shipmentId);
    res.json({ success: true, movements });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements - Record a movement (staff/admin)
router.post("/", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordMovement({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/collection - Record collection
router.post("/collection", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordCollection({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/hub-arrival - Record hub arrival
router.post("/hub-arrival", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordHubArrival({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/hub-departure - Record hub departure
router.post("/hub-departure", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordHubDeparture({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/transit-arrival - Record transit arrival
router.post("/transit-arrival", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordTransitArrival({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/transit-departure - Record transit departure
router.post("/transit-departure", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordTransitDeparture({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/customs-processing - Record customs processing
router.post("/customs-processing", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordCustomsProcessing({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/customs-released - Record customs released
router.post("/customs-released", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordCustomsReleased({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/customs-held - Record customs held
router.post("/customs-held", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordCustomsHeld({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/delivery-attempt - Record delivery attempt
router.post("/delivery-attempt", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordDeliveryAttempt({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/delivery-completed - Record delivery completed
router.post("/delivery-completed", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordDeliveryCompleted({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/delivery-failed - Record delivery failed
router.post("/delivery-failed", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordDeliveryFailed({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/exception - Record exception
router.post("/exception", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordException({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/hold-placed - Record hold placed
router.post("/hold-placed", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordHoldPlaced({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

// POST /api/movements/hold-resolved - Record hold resolved
router.post("/hold-resolved", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const movement = await movementEngine.recordHoldResolved({
      ...req.body,
      recordedBy: req.user.id,
      recordedByRole: req.user.role
    });
    
    res.status(201).json({ success: true, movement });
  } catch (error) {
    next(error);
  }
});

export default router;
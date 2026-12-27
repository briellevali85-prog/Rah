import express from "express";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import TransportConnection from "../models/TransportConnection.js";

const router = express.Router();

// All routes require authentication and staff/admin role
router.use(authenticate);
router.use(authorize("staff", "admin"));

// GET /api/connections - List all connections with filtering
router.get("/", async (req, res, next) => {
  try {
    const { 
      fromHub, 
      toHub, 
      transportMode, 
      operationalStatus,
      service,
      page = 1, 
      limit = 50 
    } = req.query;

    const query = {};
    if (fromHub) query.fromHub = fromHub.toUpperCase();
    if (toHub) query.toHub = toHub.toUpperCase();
    if (transportMode) query.transportMode = transportMode;
    if (operationalStatus) query.operationalStatus = operationalStatus;
    if (service) query.supportedServices = service;

    const connections = await TransportConnection.find(query)
      .sort({ fromHub: 1, toHub: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const total = await TransportConnection.countDocuments(query);

    res.json({
      success: true,
      connections,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/connections/:id - Get single connection
router.get("/:id", async (req, res, next) => {
  try {
    const connection = await TransportConnection.findById(req.params.id).lean();
    if (!connection) {
      return res.status(404).json({ success: false, message: "Connection not found" });
    }
    res.json({ success: true, connection });
  } catch (error) {
    next(error);
  }
});

// POST /api/connections - Create new connection
router.post("/", async (req, res, next) => {
  try {
    const connection = new TransportConnection({
      ...req.body,
      fromHub: req.body.fromHub?.toUpperCase(),
      toHub: req.body.toHub?.toUpperCase()
    });
    await connection.save();
    res.status(201).json({ success: true, connection });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "Connection already exists" });
    }
    next(error);
  }
});

// PATCH /api/connections/:id - Update connection
router.patch("/:id", async (req, res, next) => {
  try {
    const updates = { ...req.body };
    if (updates.fromHub) updates.fromHub = updates.fromHub.toUpperCase();
    if (updates.toHub) updates.toHub = updates.toHub.toUpperCase();
    
    const connection = await TransportConnection.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    
    if (!connection) {
      return res.status(404).json({ success: false, message: "Connection not found" });
    }
    
    res.json({ success: true, connection });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/connections/:id - Delete connection (soft delete)
router.delete("/:id", async (req, res, next) => {
  try {
    const connection = await TransportConnection.findByIdAndUpdate(
      req.params.id,
      { $set: { operationalStatus: "inactive" } },
      { new: true }
    );
    
    if (!connection) {
      return res.status(404).json({ success: false, message: "Connection not found" });
    }
    
    res.json({ success: true, message: "Connection marked as inactive" });
  } catch (error) {
    next(error);
  }
});

// GET /api/connections/route/:fromHub/:toHub - Find connections between two hubs
router.get("/route/:fromHub/:toHub", async (req, res, next) => {
  try {
    const fromHub = req.params.fromHub.toUpperCase();
    const toHub = req.params.toHub.toUpperCase();
    
    const connections = await TransportConnection.find({
      fromHub,
      toHub,
      operationalStatus: "active"
    }).lean();
    
    res.json({ success: true, connections });
  } catch (error) {
    next(error);
  }
});

export default router;
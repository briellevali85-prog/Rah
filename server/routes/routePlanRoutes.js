import express from "express";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import RoutePlan from "../models/RoutePlan.js";
import Shipment from "../models/Shipment.js";
import routeEngine from "../services/routeEngine.js";
import { buildManualRouteStops, stopsToLegs } from "../services/manualRouteService.js";
import CustomsRecord from "../models/CustomsRecord.js";

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// GET /api/route-plans - List route plans (staff/admin only for list)
router.get("/", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const { 
      status, 
      originHub, 
      destinationHub,
      page = 1, 
      limit = 50 
    } = req.query;

    const query = {};
    if (status) query.status = status;
    if (originHub) query.originHub = originHub.toUpperCase();
    if (destinationHub) query.destinationHub = destinationHub.toUpperCase();

    const routePlans = await RoutePlan.find(query)
      .populate("shipment", "trackingNumber service status")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const total = await RoutePlan.countDocuments(query);

    res.json({
      success: true,
      routePlans,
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

// GET /api/route-plans/shipment/:shipmentId - Get route plan for a shipment
router.get("/shipment/:shipmentId", async (req, res, next) => {
  try {
    const shipment = await Shipment.findById(req.params.shipmentId).select("customer");
    if (!shipment) {
      return res.status(404).json({ success: false, message: "Shipment not found" });
    }
    if (req.user.role === "customer" && String(shipment.customer) !== String(req.user.id)) {
      return res.status(404).json({ success: false, message: "Route plan not found" });
    }

    const routePlan = await RoutePlan.findOne({
      shipment: req.params.shipmentId,
      isActive: { $ne: false },
      ...(req.user.role === "customer" && { status: { $in: ["confirmed", "in_progress", "completed"] } }),
    })
      .populate("legs.transportConnection")
      .populate("stops.location")
      .lean();
    
    if (!routePlan) {
      return res.status(404).json({ success: false, message: "Route plan not found" });
    }
    
    res.json({ success: true, routePlan });
  } catch (error) {
    next(error);
  }
});

router.get("/shipment/:shipmentId/history", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const routes = await RoutePlan.find({ shipment: req.params.shipmentId })
      .populate("confirmedBy", "fullName")
      .populate("createdBy", "fullName")
      .sort({ version: -1, createdAt: -1 })
      .lean();
    res.json({ success: true, routes });
  } catch (error) {
    next(error);
  }
});

// GET /api/route-plans/:id - Get single route plan
router.get("/:id", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const routePlan = await RoutePlan.findById(req.params.id)
      .populate("legs.transportConnection")
      .populate("stops.location")
      .populate("shipment", "trackingNumber service status")
      .lean();
    
    if (!routePlan) {
      return res.status(404).json({ success: false, message: "Route plan not found" });
    }
    
    res.json({ success: true, routePlan });
  } catch (error) {
    next(error);
  }
});

// POST /api/route-plans - Create route plan (staff/admin)
router.post("/", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const { shipmentId, stops, notes = "", internalNotes = "", baseRouteId, changeReason = "" } = req.body;
    
    if (!shipmentId) {
      return res.status(400).json({ success: false, message: "Shipment ID is required" });
    }
    
    const shipment = await Shipment.findById(shipmentId);
    if (!shipment) {
      return res.status(404).json({ success: false, message: "Shipment not found" });
    }
    
    const manualStops = await buildManualRouteStops(stops);
    const legs = stopsToLegs(manualStops);
    const existing = await RoutePlan.findOne({ shipment: shipmentId, isActive: { $ne: false } });
    let routePlan;
    if (existing && ["confirmed", "in_progress", "completed"].includes(existing.status)) {
      if (!baseRouteId || String(existing._id) !== String(baseRouteId)) {
        return res.status(409).json({ success: false, message: "Provide the active route and a reason to create a new version." });
      }
      if (String(changeReason).trim().length < 5) {
        return res.status(400).json({ success: false, message: "A route-change reason of at least 5 characters is required." });
      }
      const nextLocationIds = new Set(manualStops.map((stop) => String(stop.location)));
      const reachedStops = existing.stops.filter((stop) => ["reached", "completed"].includes(stop.status));
      if (reachedStops.some((stop) => !nextLocationIds.has(String(stop.location)))) {
        return res.status(409).json({
          success: false,
          message: "A reached or processed stop cannot be removed without an authorised exception workflow."
        });
      }
      routePlan = new RoutePlan({
        shipment: shipmentId,
        version: (Number(existing.version) || 1) + 1,
        previousVersion: existing._id,
        changeReason: String(changeReason).trim(),
        isActive: true,
      });
      existing.isActive = false;
      await existing.save();
    } else {
      routePlan = existing || new RoutePlan({ shipment: shipmentId, version: 1 });
    }

    routePlan.status = "draft";
    routePlan.isActive = true;
    routePlan.selectionType = "manual";
    routePlan.originHub = manualStops[0].locationCode;
    routePlan.destinationHub = manualStops.at(-1).locationCode;
    routePlan.stops = manualStops;
    routePlan.legs = legs;
    routePlan.notes = String(notes).trim().slice(0, 3000);
    routePlan.internalNotes = String(internalNotes).trim().slice(0, 3000);
    routePlan.createdBy = routePlan.createdBy || req.user.id;
    routePlan.updatedBy = req.user.id;
    await routePlan.save();
    
    res.status(201).json({ success: true, routePlan });
  } catch (error) {
    next(error);
  }
});

// POST /api/route-plans/calculate - Calculate route for a shipment
router.post("/calculate", authorize("staff", "admin"), async (req, res, next) => {
  return res.status(410).json({
    success: false,
    message: "Automatic route selection is disabled. Build and confirm the route manually."
  });
});

// PATCH /api/route-plans/:id - Update route plan (staff/admin)
router.patch("/:id", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const routePlan = await RoutePlan.findById(req.params.id);
    if (!routePlan) {
      return res.status(404).json({ success: false, message: "Route plan not found" });
    }
    if (["confirmed", "in_progress", "completed"].includes(routePlan.status)) {
      return res.status(409).json({ success: false, message: "Confirmed routes cannot be overwritten. Create a new route version." });
    }

    if (req.body.stops) {
      routePlan.stops = await buildManualRouteStops(req.body.stops);
      routePlan.legs = stopsToLegs(routePlan.stops);
      routePlan.originHub = routePlan.stops[0].locationCode;
      routePlan.destinationHub = routePlan.stops.at(-1).locationCode;
    }
    if (req.body.notes !== undefined) routePlan.notes = String(req.body.notes).trim().slice(0, 3000);
    if (req.body.internalNotes !== undefined) routePlan.internalNotes = String(req.body.internalNotes).trim().slice(0, 3000);
    routePlan.updatedBy = req.user.id;
    await routePlan.save();
    res.json({ success: true, routePlan });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/route-plans/:id/leg/:legIndex - Update leg status
router.patch("/:id/leg/:legIndex", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const legIndex = parseInt(req.params.legIndex);
    const { status, ...updates } = req.body;
    
    if (!status) {
      return res.status(400).json({ success: false, message: "Status is required" });
    }
    
    const routePlan = await routeEngine.updateLegStatus(req.params.id, legIndex, status, updates);
    
    res.json({ success: true, routePlan });
  } catch (error) {
    next(error);
  }
});

// POST /api/route-plans/:id/confirm - Confirm route plan
router.post("/:id/confirm", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const routePlan = await RoutePlan.findById(req.params.id).populate("stops.location");
    
    if (!routePlan) {
      return res.status(404).json({ success: false, message: "Route plan not found" });
    }
    if (!routePlan.stops?.length) {
      return res.status(400).json({ success: false, message: "Add route stops before confirmation." });
    }
    if (routePlan.stops.some((stop) => !stop.location
      || stop.location.operationalStatus !== "active"
      || !Number.isFinite(stop.location.coordinates?.lat)
      || !Number.isFinite(stop.location.coordinates?.lng))) {
      return res.status(409).json({ success: false, message: "All selected locations must remain active with valid coordinates." });
    }

    routePlan.status = "confirmed";
    routePlan.confirmedBy = req.user.id;
    routePlan.confirmedAt = new Date();
    routePlan.updatedBy = req.user.id;
    await routePlan.save();
    await Promise.all(routePlan.stops.filter((stop) => stop.customsRequired).map((stop) =>
      CustomsRecord.findOneAndUpdate(
        { shipment: routePlan.shipment, routePlan: routePlan._id, stopSequence: stop.sequence },
        {
          $setOnInsert: {
            shipment: routePlan.shipment,
            routePlan: routePlan._id,
            location: stop.location,
            stopSequence: stop.sequence,
            processType: stop.customsProcess,
          },
          $push: {
            history: { status: "pending", notes: "Created when route was confirmed.", updatedBy: req.user.id }
          }
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      )
    ));
    
    res.json({ success: true, routePlan });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/route-plans/:id - Cancel route plan
router.delete("/:id", authorize("staff", "admin"), async (req, res, next) => {
  try {
    const routePlan = await RoutePlan.findByIdAndUpdate(
      req.params.id,
      { $set: { status: "cancelled" } },
      { new: true }
    );
    
    if (!routePlan) {
      return res.status(404).json({ success: false, message: "Route plan not found" });
    }
    
    res.json({ success: true, message: "Route plan cancelled" });
  } catch (error) {
    next(error);
  }
});

export default router;
import express from "express";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import Hub from "../models/Hub.js";
import { syncVerifiedHubs } from "../services/verifiedHubSync.js";

const router = express.Router();

// All routes require authentication and staff/admin role
router.use(authenticate);
router.use(authorize("staff", "admin"));

// GET /api/hubs - List all hubs with filtering
router.get("/", async (req, res, next) => {
  try {
    const { 
      region, 
      country, 
      state,
      operationalStatus, 
      role,
      capabilities,
      search,
      category,
      eligible,
      all,
      page = 1, 
      limit = 100
    } = req.query;

    const query = {};
    if (region) query.region = region;
    if (country) query.country = { $regex: new RegExp(country, "i") };
    if (state) query.state = { $regex: new RegExp(state, "i") };
    if (operationalStatus) query.operationalStatus = operationalStatus;
    if (role) query.role = role;
    if (category) query.locationCategory = category;
    if (eligible === "true") {
      query.operationalStatus = "active";
      query["coordinates.lat"] = { $gte: -90, $lte: 90 };
      query["coordinates.lng"] = { $gte: -180, $lte: 180 };
    }
    if (typeof search === "string" && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = ["name", "city", "country", "code"].map((field) => ({
        [field]: { $regex: escaped, $options: "i" }
      }));
    }
    if (capabilities) {
      const caps = capabilities.split(",").map(c => c.trim());
      query.capabilities = { $all: caps };
    }

    const numericLimit = Math.min(500, Math.max(1, Number.parseInt(limit, 10) || 100));
    let queryBuilder = Hub.find(query).sort({ country: 1, state: 1, city: 1, name: 1 });
    if (all !== "true") {
      queryBuilder = queryBuilder
        .skip((Math.max(1, Number.parseInt(page, 10) || 1) - 1) * numericLimit)
        .limit(numericLimit);
    }
    const hubs = await queryBuilder.lean();

    const total = await Hub.countDocuments(query);

    res.json({
      success: true,
      hubs,
      pagination: {
        page: parseInt(page),
        limit: all === "true" ? total : numericLimit,
        total,
        totalPages: all === "true" ? 1 : Math.ceil(total / numericLimit)
      }
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/hubs/:code - Get single hub
router.get("/:code", async (req, res, next) => {
  try {
    const hub = await Hub.findOne({ code: req.params.code.toUpperCase() }).lean();
    if (!hub) {
      return res.status(404).json({ success: false, message: "Hub not found" });
    }
    res.json({ success: true, hub });
  } catch (error) {
    next(error);
  }
});

router.post("/seed/verified-network", authorize("admin"), async (req, res, next) => {
  try {
    const summary = await syncVerifiedHubs(req.user.id);
    res.status(summary.failed.length ? 207 : 200).json({
      success: summary.failed.length === 0,
      ...summary,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/hubs - Create new hub
router.post("/", async (req, res, next) => {
  try {
    if (!req.body.countryCode || !req.body.code || !req.body.name) {
      return res.status(400).json({ success: false, message: "Code, name and country code are required." });
    }
    if (req.body.operationalStatus === "active"
      && (!Number.isFinite(Number(req.body.coordinates?.lat))
        || !Number.isFinite(Number(req.body.coordinates?.lng)))) {
      return res.status(400).json({ success: false, message: "Active locations require valid latitude and longitude." });
    }
    if (req.body.operationalStatus === "active" && req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Only administrators can activate locations." });
    }
    const hub = new Hub({
      ...req.body,
      code: req.body.code?.toUpperCase(),
      createdBy: req.user.id,
      updatedBy: req.user.id
    });
    await hub.save();
    res.status(201).json({ success: true, hub });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "Hub code already exists" });
    }
    next(error);
  }
});

// PATCH /api/hubs/:code - Update hub
router.patch("/:code", async (req, res, next) => {
  try {
    const updates = { ...req.body };
    if (updates.operationalStatus && req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Only administrators can activate or deactivate locations." });
    }
    if (updates.operationalStatus === "active"
      && (!Number.isFinite(Number(updates.coordinates?.lat))
        || !Number.isFinite(Number(updates.coordinates?.lng)))) {
      const current = await Hub.findOne({ code: req.params.code.toUpperCase() }).select("coordinates");
      if (!current || !Number.isFinite(current.coordinates?.lat) || !Number.isFinite(current.coordinates?.lng)) {
        return res.status(400).json({ success: false, message: "Active locations require valid latitude and longitude." });
      }
    }
    if (updates.code) updates.code = updates.code.toUpperCase();
    updates.updatedBy = req.user.id;
    
    const hub = await Hub.findOneAndUpdate(
      { code: req.params.code.toUpperCase() },
      { $set: updates },
      { new: true, runValidators: true }
    );
    
    if (!hub) {
      return res.status(404).json({ success: false, message: "Hub not found" });
    }
    
    res.json({ success: true, hub });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/hubs/:code - Delete hub (soft delete by setting inactive)
router.delete("/:code", authorize("admin"), async (req, res, next) => {
  try {
    const hub = await Hub.findOneAndUpdate(
      { code: req.params.code.toUpperCase() },
      { $set: { operationalStatus: "inactive", updatedBy: req.user.id } },
      { new: true }
    );
    
    if (!hub) {
      return res.status(404).json({ success: false, message: "Hub not found" });
    }
    
    res.json({ success: true, message: "Hub marked as inactive" });
  } catch (error) {
    next(error);
  }
});

// GET /api/hubs/:code/connections - Get connections for a hub
router.get("/:code/connections", async (req, res, next) => {
  try {
    const TransportConnection = (await import("../models/TransportConnection.js")).default;
    const code = req.params.code.toUpperCase();
    
    const [outbound, inbound] = await Promise.all([
      TransportConnection.find({ fromHub: code, operationalStatus: "active" }).lean(),
      TransportConnection.find({ toHub: code, operationalStatus: "active" }).lean()
    ]);
    
    res.json({ success: true, outbound, inbound });
  } catch (error) {
    next(error);
  }
});

export default router;
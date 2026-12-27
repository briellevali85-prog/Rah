import express from "express";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import RouteTemplate from "../models/RouteTemplate.js";
import { buildManualRouteStops } from "../services/manualRouteService.js";

const router = express.Router();
router.use(authenticate, authorize("staff", "admin"));

router.get("/", async (req, res, next) => {
  try {
    const templates = await RouteTemplate.find({ active: true }).sort({ updatedAt: -1 });
    res.json({ success: true, templates });
  } catch (error) {
    next(error);
  }
});

router.post("/", authorize("admin"), async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    if (name.length < 3) return res.status(400).json({ success: false, message: "Template name must contain at least 3 characters." });
    const stops = await buildManualRouteStops(req.body.stops);
    const template = await RouteTemplate.create({
      name,
      description: String(req.body.description || "").trim(),
      originHub: stops[0].locationCode,
      destinationHub: stops.at(-1).locationCode,
      stops,
      createdBy: req.user.id,
      updatedBy: req.user.id,
    });
    res.status(201).json({ success: true, template });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id/deactivate", authorize("admin"), async (req, res, next) => {
  try {
    const template = await RouteTemplate.findByIdAndUpdate(
      req.params.id,
      { $set: { active: false, updatedBy: req.user.id } },
      { new: true }
    );
    if (!template) return res.status(404).json({ success: false, message: "Route template not found." });
    res.json({ success: true, template });
  } catch (error) {
    next(error);
  }
});

export default router;

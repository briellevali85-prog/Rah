import express from "express";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import CustomsRecord from "../models/CustomsRecord.js";
import RoutePlan from "../models/RoutePlan.js";
import Shipment from "../models/Shipment.js";

const router = express.Router();
router.use(authenticate, authorize("staff", "admin"));

router.get("/shipment/:shipmentId", async (req, res, next) => {
  try {
    const records = await CustomsRecord.find({ shipment: req.params.shipmentId })
      .populate("location", "name code city country")
      .populate("history.updatedBy", "fullName")
      .sort({ routePlan: -1, stopSequence: 1 });
    res.json({ success: true, records });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const validStatuses = ["pending", "documents_required", "processing", "inspection", "released", "rejected"];
    const { status, notes, documents } = req.body;
    if (status === "held") {
      return res.status(409).json({
        success: false,
        message: "Use Shipment Progress → Place shipment on hold to hold the shipment. Customs status and shipment hold are separate workflows.",
      });
    }
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: "Select a valid customs status." });
    }
    if (notes !== undefined && (typeof notes !== "string" || notes.trim().length > 3000)) {
      return res.status(400).json({ success: false, message: "Customs notes cannot exceed 3000 characters." });
    }
    if (documents !== undefined && (!Array.isArray(documents) || documents.some((item) => typeof item !== "string" || item.length > 200))) {
      return res.status(400).json({ success: false, message: "Customs documents must be valid labels." });
    }

    const record = await CustomsRecord.findById(req.params.id);
    if (!record) return res.status(404).json({ success: false, message: "Customs record not found." });
    if (status) record.status = status;
    if (notes !== undefined) record.notes = notes.trim();
    if (documents !== undefined) record.documents = documents.map((item) => item.trim()).filter(Boolean);
    record.history.push({
      status: record.status,
      notes: notes?.trim() || "Customs record updated.",
      updatedBy: req.user.id,
    });
    await record.save();
    await record.populate("location", "name code city country");
    await RoutePlan.updateOne(
      { _id: record.routePlan, "stops.sequence": record.stopSequence },
      {
        $set: {
          "stops.$.status": ["held", "rejected"].includes(record.status)
            ? "exception"
            : ["released"].includes(record.status)
              ? "reached"
              : record.status === "pending"
                ? "planned"
                : "processing",
          "stops.$.latestEvent": `Customs ${record.status.replaceAll("_", " ")}`,
          "stops.$.reachedAt": record.status === "pending" ? null : new Date(),
          "stops.$.completedAt": null,
        }
      }
    );
    const shipment = await Shipment.findById(record.shipment);
    if (shipment) {
      shipment.trackingHistory.push({
        status: shipment.status,
        eventCode: record.status === "released" ? "customs_released" : "customs_processing",
        title: `Customs ${record.status.replaceAll("_", " ")}`,
        description: record.status === "released"
          ? "Customs clearance was completed at this checkpoint. Awaiting the next recorded movement."
          : `Customs status is ${record.status.replaceAll("_", " ")} at this checkpoint.`,
        location: record.location?.name || "",
        mapDistrict: "",
        routePlan: record.routePlan,
        routeStopSequence: record.stopSequence,
        source: "admin",
        createdBy: req.user.id,
        timestamp: new Date(),
      });
      await shipment.save();
    }
    res.json({ success: true, record });
  } catch (error) {
    next(error);
  }
});

export default router;

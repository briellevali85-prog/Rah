import express from "express";
import { calculateQuote, createQuoteConfirmation, getPricingCurrencyConfig } from "../services/pricingService.js";

const router = express.Router();
router.get("/config", async (req, res, next) => {
  try {
    res.json({ success: true, ...await getPricingCurrencyConfig() });
  } catch (error) {
    next(error);
  }
});

router.post("/quote", async (req, res, next) => {
  try {
    if (!["domestic", "international", "express", "same_day", "business"].includes(req.body.service || "domestic")) {
      return res.status(400).json({ success: false, message: "Please select a valid shipping service." });
    }
    const shipmentType = req.body.shipmentType || "packages";
    if (!["documents", "packages"].includes(shipmentType)) {
      return res.status(400).json({ success: false, message: "Please select documents or packages." });
    }
    if (req.body.packages !== undefined && (!Array.isArray(req.body.packages) || req.body.packages.length === 0)) {
      return res.status(400).json({ success: false, message: "Add at least one package entry." });
    }
    const packages = req.body.packages || [req.body];
    if (!Array.isArray(packages) || packages.length === 0 || packages.length > 20) {
      return res.status(400).json({ success: false, message: "Add between 1 and 20 package entries." });
    }
    for (const [index, item] of packages.entries()) {
      const itemNumber = index + 1;
      if (!Number.isFinite(Number(item.weightKg)) || Number(item.weightKg) < 0.01) {
        return res.status(400).json({ success: false, message: `Weight for item ${itemNumber} must be at least 0.01 kg.` });
      }
      if (!Number.isInteger(Number(item.quantity ?? 1)) || Number(item.quantity ?? 1) < 1 || Number(item.quantity ?? 1) > 1000) {
        return res.status(400).json({ success: false, message: `Quantity for item ${itemNumber} must be a whole number between 1 and 1000.` });
      }
      const dimensions = [item.lengthCm ?? 0, item.widthCm ?? 0, item.heightCm ?? 0];
      if (dimensions.some((value) => !Number.isFinite(Number(value)) || Number(value) < 0)) {
        return res.status(400).json({ success: false, message: `Dimensions for item ${itemNumber} must be zero or greater.` });
      }
      const requirePackageDimensions = req.body.shipmentType === "packages" || Array.isArray(req.body.packages);
      if (requirePackageDimensions && shipmentType === "packages" && dimensions.some((value) => Number(value) <= 0)) {
        return res.status(400).json({ success: false, message: `Enter all three dimensions for package ${itemNumber}.` });
      }
    }
    const quoteInput = { ...req.body, shipmentType, packages };
    const quote = await calculateQuote(quoteInput);
    return res.json({
      success: true,
      quote: {
        ...quote,
        confirmationToken: createQuoteConfirmation(quoteInput, quote),
      },
    });
  } catch (error) {
    return next(error);
  }
});

export default router;

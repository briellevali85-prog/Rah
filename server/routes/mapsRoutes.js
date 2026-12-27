import express from "express";
import { authenticate } from "../middleware/authMiddleware.js";
import { createGeocodeConfirmation, geocodeAddress } from "../services/geocodingService.js";

const router = express.Router();

router.post("/geocode", authenticate, async (req, res, next) => {
  try {
    const { street, district, city, state, postalCode, country } = req.body;
    if (![street, city, country].every((part) => typeof part === "string" && part.trim())) {
      return res.status(400).json({
        success: false,
        message: "Street, city and country are required to locate an address.",
      });
    }

    const address = { street, district, city, state, postalCode, country };
    const result = await geocodeAddress(address);
    result.confirmationToken = createGeocodeConfirmation(req.user.id, address, result);
    return res.json({ success: true, result });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    return next(error);
  }
});

export default router;

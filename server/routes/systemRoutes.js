import express from "express";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import SystemConfig from "../models/SystemConfig.js";
import {
  getAedUsdConfig,
  getFrankfurterSnapshot,
  isFrankfurterSnapshotFresh,
  refreshFrankfurterRates,
} from "../services/frankfurterService.js";

const router = express.Router();

// GET /api/system/crypto-rates   – staff can read the current rates
router.get("/crypto-rates", authenticate, authorize("staff", "admin"), async (req, res) => {
  const doc = await SystemConfig.findOne({ key: "crypto-rates" });
  res.json(doc ? doc.value : {});
});

// POST /api/system/crypto-rates  – staff can write new rates
router.post("/crypto-rates", authenticate, authorize("staff", "admin"), async (req, res) => {
  try {
    const body = req.body;
    if (!body || typeof body !== "object") {
      return res.status(400).json({ success: false, message: "Invalid JSON payload." });
    }
    await SystemConfig.findOneAndUpdate(
      { key: "crypto-rates" },
      { value: body, updatedAt: new Date() },
      { upsert: true, new: true }
    );
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

router.get("/fx-settings", authenticate, authorize("staff", "admin"), async (req, res, next) => {
  try {
    const [anchor, doc] = await Promise.all([
      getAedUsdConfig(),
      SystemConfig.findOne({ key: "fx-aed-usd" }).lean(),
    ]);
    res.json({
      success: true,
      anchor,
      history: doc?.value?.history || [],
      frankfurter: getFrankfurterSnapshot(),
      fresh: isFrankfurterSnapshotFresh(),
    });
  } catch (error) {
    next(error);
  }
});

router.patch("/fx-settings", authenticate, authorize("admin"), async (req, res, next) => {
  try {
    const aedPerUsd = Number(req.body.aedPerUsd);
    const sourceNote = String(req.body.sourceNote || "").trim();
    if (!Number.isFinite(aedPerUsd) || aedPerUsd <= 0 || aedPerUsd > 20) {
      return res.status(400).json({ success: false, message: "Enter a positive AED per USD value." });
    }
    if (sourceNote.length < 3 || sourceNote.length > 500) {
      return res.status(400).json({ success: false, message: "Provide a source note between 3 and 500 characters." });
    }
    const existing = await SystemConfig.findOne({ key: "fx-aed-usd" });
    const previous = existing?.value || {};
    const history = [...(previous.history || []), {
      aedPerUsd: previous.aedPerUsd || null,
      sourceNote: previous.sourceNote || "",
      changedAt: new Date(),
      changedBy: req.user.id,
    }].slice(-50);
    const value = {
      aedPerUsd,
      sourceNote,
      history,
      updatedAt: new Date(),
      updatedBy: req.user.id,
    };
    const doc = await SystemConfig.findOneAndUpdate(
      { key: "fx-aed-usd" },
      { $set: { value, updatedAt: new Date() } },
      { upsert: true, new: true }
    );
    res.json({ success: true, anchor: doc.value, history: doc.value.history });
  } catch (error) {
    next(error);
  }
});

router.post("/fx-settings/refresh", authenticate, authorize("staff", "admin"), async (req, res, next) => {
  try {
    const snapshot = await refreshFrankfurterRates();
    res.json({ success: true, frankfurter: snapshot, fresh: true });
  } catch (error) {
    next(error);
  }
});

export default router;
import express from "express";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import SystemConfig from "../models/SystemConfig.js";
import User from "../models/User.js";
import {
  getAedUsdConfig,
  getFrankfurterSnapshot,
  isFrankfurterSnapshotFresh,
  refreshFrankfurterRates,
} from "../services/frankfurterService.js";

const router = express.Router();

router.get("/whatsapp-contact", async (req, res, next) => {
  try {
    const config = await SystemConfig.findOne({ key: "whatsapp-contact" }).lean();
    const configuredNumber = String(config?.value?.number || process.env.WHATSAPP_CONTACT_NUMBER || "").replace(/[^\d]/g, "");
    return res.json({ success: true, number: configuredNumber });
  } catch (error) { next(error); }
});

router.put("/whatsapp-contact", authenticate, authorize("admin"), async (req, res, next) => {
  try {
    const number = String(req.body.number || "").replace(/[^\d]/g, "");
    if (number && (number.length < 8 || number.length > 15)) {
      return res.status(400).json({ success: false, message: "Enter the WhatsApp number in international format with 8-15 digits and no + sign." });
    }
    await SystemConfig.findOneAndUpdate(
      { key: "whatsapp-contact" },
      { key: "whatsapp-contact", value: { number, updatedBy: req.user.id, updatedAt: new Date() }, updatedAt: new Date() },
      { upsert: true }
    );
    return res.json({ success: true, number });
  } catch (error) { next(error); }
});

router.post("/bootstrap-admin", async (req, res, next) => {
  try {
    const bootstrapKey = process.env.ADMIN_BOOTSTRAP_KEY;
    const suppliedKey = String(req.get("X-RIHLA-Bootstrap-Key") || "");
    if (!bootstrapKey || suppliedKey.length !== bootstrapKey.length ||
      !crypto.timingSafeEqual(Buffer.from(suppliedKey), Buffer.from(bootstrapKey))) {
      return res.status(404).json({ success: false, message: "Not found." });
    }

    const email = String(req.body?.email || process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const fullName = String(req.body?.fullName || process.env.ADMIN_FULL_NAME || "").trim();
    const password = String(req.body?.password || process.env.ADMIN_PASSWORD || "");
    if (!email || !fullName || password.length < 12) {
      return res.status(400).json({ success: false, message: "Email, full name and a password of at least 12 characters are required." });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ success: false, message: "An account already exists for this email." });
    }

    await User.create({
      fullName,
      email,
      password: await bcrypt.hash(password, 12),
      role: "admin",
      accountStatus: "active",
      emailVerified: true,
    });
    return res.status(201).json({ success: true, message: "Administrator created. Remove ADMIN_BOOTSTRAP_KEY from Render now." });
  } catch (error) {
    next(error);
  }
});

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
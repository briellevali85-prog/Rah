import express from "express";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import User from "../models/User.js";
import { sendNotification } from "../services/notificationService.js";

const router = express.Router();

router.get("/", authenticate, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select("notificationHistory");
    res.json({ success: true, notifications: user?.notificationHistory || [] });
  } catch (error) {
    next(error);
  }
});

router.patch("/preferences", authenticate, async (req, res, next) => {
  try {
    const { email, sms, whatsapp } = req.body;
    const supplied = { email, sms, whatsapp };
    const entries = Object.entries(supplied).filter(([, value]) => value !== undefined);
    if (entries.some(([, value]) => typeof value !== "boolean")) {
      return res.status(400).json({
        success: false,
        message: "Notification preferences must be true or false.",
      });
    }

    if (entries.length === 0) {
      return res.status(400).json({ success: false, message: "At least one preference must be provided." });
    }

    const user = await User.findById(req.user.id).select("phone notificationPreferences");
    if (!user) return res.status(404).json({ success: false, message: "Customer not found." });
    if ((sms === true || whatsapp === true) && !user.phone) {
      return res.status(400).json({
        success: false,
        message: "Add a phone number before enabling SMS or WhatsApp notifications.",
      });
    }
    if (email === true && (!process.env.RESEND_API_KEY || !process.env.NOTIFICATION_FROM_EMAIL)) {
      return res.status(409).json({ success: false, message: "Email delivery is not configured." });
    }
    if (sms === true && (!process.env.BIRD_API_TOKEN || !process.env.BIRD_SMS_FROM)) {
      return res.status(409).json({ success: false, message: "SMS delivery is not configured." });
    }
    if (whatsapp === true && (!process.env.WHATSAPP_ACCESS_TOKEN || !process.env.WHATSAPP_PHONE_NUMBER_ID || !process.env.WHATSAPP_TEMPLATE_NAME)) {
      return res.status(409).json({ success: false, message: "WhatsApp delivery is not configured." });
    }

    for (const [type, value] of entries) {
      user.notificationPreferences[type] = value;
    }
    await user.save();

    return res.json({ success: true, preferences: user.notificationPreferences });
  } catch (error) {
    next(error);
  }
});

router.post("/send/:userId", authenticate, authorize("staff", "admin"), async (req, res, next) => {
  try {
    const { subject = "", message = "", type = "in_app" } = req.body;
    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ success: false, message: "Notification message is required." });
    }
    if (!["email", "sms", "whatsapp", "in_app"].includes(type)) {
      return res.status(400).json({ success: false, message: "Invalid notification type." });
    }

    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ success: false, message: "Customer not found." });
    if (type !== "in_app" && user.notificationPreferences?.[type] !== true) {
      return res.status(409).json({ success: false, message: `The customer has disabled ${type} notifications.` });
    }

    const entry = {
      type,
      subject: typeof subject === "string" ? subject.trim().slice(0, 200) : "",
      message: message.trim().slice(0, 4000),
      status: "queued",
      createdAt: new Date(),
    };
    try {
      const delivery = await sendNotification(user, type, entry.subject, entry.message);
      entry.status = "sent";
      entry.providerReference = delivery.providerReference;
    } catch (error) {
      entry.status = "failed";
      await User.findByIdAndUpdate(user._id, {
        $push: { notificationHistory: { $each: [entry], $slice: -100 } },
      });
      return res.status(error.status || 502).json({
        success: false,
        message: error.message || "Notification delivery failed.",
        notification: entry,
      });
    }

    await User.findByIdAndUpdate(user._id, {
      $push: { notificationHistory: { $each: [entry], $slice: -100 } },
    });
    return res.status(201).json({ success: true, notification: entry });
  } catch (error) {
    return next(error);
  }
});

export default router;

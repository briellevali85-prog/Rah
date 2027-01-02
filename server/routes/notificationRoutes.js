import express from "express";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import User from "../models/User.js";
import crypto from "node:crypto";
import { sendNotification, emailConfiguration, sendEmail } from "../services/notificationService.js";
import NotificationTemplate from "../models/NotificationTemplate.js";
import NotificationDelivery from "../models/NotificationDelivery.js";
import { NOTIFICATION_CATALOG } from "../services/notificationCatalog.js";
import { renderTemplate, processNotificationOutbox } from "../services/notificationService.js";
import SystemConfig from "../models/SystemConfig.js";

const router = express.Router();

router.get("/admin/configuration", authenticate, authorize("admin"), async (req, res) => {
  const config = emailConfiguration();
  res.json({
    success: true,
    provider: "Resend",
    configured: config.configured,
    enabled: config.enabled,
    fromName: config.fromName,
    replyTo: config.replyTo,
    identities: Object.fromEntries(Object.entries(config.identities).map(([key, value]) => [key, Boolean(value)])),
  });

  router.get("/admin/recipients", authenticate, authorize("admin"), async (req, res, next) => {
    try {
      const config = await SystemConfig.findOne({ key: "notification-recipients" }).lean();
      res.json({ success: true, recipients: config?.value?.recipients || [] });
    } catch (error) { next(error); }
  });

  router.put("/admin/recipients", authenticate, authorize("admin"), async (req, res, next) => {
    try {
      const recipients = [...new Set((req.body.recipients || []).map((item) => String(item).trim().toLowerCase()))];
      if (!recipients.length || recipients.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || recipients.length > 10) {
        return res.status(400).json({ success: false, message: "Provide 1-10 valid notification recipient email addresses." });
      }
      const config = await SystemConfig.findOneAndUpdate(
        { key: "notification-recipients" },
        { value: { recipients, updatedBy: req.user.id, updatedAt: new Date() }, updatedAt: new Date() },
        { upsert: true, new: true }
      );
      res.json({ success: true, recipients: config.value.recipients });
    } catch (error) { next(error); }
  });
});

router.get("/admin/templates", authenticate, authorize("admin"), async (req, res, next) => {
  try {
    const templates = await NotificationTemplate.find().sort({ category: 1, name: 1 }).lean();
    res.json({ success: true, templates, catalog: NOTIFICATION_CATALOG.map(([key, name, category, sender, , , essential, variables]) => ({ key, name, category, sender, essential, variables })) });
  } catch (error) { next(error); }
});

router.put("/admin/templates/:key", authenticate, authorize("admin"), async (req, res, next) => {
  try {
    const template = await NotificationTemplate.findOne({ key: req.params.key });
    if (!template) return res.status(404).json({ success: false, message: "Template not found." });
    const subject = String(req.body.subject || "").trim();
    const text = String(req.body.text || "").trim();
    const variables = Array.from(text.matchAll(/\{\{\s*([a-zA-Z]\w*)\s*\}\}/g), (match) => match[1]);
    const allowed = new Set(template.variables);
    if (!subject || !text || variables.some((variable) => !allowed.has(variable))) {
      return res.status(400).json({ success: false, message: "Subject/content are required and only the template's recognised variables may be used." });
    }
    template.subject = subject.slice(0, 200);
    template.text = text.slice(0, 20000);
    if (!template.essential && typeof req.body.enabled === "boolean") template.enabled = req.body.enabled;
    template.updatedBy = req.user.id;
    await template.save();
    res.json({ success: true, template });
  } catch (error) { next(error); }
});

router.post("/admin/templates/:key/preview", authenticate, authorize("admin"), async (req, res, next) => {
  try {
    const template = await NotificationTemplate.findOne({ key: req.params.key }).lean();
    if (!template) return res.status(404).json({ success: false, message: "Template not found." });
    const variables = Object.fromEntries(template.variables.map((key) => [key, `<${key}>`]));
    res.json({ success: true, preview: { subject: renderTemplate(template.subject, variables), text: renderTemplate(template.text, variables) } });
  } catch (error) { next(error); }
});

router.post("/admin/templates/:key/test", authenticate, authorize("admin"), async (req, res, next) => {
  try {
    const recipient = String(req.body.email || "").trim().toLowerCase();
    if (!recipient) return res.status(400).json({ success: false, message: "Test recipient email is required." });
    const template = await NotificationTemplate.findOne({ key: req.params.key }).lean();
    if (!template) return res.status(404).json({ success: false, message: "Template not found." });
    const variables = Object.fromEntries(template.variables.map((key) => [key, `<${key}>`]));
    const result = await sendEmail(recipient, `[TEST] ${renderTemplate(template.subject, variables)}`, renderTemplate(template.text, variables), { sender: template.sender });
    res.json({ success: true, providerId: result.id || "" });
  } catch (error) { next(error); }
});

router.post("/admin/templates/:key/restore", authenticate, authorize("admin"), async (req, res, next) => {
  try {
    const entry = NOTIFICATION_CATALOG.find(([key]) => key === req.params.key);
    if (!entry) return res.status(404).json({ success: false, message: "Default template not found." });
    const [, , , , subject, text] = entry;
    const template = await NotificationTemplate.findOneAndUpdate(
      { key: req.params.key },
      { subject, text, updatedBy: req.user.id },
      { new: true }
    );
    res.json({ success: true, template });
  } catch (error) { next(error); }
});

router.get("/admin/logs", authenticate, authorize("admin"), async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== "all") filter.status = req.query.status;
    if (req.query.category && req.query.category !== "all") filter.category = req.query.category;
    if (req.query.from || req.query.to) {
      filter.createdAt = {};
      if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
      if (req.query.to) filter.createdAt.$lte = new Date(`${req.query.to}T23:59:59.999Z`);
    }
    const logs = await NotificationDelivery.find(filter).sort({ createdAt: -1 }).limit(300).lean();
    res.json({ success: true, logs });
  } catch (error) { next(error); }
});

router.post("/admin/process-outbox", authenticate, authorize("admin"), async (req, res, next) => {
  try { res.json({ success: true, ...(await processNotificationOutbox()) }); } catch (error) { next(error); }
});

router.post("/webhook/resend", async (req, res, next) => {
  try {
    const secret = process.env.RESEND_WEBHOOK_SECRET;
    if (!secret) return res.status(503).json({ success: false, message: "Resend webhook is not configured." });
    const event = req.body;
    const signature = String(req.get("svix-signature") || "");
    const timestamp = String(req.get("svix-timestamp") || "");
    const id = String(req.get("svix-id") || "");
    if (!signature || !timestamp || !id || Math.abs(Date.now() - Number(timestamp) * 1000) > 5 * 60 * 1000) {
      return res.status(400).json({ success: false, message: "Invalid webhook headers." });
    }
    const secretBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
    const signed = `${id}.${timestamp}.${req.rawBody ? req.rawBody.toString("utf8") : JSON.stringify(event)}`;
    const expected = crypto.createHmac("sha256", secretBytes).update(signed).digest("base64");
    const valid = signature.split(" ").some((part) => {
      const candidate = part.startsWith("v1,") ? part.slice(3) : part;
      try { return crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(expected)); } catch { return false; }
    });
    if (!valid) return res.status(401).json({ success: false, message: "Invalid webhook signature." });
    const providerId = event.data?.email_id || event.data?.id;
    if (providerId) {
      const status = ({
        "email.sent": "accepted",
        "email.delivered": "delivered",
        "email.bounced": "bounced",
        "email.complained": "complained",
        "email.delivery_delayed": "retry",
        "email.failed": "failed",
      })[event.type];
      if (status) await NotificationDelivery.findOneAndUpdate(
        { providerId },
        { $set: { status, providerStatus: event.type, ...(status === "delivered" ? { deliveredAt: new Date() } : {}) } }
      );
    }
    res.json({ success: true, received: true });
  } catch (error) { next(error); }
});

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
    const { email } = req.body;
    const supplied = { email };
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
    if (email === true && (!process.env.RESEND_API_KEY || !(process.env.EMAIL_FROM || process.env.NOTIFICATION_FROM_EMAIL) || process.env.EMAIL_ENABLED === "false")) {
      return res.status(409).json({ success: false, message: "Email delivery is not configured." });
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
    if (!["email", "in_app"].includes(type)) {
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

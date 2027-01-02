import crypto from "node:crypto";
import User from "../models/User.js";
import NotificationDelivery from "../models/NotificationDelivery.js";
import NotificationTemplate from "../models/NotificationTemplate.js";
import SystemConfig from "../models/SystemConfig.js";
import { NOTIFICATION_CATALOG } from "./notificationCatalog.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const allowedVariables = new Set([
  "customerName", "trackingNumber", "shipmentReference", "origin", "destination",
  "shipmentStatus", "eventDate", "amount", "currency", "paymentReference",
  "refundReference", "supportReference", "actionUrl", "service", "holdReason",
  "requiredAction", "reference", "subject", "message",
]);

const providerError = (message, status = 503) => Object.assign(new Error(message), { status });

async function postJson(url, headers, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw providerError(data.message || data.error?.message || `Notification provider returned HTTP ${response.status}.`, response.status >= 500 ? 502 : 400);
  }
  return data;
}

function emailEnabled() {
  return process.env.EMAIL_ENABLED !== "false" && Boolean(process.env.RESEND_API_KEY);
}

export function emailConfiguration() {
  const identities = {
    general: process.env.EMAIL_FROM || process.env.NOTIFICATION_FROM_EMAIL || "",
    security: process.env.EMAIL_SECURITY_FROM || process.env.EMAIL_FROM || process.env.NOTIFICATION_FROM_EMAIL || "",
    billing: process.env.EMAIL_BILLING_FROM || process.env.EMAIL_FROM || process.env.NOTIFICATION_FROM_EMAIL || "",
    support: process.env.EMAIL_SUPPORT_FROM || process.env.SUPPORT_NOTIFICATION_EMAIL || process.env.EMAIL_FROM || process.env.NOTIFICATION_FROM_EMAIL || "",
    operations: process.env.EMAIL_OPERATIONS_FROM || process.env.OPERATIONS_NOTIFICATION_EMAIL || process.env.EMAIL_FROM || process.env.NOTIFICATION_FROM_EMAIL || "",
  };
  return {
    configured: emailEnabled() && Boolean(identities.general),
    enabled: emailEnabled(),
    fromName: process.env.EMAIL_FROM_NAME || "RIHLA Global",
    replyTo: process.env.EMAIL_REPLY_TO || process.env.SUPPORT_NOTIFICATION_EMAIL || "",
    identities,
  };
}

function senderIdentity(sender = "general") {
  const config = emailConfiguration();
  const from = config.identities[sender] || config.identities.general;
  if (!config.enabled || !from) throw providerError("Email delivery is not configured.");
  return { from, replyTo: config.replyTo };
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[character]));
}

export function renderTemplate(value, variables = {}) {
  const safeVariables = Object.fromEntries(
    Object.entries(variables).filter(([key]) => allowedVariables.has(key))
  );
  return String(value || "").replace(/\{\{\s*([a-zA-Z][\w]+)\s*\}\}/g, (_, key) =>
    allowedVariables.has(key) ? String(safeVariables[key] ?? "") : ""
  );
}

function emailHtml(subject, text) {
  const paragraphs = String(text).split(/\n{2,}/).map((paragraph) =>
    `<p style="margin:0 0 16px;color:#344054;line-height:1.7">${escapeHtml(paragraph).replaceAll("\n", "<br>")}</p>`
  ).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f5f6f8;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:28px 14px"><table role="presentation" width="100%" style="max-width:640px;background:#fff;border:1px solid #e4e8ef"><tr><td style="padding:28px;background:#1e2a3a;color:#fff"><div style="font-size:27px;font-weight:800;letter-spacing:2px">RIHLA <span style="color:#c9a24a;letter-spacing:0">»</span></div><div style="margin-top:5px;color:#e6cf98;font-size:12px;font-weight:700;letter-spacing:3px">GLOBAL LOGISTICS</div></td></tr><tr><td style="padding:32px 28px"><h1 style="margin:0 0 22px;color:#1e2a3a;font-size:24px;line-height:1.25">${escapeHtml(subject)}</h1>${paragraphs}</td></tr><tr><td style="padding:20px 28px;border-top:1px solid #e8ebef;color:#7b8492;font-size:11px;line-height:1.6">RIHLA Global Logistics · Mussafah West 05, Abu Dhabi, United Arab Emirates<br>Questions? Reply to this email or contact support@rihlaworldwide.com.</td></tr></table></td></tr></table></body></html>`;
}

export async function sendEmail(to, subject, text, options = {}) {
  const recipient = String(to || "").trim().toLowerCase();
  if (!EMAIL_PATTERN.test(recipient)) throw providerError("A valid recipient email is required.", 400);
  const { from, replyTo } = senderIdentity(options.sender);
  const payload = {
    from,
    to: [recipient],
    subject: String(subject || "RIHLA Global update").trim().slice(0, 200),
    text: String(text || ""),
    html: options.html || emailHtml(subject, text),
    ...(replyTo ? { reply_to: replyTo } : {}),
  };
  const eventId = options.idempotencyKey || `direct-email:${crypto.createHash("sha256").update(`${recipient}:${payload.subject}:${text}:${Date.now()}:${crypto.randomUUID()}`).digest("hex")}`;
  try {
    const result = await postJson("https://api.resend.com/emails", {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
    }, payload);
    if (options.log !== false) {
      await NotificationDelivery.create({
        eventKey: options.eventKey || "direct_email",
        eventId,
        templateKey: options.templateKey || "direct_email",
        recipient,
        reference: options.reference || "",
        category: options.category || "operations",
        subject: payload.subject,
        text: String(text || ""),
        status: "accepted",
        providerId: result.id || "",
        providerStatus: "accepted",
        sentAt: new Date(),
        attemptCount: 1,
        attempts: [{ status: "accepted", detail: result.id || "" }],
      });
    }
    return result;
  } catch (error) {
    if (options.log !== false) {
      await NotificationDelivery.create({
        eventKey: options.eventKey || "direct_email",
        eventId,
        templateKey: options.templateKey || "direct_email",
        recipient,
        reference: options.reference || "",
        category: options.category || "operations",
        subject: payload.subject,
        text: String(text || ""),
        status: "failed",
        failureReason: error.message,
        attemptCount: 1,
        attempts: [{ status: "failed", detail: error.message }],
      }).catch(() => {});
    }
    throw error;
  }
}

export async function ensureNotificationTemplates() {
  const operations = NOTIFICATION_CATALOG.map(([key, name, category, sender, subject, text, essential, variables]) => ({
    updateOne: {
      filter: { key },
      update: { $setOnInsert: { key, name, category, sender, subject, text, essential, enabled: true, variables } },
      upsert: true,
    },
  }));
  if (operations.length) await NotificationTemplate.bulkWrite(operations);
}

export async function getTemplate(key) {
  await ensureNotificationTemplates();
  return NotificationTemplate.findOne({ key });
}

export async function enqueueNotification({
  eventKey,
  eventId,
  recipient,
  recipientUser = null,
  shipment = null,
  payment = null,
  reference = "",
  category = eventKey,
  variables = {},
  sender = undefined,
  essential = undefined,
}) {
  const template = await getTemplate(eventKey);
  if (!template) throw new Error(`Unknown notification template: ${eventKey}`);
  const recipientEmail = String(recipient || "").trim().toLowerCase();
  if (!EMAIL_PATTERN.test(recipientEmail)) return null;
  const id = `${eventId || `${eventKey}:${reference}:${recipientEmail}`}`;
  const existing = await NotificationDelivery.findOne({ eventId: id }).lean();
  if (existing) return existing;
  const status = template.enabled || template.essential ? "queued" : "disabled";
  return NotificationDelivery.findOneAndUpdate(
    { eventId: id },
    {
      $setOnInsert: {
        eventKey,
        eventId: id,
        templateKey: template.key,
        recipient: recipientEmail,
        recipientUser,
        shipment,
        payment,
        reference,
        category,
        subject: renderTemplate(template.subject, variables),
        text: renderTemplate(template.text, variables),
        variables: Object.fromEntries(Object.entries(variables).filter(([key]) => allowedVariables.has(key))),
        status,
        maxAttempts: essential === false ? 3 : 4,
        nextAttemptAt: new Date(),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

async function deliverNotification(delivery) {
  const template = await NotificationTemplate.findOne({ key: delivery.templateKey }).lean();
  if (!template || (!template.enabled && !template.essential)) {
    delivery.status = "disabled";
    return delivery.save();
  }
  try {
    const response = await sendEmail(delivery.recipient, delivery.subject, delivery.text, {
      sender: template.sender,
      idempotencyKey: delivery.eventId,
      log: false,
    });
    delivery.status = "accepted";
    delivery.providerStatus = "accepted";
    delivery.providerId = response.id || "";
    delivery.sentAt = new Date();
    delivery.failureReason = "";
    delivery.attempts.push({ status: "accepted", detail: response.id || "" });
  } catch (error) {
    const temporary = error.status >= 500 || error.status === 429;
    delivery.attemptCount += 1;
    delivery.failureReason = String(error.message || "Email delivery failed.");
    delivery.attempts.push({ status: "failed", detail: delivery.failureReason });
    if (temporary && delivery.attemptCount < delivery.maxAttempts) {
      delivery.status = "retry";
      delivery.nextAttemptAt = new Date(Date.now() + (2 ** delivery.attemptCount) * 60 * 1000);
    } else {
      delivery.status = "failed";
      delivery.providerStatus = "failed";
    }
  }
  return delivery.save();
}

export async function processNotificationOutbox(limit = 20) {
  const now = new Date();
  const deliveries = await NotificationDelivery.find({
    $or: [
      { status: { $in: ["queued", "retry"] }, nextAttemptAt: { $lte: now } },
      { status: "processing", lockedAt: { $lt: new Date(now.getTime() - 10 * 60 * 1000) } },
    ],
    $expr: { $lt: ["$attemptCount", "$maxAttempts"] },
  }).sort({ createdAt: 1 }).limit(limit);
  const results = await Promise.allSettled(deliveries.map((delivery) => {
    delivery.status = "processing";
    delivery.lockedAt = new Date();
    return delivery.save().then(() => deliverNotification(delivery));
  }));
  return { processed: results.length, failed: results.filter((item) => item.status === "rejected").length };
}

let outboxTimer;
export function startNotificationOutbox() {
  const run = () => processNotificationOutbox().catch((error) =>
    console.error("Notification outbox failed:", error.message)
  );
  run();
  outboxTimer = setInterval(run, 30_000);
  outboxTimer.unref?.();
  return outboxTimer;
}

export async function sendTemplateNotification(input) {
  try {
    return await enqueueNotification(input);
  } catch (error) {
    console.error(`Unable to queue notification ${input.eventKey}:`, error.message);
    return { status: "failed", error: error.message };
  }
}

export async function getOperationsRecipients() {
  const config = await SystemConfig.findOne({ key: "notification-recipients" }).lean().catch(() => null);
  return [...new Set([
    ...(config?.value?.recipients || []),
    process.env.OPERATIONS_NOTIFICATION_EMAIL,
    process.env.EMAIL_OPERATIONS_RECIPIENT,
  ].filter(Boolean).map((item) => String(item).trim().toLowerCase()))];
}

export async function sendOperationsAlert({
  eventId,
  subject,
  message,
  reference = "",
  shipment = null,
  payment = null,
  actionUrl = `${process.env.CLIENT_URL || "https://www.rihlaworldwide.com"}/operations`,
}) {
  const recipients = await getOperationsRecipients();
  return Promise.all(recipients.map((recipient) => sendTemplateNotification({
    eventKey: "operations_alert",
    eventId: `${eventId}:${recipient}`,
    recipient,
    shipment,
    payment,
    reference,
    category: "operations",
    variables: { subject, message, reference, actionUrl },
  })));
}

export async function sendNotification(user, type, subject, message) {
  if (type === "in_app") return { providerReference: "" };
  if (type === "email") return sendEmail(user.email, subject || "RIHLA Global update", message);
  throw providerError("The requested notification channel is not supported.");
}

export function getAutomaticNotificationTypes(user) {
  const types = ["in_app"];
  const preferences = user?.notificationPreferences || {};
  if (preferences.email === true) types.push("email");
  return types;
}

export async function sendAutomaticNotification(user, subject, message, category = "", options = {}) {
  if (!user?._id) return [];
  if (category && user.notificationPreferences?.[category] === false && !options.essential) return [];
  const cleanSubject = String(subject || "RIHLA Global update").trim().slice(0, 200);
  const cleanMessage = String(message || "").trim().slice(0, 4000);
  if (!cleanMessage) return [];
  const entries = [];
  entries.push({ type: "in_app", subject: cleanSubject, message: cleanMessage, status: "sent", providerReference: "", createdAt: new Date() });
  if (user.notificationPreferences?.email !== false && (!category || user.notificationPreferences?.[category] !== false)) {
    const delivery = await enqueueNotification({
      eventKey: options.templateKey || "operations_alert",
      eventId: options.eventId || `${options.templateKey || "operations_alert"}:${options.reference || crypto.randomUUID()}`,
      recipient: user.email,
      recipientUser: user._id,
      shipment: options.shipment || null,
      payment: options.payment || null,
      reference: options.reference || "",
      category: options.category || category || "notification",
      variables: options.variables || { subject: cleanSubject, message: cleanMessage, reference: options.reference || "", actionUrl: options.actionUrl || process.env.CLIENT_URL || "https://www.rihlaworldwide.com", customerName: user.fullName || "Customer" },
      sender: options.sender,
      essential: options.essential,
    });
    entries.push({ type: "email", subject: cleanSubject, message: cleanMessage, status: delivery?.status === "failed" ? "failed" : "queued", providerReference: delivery?.providerId || "", createdAt: new Date() });
  }
  await User.findByIdAndUpdate(user._id, { $push: { notificationHistory: { $each: entries, $slice: -100 } } });
  return entries;
}

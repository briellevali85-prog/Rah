import SupportTicket from "../models/SupportTicket.js";
import Shipment from "../models/Shipment.js";
import User from "../models/User.js";
import { sendEmail } from "./notificationService.js";

const config = () => ({
  enabled: process.env.SUPPORT_REMINDERS_ENABLED === "true",
  firstDelayHours: Math.max(1, Number(process.env.SUPPORT_REMINDER_FIRST_DELAY_HOURS) || 24),
  intervalHours: Math.max(1, Number(process.env.SUPPORT_REMINDER_INTERVAL_HOURS) || 24),
  maxCount: Math.max(1, Number(process.env.SUPPORT_REMINDER_MAX_COUNT) || 3),
  quietStart: Math.min(23, Math.max(0, Number(process.env.SUPPORT_REMINDER_QUIET_START_HOUR) || 22)),
  quietEnd: Math.min(23, Math.max(0, Number(process.env.SUPPORT_REMINDER_QUIET_END_HOUR) || 7)),
  timeZone: process.env.SUPPORT_REMINDER_TIME_ZONE || "Asia/Dubai",
  categories: new Set((process.env.SUPPORT_REMINDER_HOLD_CATEGORIES || "customs,documentation,payment,address,delivery")
    .split(",").map((item) => item.trim()).filter(Boolean)),
});

const isQuietHour = (settings, date = new Date()) => {
  let hour;
  try {
    hour = Number(new Intl.DateTimeFormat("en-GB", {
      timeZone: settings.timeZone,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(date));
  } catch {
    return false;
  }
  return settings.quietStart > settings.quietEnd
    ? hour >= settings.quietStart || hour < settings.quietEnd
    : hour >= settings.quietStart && hour < settings.quietEnd;
};

const nextReminderAt = (settings) =>
  new Date(Date.now() + settings.intervalHours * 60 * 60 * 1000);

export const reminderFor = (ticket) => {
  const latest = ticket.messages?.[ticket.messages.length - 1];
  if (ticket.status === "awaiting_customer" && latest?.senderRole === "admin") {
    return {
      scenario: "awaiting_customer",
      recipient: "customer",
      subject: `RIHLA support is awaiting your reply — ${ticket.ticketNumber}`,
      text: `Hello ${ticket.contactName},\n\nRIHLA Support replied to ${ticket.ticketNumber} and is awaiting your response.\n\nOpen your RIHLA account to continue the conversation.\n\nShipment: ${ticket.shipmentReference}`,
    };
  }
  if (latest?.senderRole === "customer" && !["awaiting_customer", "resolved", "closed"].includes(ticket.status)) {
    return {
      scenario: "admin_response_due",
      recipient: "admin",
      subject: `RIHLA support response reminder — ${ticket.ticketNumber}`,
      text: `Support request ${ticket.ticketNumber} is awaiting an administrator response.\nShipment: ${ticket.shipmentReference}\nHold location: ${ticket.holdContext?.location || "Not available"}\nCustomer requirement: ${ticket.holdContext?.requiredAction || "Review the customer message."}`,
    };
  }
  if (ticket.holdContext?.responsibleParty === "customer" && ticket.holdContext?.requiredAction) {
    return {
      scenario: "customer_action_required",
      recipient: "customer",
      subject: `Action still required for shipment ${ticket.shipmentReference}`,
      text: `Hello ${ticket.contactName},\n\nYour shipment remains on hold. The recorded customer requirement is:\n\n${ticket.holdContext.requiredAction}\n\nTrack the shipment from your RIHLA account and use support request ${ticket.ticketNumber} if you need help.`,
    };
  }
  return null;
};

export async function runSupportReminders(now = new Date()) {
  const settings = config();
  if (!settings.enabled || isQuietHour(settings, now)) return { checked: 0, sent: 0, skipped: 0 };
  const due = await SupportTicket.find({
    category: "shipment_hold",
    "reminderState.enabled": true,
    "reminderState.nextAt": { $lte: now },
    "reminderState.count": { $lt: settings.maxCount },
    status: { $nin: ["resolved", "closed"] },
  }).limit(100);
  let sent = 0;
  let skipped = 0;
  for (const candidate of due) {
    const ticket = await SupportTicket.findOneAndUpdate(
      {
        _id: candidate._id,
        "reminderState.nextAt": { $lte: now },
        status: { $nin: ["resolved", "closed"] },
      },
      { $set: { "reminderState.nextAt": nextReminderAt(settings) } },
      { new: true }
    );
    if (!ticket) {
      skipped += 1;
      continue;
    }
    const shipment = await Shipment.findById(ticket.shipment).lean();
    const currentHold = shipment?.status === "on_hold" && shipment.activeHold
      && `HOLD-${new Date(shipment.activeHold.placedAt).getTime()}` === ticket.holdReference;
    if (!shipment || !currentHold) {
      ticket.reminderState.enabled = false;
      await ticket.save();
      skipped += 1;
      continue;
    }
    if (!settings.categories.has(ticket.holdContext?.category)) {
      await ticket.save();
      skipped += 1;
      continue;
    }
    const reminder = reminderFor(ticket);
    if (!reminder) {
      await ticket.save();
      skipped += 1;
      continue;
    }
    if (reminder.recipient === "customer") {
      const customer = await User.findById(ticket.customer).select("notificationPreferences").lean();
      if (customer && (customer.notificationPreferences?.email === false
        || customer.notificationPreferences?.supportMessages === false)) {
        ticket.activityHistory.push({
          type: "support_reminder",
          detail: `${reminder.scenario} reminder suppressed by customer notification preferences.`,
        });
        await ticket.save();
        skipped += 1;
        continue;
      }
    }
    const recipient = reminder.recipient === "admin"
      ? process.env.SUPPORT_NOTIFICATION_EMAIL || "rahilbusiness@rahil.com"
      : ticket.email;
    let status = "sent";
    let detail = "";
    try {
      if (
        !process.env.RESEND_API_KEY
        || !(process.env.EMAIL_SUPPORT_FROM || process.env.EMAIL_FROM || process.env.NOTIFICATION_FROM_EMAIL)
        || process.env.EMAIL_ENABLED === "false"
      ) {
        throw new Error("Email delivery is not configured.");
      }
      await sendEmail(recipient, reminder.subject, reminder.text, {
        sender: "support",
        category: "support",
        reference: ticket.ticketNumber,
      });
      sent += 1;
    } catch (error) {
      status = "failed";
      detail = error.message;
      skipped += 1;
    }
    ticket.reminderState.count += 1;
    ticket.reminderState.lastScenario = reminder.scenario;
    ticket.reminderState.attempts.push({
      scenario: reminder.scenario,
      recipient: reminder.recipient,
      status,
      detail,
      sentAt: new Date(),
    });
    ticket.reminderState.attempts = ticket.reminderState.attempts.slice(-30);
    ticket.activityHistory.push({
      type: "support_reminder",
      detail: `${reminder.scenario} reminder ${status}.`,
    });
    await ticket.save();
  }
  return { checked: due.length, sent, skipped };
}

let timer;
export function startSupportReminderSchedule() {
  const intervalMs = Math.max(60, Number(process.env.SUPPORT_REMINDER_CHECK_INTERVAL_SECONDS) || 900) * 1000;
  const run = () => runSupportReminders().catch((error) =>
    console.error("Support reminder run failed:", error.message)
  );
  run();
  timer = setInterval(run, intervalMs);
  timer.unref?.();
  return timer;
}

import crypto from "node:crypto";
import mongoose from "mongoose";
import SupportTicket, { supportStatuses } from "../models/SupportTicket.js";
import BulkQuoteRequest from "../models/BulkQuoteRequest.js";
import Shipment from "../models/Shipment.js";
import { getPlannedRoute } from "../services/plannedRoute.js";
import { getCurrentRouteStop } from "../services/routeTimelineService.js";
import CustomsRecord from "../models/CustomsRecord.js";
import User from "../models/User.js";
import { sendEmail, sendTemplateNotification, sendOperationsAlert, emailConfiguration } from "../services/notificationService.js";
import { validateBulkQuoteInput, validateSupportTicketInput } from "../services/supportValidation.js";
import { storeSupportAttachment, findSupportAttachment, openSupportAttachment } from "../services/supportAttachmentService.js";

const makeReference = (prefix) => {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `${prefix}-${date}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
};

const makeAccessToken = () => crypto.randomBytes(32).toString("hex");
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const emailReady = () => emailConfiguration().configured;
const teamEmail = () => process.env.SUPPORT_NOTIFICATION_EMAIL || "rahilbusiness@rahil.com";
const reminderConfig = () => ({
  firstDelayHours: Math.max(1, Number(process.env.SUPPORT_REMINDER_FIRST_DELAY_HOURS) || 24),
});

const trackingUrl = (ticketNumber, token) => {
  const url = new URL("/contact", process.env.CLIENT_URL || "http://localhost:5173");
  url.searchParams.set("ticket", ticketNumber);
  url.hash = token;
  return url.toString();
};

const sendTicketEmails = async (ticket, trackingLink, detailText) => {
  if (!emailReady()) {
    ticket.emailDeliveryStatus = "not_configured";
    ticket.teamNotificationStatus = "not_configured";
    await ticket.save();
    return { emailSent: false, teamNotified: false };
  }

  const customerInstructions = trackingLink
    ? `Use this secure link to check its latest status. It expires in 30 days:\n${trackingLink}`
    : `Open the conversation in your RIHLA account:\n${process.env.CLIENT_URL || "http://localhost:5173"}/account/support?ticket=${encodeURIComponent(ticket.ticketNumber)}${ticket.shipmentReference ? `\n\nView shipment tracking:\n${process.env.CLIENT_URL || "http://localhost:5173"}/account/shipments/${encodeURIComponent(ticket.shipmentReference)}` : ""}`;
  const messages = await Promise.allSettled([
    sendTemplateNotification({
      eventKey: "support_request_received",
      eventId: `support-created:${ticket._id}`,
      recipient: ticket.email,
      recipientUser: ticket.customer || null,
      reference: ticket.ticketNumber,
      category: "support",
      variables: { customerName: ticket.contactName, supportReference: ticket.ticketNumber, actionUrl: trackingLink || `${process.env.CLIENT_URL}/account/support?ticket=${encodeURIComponent(ticket.ticketNumber)}` },
    }),
    sendOperationsAlert({
      eventId: `support-created-ops:${ticket._id}`,
      subject: `New RIHLA support request — ${ticket.ticketNumber}`,
      message: `${ticket.category}: ${ticket.subject}\nCustomer: ${ticket.contactName} <${ticket.email}>\nShipment: ${ticket.shipmentReference || "Not linked"}\n\n${ticket.description}\n\n${detailText}`,
      reference: ticket.ticketNumber,
      actionUrl: `${process.env.CLIENT_URL}/operations`,
    }),
  ]);
  ticket.emailDeliveryStatus = messages[0].status === "fulfilled" ? "sent" : "failed";
  ticket.teamNotificationStatus = messages[1].status === "fulfilled" ? "sent" : "failed";
  await ticket.save();
  return {
    emailSent: ticket.emailDeliveryStatus === "sent",
    teamNotified: ticket.teamNotificationStatus === "sent",
  };
};

const initialMessage = (ticket) => ({
  _id: `legacy-${ticket.ticketNumber}`,
  senderRole: "customer",
  senderName: ticket.contactName,
  body: ticket.description,
  attachments: [],
  createdAt: ticket.createdAt,
});

export const getSupportConversationMessages = (ticket) =>
  (ticket.messages?.length ? ticket.messages : [initialMessage(ticket)]).map(publicMessage);

const publicMessage = (message) => ({
  id: String(message._id),
  senderRole: message.senderRole,
  senderName: message.senderName,
  body: message.body,
  attachments: (message.attachments || []).map((attachment) => ({
    id: String(attachment.fileId),
    filename: attachment.filename,
    contentType: attachment.contentType,
    size: attachment.size,
  })),
  createdAt: message.createdAt,
});

const publicTicket = (ticket, { includeMessages = false, includeInternal = false } = {}) => ({
  ticketNumber: ticket.ticketNumber,
  category: ticket.category,
  status: ticket.status,
  contactName: ticket.contactName,
  email: ticket.email,
  phone: ticket.phone,
  subject: ticket.subject,
  description: ticket.description,
  shipmentReference: ticket.shipmentReference,
  holdContext: ticket.category === "shipment_hold" ? ticket.holdContext : null,
  createdAt: ticket.createdAt,
  updatedAt: ticket.updatedAt,
  lastActivityAt: ticket.lastActivityAt || ticket.updatedAt,
  unreadByAdmin: ticket.unreadByAdmin || 0,
  unreadByCustomer: ticket.unreadByCustomer || 0,
  ...(includeMessages && {
    messages: getSupportConversationMessages(ticket),
  }),
  ...(includeInternal && {
    internalNotes: ticket.internalNotes || [],
    activityHistory: ticket.activityHistory || [],
    reminderState: ticket.reminderState || null,
  }),
  relatedBulkRequest: ticket.bulkQuoteRequest
    ? {
        requestNumber: ticket.bulkQuoteRequest.requestNumber,
        requestType: ticket.bulkQuoteRequest.requestType,
        status: ticket.bulkQuoteRequest.status,
        quoteDetails: ["quoted", "quote_accepted", "ready_to_book"].includes(ticket.bulkQuoteRequest.status)
          && ticket.bulkQuoteRequest.quoteDetails?.serviceOption
          ? {
              serviceOption: ticket.bulkQuoteRequest.quoteDetails.serviceOption,
              currency: ticket.bulkQuoteRequest.quoteDetails.currency,
              transportCharge: ticket.bulkQuoteRequest.quoteDetails.transportCharge,
              collectionCharge: ticket.bulkQuoteRequest.quoteDetails.collectionCharge,
              handlingCharge: ticket.bulkQuoteRequest.quoteDetails.handlingCharge,
              dutiesTaxesEstimate: ticket.bulkQuoteRequest.quoteDetails.dutiesTaxesEstimate,
              estimatedTimeframe: ticket.bulkQuoteRequest.quoteDetails.estimatedTimeframe,
              specialConditions: ticket.bulkQuoteRequest.quoteDetails.specialConditions,
              validUntil: ticket.bulkQuoteRequest.quoteDetails.validUntil,
            }
          : null,
      }
    : null,
});

export const holdReferenceFor = (hold) => hold?.placedAt
  ? `HOLD-${new Date(hold.placedAt).getTime()}`
  : "";

const holdContextFor = async (shipment) => {
  if (!shipment?.activeHold || shipment.status !== "on_hold") return null;
  const route = await getPlannedRoute(shipment);
  const currentRoute = await getCurrentRouteStop(shipment);
  const current = route?.stops?.find(
    (stop) => Number(stop.sequence) === Number(currentRoute?.stop?.sequence)
  ) || null;
  const customs = current
    ? await CustomsRecord.findOne({
        routePlan: route.id,
        stopSequence: current.sequence,
      }).select("_id").lean()
    : null;
  return {
    category: shipment.activeHold.category,
    reason: shipment.activeHold.reason,
    description: shipment.activeHold.description,
    requiredAction: shipment.activeHold.requiredAction,
    responsibleParty: shipment.activeHold.responsibleParty,
    location: current?.name
      ? [current.name, current.city, current.country].filter(Boolean).join(", ")
      : [shipment.route?.destination?.city, shipment.route?.destination?.country].filter(Boolean).join(", "),
    status: shipment.status,
    placedAt: shipment.activeHold.placedAt,
    routePlan: route?.id || null,
    routeStopSequence: current?.sequence || null,
    customsRecord: customs?._id || null,
    reference: holdReferenceFor(shipment.activeHold),
  };
};

const activeHoldTicket = async (customerId, shipment, holdReference) => SupportTicket.findOne({
  customer: customerId,
  shipment: shipment._id,
  category: "shipment_hold",
  holdReference,
  status: { $nin: ["resolved", "closed"] },
}).sort({ createdAt: -1 });

export const getHoldSupportDraft = async (req, res, next) => {
  try {
    const trackingNumber = String(req.params.trackingNumber || "").trim().toUpperCase();
    const shipment = await Shipment.findOne({ trackingNumber, customer: req.user.id });
    if (!shipment) return res.status(404).json({ success: false, message: "Shipment not found." });
    const context = await holdContextFor(shipment);
    if (!context) return res.status(409).json({ success: false, message: "This shipment does not have an active hold." });
    const existing = await activeHoldTicket(req.user.id, shipment, context.reference);
    const requiredAction = context.requiredAction
      ? `The recorded requirement is: ${context.requiredAction}.`
      : "Please clarify what is required from me.";
    return res.json({
      success: true,
      context,
      ticket: existing ? publicTicket(existing, { includeMessages: true }) : null,
      draft: [
        "Hello RIHLA Support,",
        "",
        `I'm contacting you regarding a hold currently affecting my shipment, tracking reference ${shipment.trackingNumber}.`,
        "",
        `My shipment is on hold${context.location ? ` at ${context.location}` : ""}. ${requiredAction}`,
        "",
        "I would appreciate assistance understanding the reason for the hold and the steps I need to take so my shipment can continue its journey.",
        "",
        "Please assist me with this shipment.",
        "",
        "Thank you.",
      ].join("\n"),
    });
  } catch (error) {
    next(error);
  }
};

export const createHoldSupportTicket = async (req, res, next) => {
  try {
    const trackingNumber = String(req.params.trackingNumber || "").trim().toUpperCase();
    const body = typeof req.body.body === "string" ? req.body.body.trim() : "";
    if (!body || body.length > 5000) {
      return res.status(400).json({ success: false, message: "Enter a support message up to 5000 characters." });
    }
    const shipment = await Shipment.findOne({ trackingNumber, customer: req.user.id }).populate("customer", "fullName email phone");
    if (!shipment) return res.status(404).json({ success: false, message: "Shipment not found." });
    const context = await holdContextFor(shipment);
    if (!context) return res.status(409).json({ success: false, message: "This hold is no longer active. Refresh the shipment before contacting support." });
    const existing = await activeHoldTicket(req.user.id, shipment, context.reference);
    if (existing) {
      return res.status(200).json({ success: true, reused: true, ticket: publicTicket(existing, { includeMessages: true }) });
    }
    const customer = shipment.customer;
    let ticket;
    try {
      ticket = await SupportTicket.create({
      ticketNumber: makeReference("SUP"),
      customer: req.user.id,
      category: "shipment_hold",
      status: "new",
      contactName: customer.fullName,
      email: customer.email,
      phone: customer.phone || "",
      subject: `Shipment hold assistance — ${shipment.trackingNumber}`,
      description: body,
      shipmentReference: shipment.trackingNumber,
      shipment: shipment._id,
      holdReference: context.reference,
      holdContext: context,
      reminderState: {
        enabled: true,
        count: 0,
        nextAt: new Date(Date.now() + reminderConfig().firstDelayHours * 60 * 60 * 1000),
      },
      messages: [{
        senderRole: "customer",
        senderId: req.user.id,
        senderName: customer.fullName,
        body,
        readByCustomer: true,
        readByAdmin: false,
        createdAt: new Date(),
      }],
      activityHistory: [{
        type: "hold_support_created",
        detail: `Shipment hold support opened for ${shipment.trackingNumber}.`,
        actorId: req.user.id,
        actorName: customer.fullName,
      }],
      unreadByAdmin: 1,
      lastActivityAt: new Date(),
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      const duplicate = await activeHoldTicket(req.user.id, shipment, context.reference);
      if (!duplicate) throw error;
      return res.status(200).json({
        success: true,
        reused: true,
        ticket: publicTicket(duplicate, { includeMessages: true }),
      });
    }
    const delivery = await sendTicketEmails(
      ticket,
      "",
      `Shipment: ${shipment.trackingNumber}\nCurrent hold location: ${context.location || "Not available"}\nCustomer-visible requirement: ${context.requiredAction || context.description || "No specific requirement recorded."}`
    );
    return res.status(201).json({
      success: true,
      reused: false,
      message: "Your shipment-hold support conversation is open.",
      ticket: publicTicket(ticket, { includeMessages: true }),
      notifications: delivery,
    });
  } catch (error) {
    next(error);
  }
};

export const createSupportTicket = async (req, res, next) => {
  try {
    const result = validateSupportTicketInput(req.body);
    if (result.error) return res.status(400).json({ success: false, message: result.error });

    const accessToken = req.user?.role === "customer" ? "" : makeAccessToken();
    const initialAttachment = req.file
      ? await storeSupportAttachment(req.file, { ticketNumber: "pending", ownerType: req.user?.role === "customer" ? "customer" : "guest" })
      : null;
    const ticket = await SupportTicket.create({
      ...result.value,
      ticketNumber: makeReference("SUP"),
      customer: req.user?.role === "customer" ? req.user.id : null,
      messages: [{
        senderRole: "customer",
        senderId: req.user?.role === "customer" ? req.user.id : null,
        senderName: result.value.contactName,
        body: result.value.description,
        attachments: initialAttachment ? [initialAttachment] : [],
        readByCustomer: true,
        readByAdmin: false,
        createdAt: new Date(),
      }],
      activityHistory: [{
        type: "ticket_created",
        detail: "Customer submitted the original support request.",
        actorId: req.user?.role === "customer" ? req.user.id : null,
        actorName: result.value.contactName,
      }],
      unreadByAdmin: 1,
      lastActivityAt: new Date(),
      ...(accessToken && {
        accessTokenHash: hashToken(accessToken),
        accessTokenExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      }),
    });

    const trackingLink = accessToken ? trackingUrl(ticket.ticketNumber, accessToken) : "";
    const delivery = await sendTicketEmails(
      ticket,
      trackingLink,
      accessToken
        ? "This link verifies access to the request using the email address you provided. Do not share it."
        : "You can review this request in the Support requests section of your RIHLA account."
    );

    const message = delivery.emailSent
      ? "Your request is saved. Check your email for its secure tracking link."
      : req.user?.role === "customer"
        ? "Your request is saved. You can follow its status in your RIHLA customer account."
        : "Your request is saved, but we could not send a tracking email. Keep this reference and contact support if you need an update.";
    return res.status(201).json({
      success: true,
      message,
      ticket: publicTicket(ticket, { includeMessages: true }),
      notifications: delivery,
    });
  } catch (error) {
    next(error);
  }
};

export const lookupSupportTicket = async (req, res, next) => {
  try {
    const ticketNumber = typeof req.body.ticketNumber === "string" ? req.body.ticketNumber.trim().toUpperCase() : "";
    const accessToken = typeof req.body.accessToken === "string" ? req.body.accessToken.trim() : "";
    if (!/^SUP-\d{8}-[A-F0-9]{8}$/.test(ticketNumber) || !/^[a-f0-9]{64}$/.test(accessToken)) {
      return res.status(404).json({ success: false, message: "Ticket reference or verification link is invalid or expired." });
    }

    const ticket = await SupportTicket.findOne({
      ticketNumber,
      accessTokenHash: hashToken(accessToken),
      accessTokenExpiresAt: { $gt: new Date() },
    }).populate("bulkQuoteRequest", "requestNumber requestType status quoteDetails");

    if (!ticket) {
      return res.status(404).json({ success: false, message: "Ticket reference or verification link is invalid or expired." });
    }
    return res.json({ success: true, ticket: publicTicket(ticket, { includeMessages: true }) });
  } catch (error) {
    next(error);
  }
};

export const getMySupportTickets = async (req, res, next) => {
  try {
    const tickets = await SupportTicket.find({ customer: req.user.id })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate("bulkQuoteRequest", "requestNumber requestType status quoteDetails");
    return res.json({ success: true, tickets: tickets.map((ticket) => publicTicket(ticket, { includeMessages: true })) });
  } catch (error) {
    next(error);
  }
};

export const listSupportTickets = async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const query = {};
    if (req.query.status && req.query.status !== "all") query.status = req.query.status;
    if (req.query.category && req.query.category !== "all") query.category = req.query.category;
    if (req.query.search?.trim()) {
      const search = req.query.search.trim().slice(0, 100);
      query.$or = ["ticketNumber", "contactName", "email", "subject", "shipmentReference"]
        .map((field) => ({ [field]: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } }));
    }
    const [tickets, total] = await Promise.all([
      SupportTicket.find(query).sort({ lastActivityAt: -1, updatedAt: -1 }).skip((page - 1) * limit).limit(limit),
      SupportTicket.countDocuments(query),
    ]);
    return res.json({
      success: true,
      tickets: tickets.map((ticket) => publicTicket(ticket, { includeMessages: true, includeInternal: true })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const updateSupportTicketStatus = async (req, res, next) => {
  try {
    const status = req.body.status;
    if (!supportStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: "Select a valid support-ticket status." });
    }
    const ticket = await SupportTicket.findOneAndUpdate(
      { ticketNumber: String(req.params.ticketNumber || "").toUpperCase() },
      { $set: { status } },
      { new: true, runValidators: true }
    );
    if (!ticket) return res.status(404).json({ success: false, message: "Support ticket not found." });
    ticket.activityHistory.push({
      type: "status_changed",
      detail: `Status changed to ${status}.`,
      actorId: req.user.id,
      actorName: req.user.fullName || "RIHLA Admin",
    });
    ticket.lastActivityAt = new Date();
    await ticket.save();

    let emailSent = false;
    if (emailReady()) {
      try {
        await sendEmail(
          ticket.email,
          `RIHLA support request update — ${ticket.ticketNumber}`,
          `Hello ${ticket.contactName},\n\nThe status of support request ${ticket.ticketNumber} is now ${status.replaceAll("_", " ")}.\n\nIf you need to reply, contact RIHLA Global Support and include your reference.`,
          { sender: "support", category: "support", reference: ticket.ticketNumber }
        );
        emailSent = true;
      } catch {
        emailSent = false;
      }
    }
    return res.json({
      success: true,
      ticket: { ticketNumber: ticket.ticketNumber, status: ticket.status },
      emailSent,
    });
  } catch (error) {
    next(error);
  }
};

const guestToken = (req) =>
  req.body?.accessToken || req.query?.accessToken || req.headers["x-support-token"] || "";

const authorizedTicketQuery = (req, ticketNumber) => {
  const normalized = String(ticketNumber || "").trim().toUpperCase();
  if (!normalized) return null;
  if (["staff", "admin"].includes(req.user?.role)) return { ticketNumber: normalized };
  if (req.user?.role === "customer") return { ticketNumber: normalized, customer: req.user.id };
  const token = guestToken(req);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return {
    ticketNumber: normalized,
    accessTokenHash: hashToken(token),
    accessTokenExpiresAt: { $gt: new Date() },
  };
};

const getAuthorizedTicket = async (req) => {
  const query = authorizedTicketQuery(req, req.params.ticketNumber);
  if (!query) return null;
  return SupportTicket.findOne(query).populate("bulkQuoteRequest", "requestNumber requestType status quoteDetails");
};

const ensureInitialMessage = (ticket) => {
  if (ticket.messages?.length) return;
  ticket.messages.push({
    _id: new mongoose.Types.ObjectId(),
    senderRole: "customer",
    senderName: ticket.contactName,
    body: ticket.description,
    readByCustomer: true,
    readByAdmin: false,
    createdAt: ticket.createdAt,
  });
  ticket.unreadByAdmin = Math.max(ticket.unreadByAdmin || 0, 1);
};

export const getSupportConversation = async (req, res, next) => {
  try {
    const ticket = await getAuthorizedTicket(req);
    if (!ticket) return res.status(404).json({ success: false, message: "Support request not found or access expired." });
    ensureInitialMessage(ticket);
    const adminView = ["staff", "admin"].includes(req.user?.role);
    if (adminView) {
      ticket.messages.forEach((message) => { if (message.senderRole === "customer") message.readByAdmin = true; });
      ticket.unreadByAdmin = 0;
    } else {
      ticket.messages.forEach((message) => { if (message.senderRole === "admin") message.readByCustomer = true; });
      ticket.unreadByCustomer = 0;
    }
    await ticket.save();
    return res.json({
      success: true,
      ticket: publicTicket(ticket, { includeMessages: true, includeInternal: adminView }),
    });
  } catch (error) {
    next(error);
  }
};

export const sendSupportMessage = async (req, res, next) => {
  try {
    const ticket = await getAuthorizedTicket(req);
    if (!ticket) return res.status(404).json({ success: false, message: "Support request not found or access expired." });
    if (["resolved", "closed"].includes(ticket.status) && ["staff", "admin"].includes(req.user?.role) === false) {
      ticket.status = "open";
      ticket.activityHistory.push({ type: "ticket_reopened", detail: "Customer sent a new message.", actorName: ticket.contactName });
    }
    const body = typeof req.body.body === "string" ? req.body.body.trim() : "";
    if (body.length > 5000) return res.status(400).json({ success: false, message: "Message cannot exceed 5000 characters." });
    let attachment;
    if (req.file) {
      attachment = await storeSupportAttachment(req.file, {
        ticketNumber: ticket.ticketNumber,
        ownerType: ticket.customer ? "customer" : "guest",
      });
    }
    if (!body && !attachment) return res.status(400).json({ success: false, message: "Enter a message or attach a file." });

    ensureInitialMessage(ticket);
    const admin = ["staff", "admin"].includes(req.user?.role);
    const message = {
      senderRole: admin ? "admin" : "customer",
      senderId: req.user?.id || null,
      senderName: admin ? (req.user.fullName || "RIHLA Support") : ticket.contactName,
      body,
      attachments: attachment ? [attachment] : [],
      readByAdmin: admin,
      readByCustomer: !admin,
      createdAt: new Date(),
    };
    ticket.messages.push(message);
    ticket.lastActivityAt = new Date();
    ticket.status = admin ? "awaiting_customer" : "open";
    if (ticket.category === "shipment_hold" && ticket.reminderState?.enabled) {
      ticket.reminderState.nextAt = new Date(
        Date.now() + Math.max(1, Number(process.env.SUPPORT_REMINDER_INTERVAL_HOURS) || 24) * 60 * 60 * 1000
      );
    }
    if (admin) ticket.unreadByCustomer += 1;
    else ticket.unreadByAdmin += 1;
    ticket.activityHistory.push({
      type: admin ? "admin_reply" : "customer_message",
      detail: attachment ? "Message with attachment sent." : "Message sent.",
      actorId: req.user?.id || null,
      actorName: message.senderName,
    });
    await ticket.save();

    const replyRecipient = ticket.customer
      ? await User.findById(ticket.customer).select("notificationPreferences").lean()
      : null;
    const supportEmailEnabled = !replyRecipient
      || (replyRecipient.notificationPreferences?.email !== false
        && replyRecipient.notificationPreferences?.supportMessages !== false);
    if (admin && emailReady() && supportEmailEnabled) {
      try {
        await sendTemplateNotification({
          eventKey: "support_reply",
          eventId: `support-reply:${message._id || ticket.messages.length}:${ticket._id}`,
          recipient: ticket.email,
          recipientUser: ticket.customer || null,
          reference: ticket.ticketNumber,
          category: "support",
          variables: { customerName: ticket.contactName, supportReference: ticket.ticketNumber, actionUrl: `${process.env.CLIENT_URL}/account/support?ticket=${encodeURIComponent(ticket.ticketNumber)}` },
        });
      } catch {
        // The persisted reply remains available if notification delivery fails.
      }
    }
    if (!admin && emailReady()) {
      try {
        await sendOperationsAlert({
          eventId: `support-customer-reply:${message._id || ticket.messages.length}:${ticket._id}`,
          reference: ticket.ticketNumber,
          subject: `Customer reply — ${ticket.ticketNumber}`,
          message: `${ticket.contactName} replied to support request ${ticket.ticketNumber}.\n\n${body.trim()}`,
          actionUrl: `${process.env.CLIENT_URL}/operations`,
        });
      } catch {
        // The customer message remains persisted when notification delivery fails.
      }
    }
    return res.status(201).json({
      success: true,
      ticket: publicTicket(ticket, { includeMessages: true, includeInternal: admin }),
      message: publicMessage(ticket.messages[ticket.messages.length - 1]),
    });
  } catch (error) {
    next(error);
  }
};

export const addSupportInternalNote = async (req, res, next) => {
  try {
    const body = typeof req.body.body === "string" ? req.body.body.trim() : "";
    if (!body || body.length > 3000) return res.status(400).json({ success: false, message: "Enter an internal note up to 3000 characters." });
    const ticket = await SupportTicket.findOne({ ticketNumber: String(req.params.ticketNumber || "").toUpperCase() });
    if (!ticket) return res.status(404).json({ success: false, message: "Support request not found." });
    ticket.internalNotes.push({
      body,
      createdBy: req.user.id,
      createdAt: new Date(),
    });
    ticket.activityHistory.push({
      type: "internal_note",
      detail: "Private internal note added.",
      actorId: req.user.id,
      actorName: req.user.fullName || "RIHLA Admin",
    });
    ticket.lastActivityAt = new Date();
    await ticket.save();
    res.status(201).json({ success: true, internalNotes: ticket.internalNotes });
  } catch (error) {
    next(error);
  }
};

export const getSupportOverview = async (req, res, next) => {
  try {
    const [counts, unread] = await Promise.all([
      SupportTicket.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      SupportTicket.aggregate([{ $group: { _id: null, count: { $sum: "$unreadByAdmin" } } }]),
    ]);
    const byStatus = Object.fromEntries(counts.map((item) => [item._id, item.count]));
    res.json({
      success: true,
      total: counts.reduce((sum, item) => sum + item.count, 0),
      unreadCustomerMessages: unread[0]?.count || 0,
      byStatus,
    });
  } catch (error) {
    next(error);
  }
};

export const downloadSupportAttachment = async (req, res, next) => {
  try {
    const ticket = await getAuthorizedTicket(req);
    if (!ticket) return res.status(404).json({ success: false, message: "Support request not found or access expired." });
    const attachment = ticket.messages
      .flatMap((message) => message.attachments || [])
      .find((item) => String(item.fileId) === String(req.params.fileId));
    if (!attachment) return res.status(404).json({ success: false, message: "Attachment not found." });
    const metadata = await findSupportAttachment(req.params.fileId);
    if (!metadata) return res.status(404).json({ success: false, message: "Attachment file is unavailable." });
    res.set({
      "Content-Type": attachment.contentType,
      "Content-Disposition": `${attachment.contentType.startsWith("image/") || attachment.contentType === "application/pdf" ? "inline" : "attachment"}; filename="${attachment.filename.replaceAll("\"", "")}"`,
      "Content-Length": metadata.length,
    });
    openSupportAttachment(req.params.fileId)
      .on("error", next)
      .pipe(res);
  } catch (error) {
    next(error);
  }
};

const quoteStatuses = ["received", "in_review", "quoted", "quote_accepted", "ready_to_book", "not_available", "closed"];
const quoteCurrencies = ["AED", "USD", "EUR", "GBP", "SAR", "QAR", "KWD"];

export const createBulkQuoteRequest = async (req, res, next) => {
  try {
    const result = validateBulkQuoteInput(req.body);
    if (result.error) return res.status(400).json({ success: false, message: result.error });

    const ticketNumber = makeReference("SUP");
    const requestNumber = makeReference("BULK");
    const request = await BulkQuoteRequest.create({
      ...result.value,
      requestNumber,
      supportTicketNumber: ticketNumber,
      customer: req.user?.role === "customer" ? req.user.id : null,
      supportTicket: null,
    });
    const accessToken = req.user?.role === "customer" ? "" : makeAccessToken();
    const ticket = await SupportTicket.create({
      ticketNumber,
      customer: req.user?.role === "customer" ? req.user.id : null,
      category: "business_bulk",
      status: "new",
      contactName: result.value.contactName,
      email: result.value.email,
      phone: result.value.phone,
      subject: result.value.requestType === "quote" ? "Bulk Goods quote request" : "Bulk Goods booking assessment",
      description: `${result.value.cargoDescription}\n\nBulk request reference: ${requestNumber}`,
      messages: [{
        senderRole: "customer",
        senderId: req.user?.role === "customer" ? req.user.id : null,
        senderName: result.value.contactName,
        body: `${result.value.cargoDescription}\n\nBulk request reference: ${requestNumber}`,
        readByCustomer: true,
        readByAdmin: false,
        createdAt: new Date(),
      }],
      activityHistory: [{
        type: "ticket_created",
        detail: `Bulk Goods request ${requestNumber} created.`,
        actorId: req.user?.role === "customer" ? req.user.id : null,
        actorName: result.value.contactName,
      }],
      unreadByAdmin: 1,
      lastActivityAt: new Date(),
      bulkQuoteRequest: request._id,
      ...(accessToken && {
        accessTokenHash: hashToken(accessToken),
        accessTokenExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      }),
    });
    request.supportTicket = ticket._id;
    await request.save();

    const trackingLink = accessToken ? trackingUrl(ticket.ticketNumber, accessToken) : "";
    const delivery = await sendTicketEmails(
      ticket,
      trackingLink,
      accessToken
        ? `Your separate Bulk Goods request reference is ${requestNumber}. Its assessment status is tracked separately from the support-ticket status.`
        : `Your Bulk Goods request reference is ${requestNumber}. Its assessment status is tracked separately from the support-ticket status.`
    );
    request.emailDeliveryStatus = delivery.emailSent ? "sent" : emailReady() ? "failed" : "not_configured";
    await request.save();

    return res.status(201).json({
      success: true,
      message: delivery.emailSent
        ? "Your Bulk Goods request is saved. Check your email for a secure support-ticket tracking link."
        : req.user?.role === "customer"
          ? "Your Bulk Goods request is saved. You can follow its support and assessment statuses in your RIHLA customer account."
          : "Your Bulk Goods request is saved, but we could not send a tracking email. Keep both references and contact support for an update.",
      request: {
        requestNumber: request.requestNumber,
        requestType: request.requestType,
        status: request.status,
        totalWeightKg: request.totalWeightKg,
        supportTicketNumber: ticket.ticketNumber,
      },
      notifications: delivery,
    });
  } catch (error) {
    next(error);
  }
};

export const listBulkQuoteRequests = async (req, res, next) => {
  try {
    const requests = await BulkQuoteRequest.find().sort({ createdAt: -1 }).limit(200);
    return res.json({ success: true, requests });
  } catch (error) {
    next(error);
  }
};

export const updateBulkQuoteRequest = async (req, res, next) => {
  try {
    const status = req.body.status;
    if (!quoteStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: "Select a valid Bulk Goods request status." });
    }
    const request = await BulkQuoteRequest.findOne({ requestNumber: String(req.params.requestNumber || "").toUpperCase() });
    if (!request) return res.status(404).json({ success: false, message: "Bulk Goods request not found." });
    if ((status === "quote_accepted" && (request.requestType !== "quote" || request.status !== "quoted"))
      || (status === "ready_to_book" && request.requestType !== "booking_assessment")) {
      return res.status(400).json({ success: false, message: "The selected status does not match this request type." });
    }

    if (req.body.quoteDetails !== undefined) {
      const details = req.body.quoteDetails;
      if (!details || typeof details !== "object" || Array.isArray(details)) {
        return res.status(400).json({ success: false, message: "Enter valid quote details." });
      }
      if (details.currency !== undefined && !quoteCurrencies.includes(String(details.currency).toUpperCase())) {
        return res.status(400).json({ success: false, message: "Select a supported quote currency." });
      }
      for (const field of ["transportCharge", "collectionCharge", "handlingCharge", "dutiesTaxesEstimate"]) {
        if (details[field] !== undefined && details[field] !== null
          && (!Number.isFinite(Number(details[field])) || Number(details[field]) < 0)) {
          return res.status(400).json({ success: false, message: `${field} must be a non-negative amount.` });
        }
      }
      const currentDetails = request.quoteDetails?.toObject
        ? request.quoteDetails.toObject()
        : request.quoteDetails || {};
      request.quoteDetails = {
        ...currentDetails,
        ...details,
        ...(details.currency !== undefined && { currency: String(details.currency).toUpperCase() }),
      };
    }
    if (status === "quoted") {
      const details = request.quoteDetails;
      if (!details.serviceOption || !details.estimatedTimeframe || !details.specialConditions
        || !details.validUntil || new Date(details.validUntil) <= new Date()
        || !quoteCurrencies.includes(details.currency)
        || ["transportCharge", "collectionCharge", "handlingCharge", "dutiesTaxesEstimate"]
          .some((field) => details[field] === null || details[field] === undefined)) {
        return res.status(400).json({ success: false, message: "A quote must include service, each available charge, estimated timeframe, conditions and a future validity date." });
      }
    }
    request.status = status;
    await request.save();

    const notificationsConfigured = emailReady();
    let emailSent = false;
    if (notificationsConfigured) {
      try {
        const ticket = await SupportTicket.findById(request.supportTicket);
        if (ticket) {
          const details = request.quoteDetails;
          const quoteText = status === "quoted"
            ? `\n\nService: ${details.serviceOption}\nTransport charge: ${details.currency} ${details.transportCharge}\nCollection charge: ${details.currency} ${details.collectionCharge}\nHandling charge: ${details.currency} ${details.handlingCharge}\nAssessable duties/taxes estimate: ${details.currency} ${details.dutiesTaxesEstimate}\nEstimated timeframe: ${details.estimatedTimeframe}\nSpecial conditions: ${details.specialConditions}\nValid until: ${new Date(details.validUntil).toISOString()}`
            : "";
          await sendEmail(
            request.email,
            `RIHLA Bulk Goods request update — ${request.requestNumber}`,
            `Your Bulk Goods request ${request.requestNumber} status is now ${status.replaceAll("_", " ")}. Support reference: ${ticket.ticketNumber}.${quoteText}\n\nA booking or collection is not confirmed unless RIHLA confirms it separately.`,
            { sender: "support", category: "support", reference: request.requestNumber }
          );
          emailSent = true;
        }
      } catch {
        emailSent = false;
      }
    }
    request.emailDeliveryStatus = !notificationsConfigured
      ? "not_configured"
      : emailSent
        ? "sent"
        : "failed";
    await request.save();

    return res.json({
      success: true,
      request: { requestNumber: request.requestNumber, requestType: request.requestType, status: request.status },
      emailSent,
    });
  } catch (error) {
    next(error);
  }
};

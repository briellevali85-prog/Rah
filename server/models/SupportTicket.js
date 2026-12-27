import mongoose from "mongoose";

export const supportCategories = [
  "shipment_tracking_delivery",
  "damage_loss_claim",
  "booking_quote",
  "collection",
  "billing_refund",
  "complaint",
  "business_bulk",
  "shipment_hold",
  "other",
];

export const supportStatuses = [
  "new",
  "open",
  "awaiting_customer",
  "in_progress",
  "resolved",
  "closed",
];

const supportTicketSchema = new mongoose.Schema(
  {
    ticketNumber: { type: String, required: true, unique: true, index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    category: { type: String, enum: supportCategories, required: true },
    status: { type: String, enum: supportStatuses, default: "new", index: true },
    contactName: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 30, default: "" },
    subject: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    shipmentReference: { type: String, trim: true, maxlength: 100, default: "" },
    shipment: { type: mongoose.Schema.Types.ObjectId, ref: "Shipment", default: null, index: true },
    holdReference: { type: String, trim: true, maxlength: 100, default: "" },
    holdContext: {
      category: { type: String, trim: true, maxlength: 80, default: "" },
      reason: { type: String, trim: true, maxlength: 120, default: "" },
      description: { type: String, trim: true, maxlength: 2000, default: "" },
      requiredAction: { type: String, trim: true, maxlength: 1000, default: "" },
      responsibleParty: { type: String, trim: true, maxlength: 80, default: "" },
      location: { type: String, trim: true, maxlength: 250, default: "" },
      status: { type: String, trim: true, maxlength: 80, default: "" },
      placedAt: { type: Date, default: null },
      routePlan: { type: mongoose.Schema.Types.ObjectId, ref: "RoutePlan", default: null },
      routeStopSequence: { type: Number, min: 1, default: null },
      customsRecord: { type: mongoose.Schema.Types.ObjectId, ref: "CustomsRecord", default: null },
    },
    reminderState: {
      enabled: { type: Boolean, default: true },
      count: { type: Number, min: 0, default: 0 },
      nextAt: { type: Date, default: null },
      lastScenario: { type: String, trim: true, maxlength: 80, default: "" },
      attempts: {
        type: [{
          scenario: { type: String, maxlength: 80, required: true },
          recipient: { type: String, enum: ["customer", "admin"], required: true },
          status: { type: String, enum: ["sent", "failed"], required: true },
          detail: { type: String, maxlength: 1000, default: "" },
          sentAt: { type: Date, default: Date.now },
        }],
        default: [],
      },
    },
    bulkQuoteRequest: { type: mongoose.Schema.Types.ObjectId, ref: "BulkQuoteRequest", default: null },
    accessTokenHash: { type: String, select: false, default: null },
    accessTokenExpiresAt: { type: Date, select: false, default: null },
    emailDeliveryStatus: {
      type: String,
      enum: ["not_configured", "sent", "failed"],
      default: "not_configured",
    },
    teamNotificationStatus: {
      type: String,
      enum: ["not_configured", "sent", "failed"],
      default: "not_configured",
    },
    messages: {
      type: [{
        senderRole: { type: String, enum: ["customer", "admin"], required: true },
        senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        senderName: { type: String, trim: true, maxlength: 100, required: true },
        body: { type: String, trim: true, maxlength: 5000, default: "" },
        attachments: [{
          fileId: { type: mongoose.Schema.Types.ObjectId, required: true },
          filename: { type: String, required: true, maxlength: 255 },
          contentType: { type: String, required: true, maxlength: 120 },
          size: { type: Number, required: true, min: 1 },
        }],
        readByCustomer: { type: Boolean, default: false },
        readByAdmin: { type: Boolean, default: false },
        createdAt: { type: Date, default: Date.now },
      }],
      default: [],
    },
    internalNotes: {
      type: [{
        body: { type: String, required: true, maxlength: 3000 },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        createdAt: { type: Date, default: Date.now },
      }],
      default: [],
    },
    activityHistory: {
      type: [{
        type: { type: String, required: true, maxlength: 80 },
        detail: { type: String, maxlength: 500, default: "" },
        actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        actorName: { type: String, maxlength: 100, default: "" },
        createdAt: { type: Date, default: Date.now },
      }],
      default: [],
    },
    unreadByAdmin: { type: Number, min: 0, default: 0 },
    unreadByCustomer: { type: Number, min: 0, default: 0 },
    lastActivityAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

supportTicketSchema.index(
  { customer: 1, shipment: 1, holdReference: 1 },
  {
    unique: true,
    partialFilterExpression: { category: "shipment_hold" },
  }
);

export default mongoose.model("SupportTicket", supportTicketSchema);

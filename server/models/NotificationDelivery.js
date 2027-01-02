import mongoose from "mongoose";

const attemptSchema = new mongoose.Schema({
  attemptedAt: { type: Date, default: Date.now },
  status: { type: String, required: true },
  detail: { type: String, default: "" },
}, { _id: false });

const notificationDeliverySchema = new mongoose.Schema({
  eventKey: { type: String, required: true, trim: true, index: true },
  eventId: { type: String, required: true, trim: true, unique: true, index: true },
  templateKey: { type: String, required: true, trim: true, index: true },
  recipient: { type: String, required: true, trim: true, lowercase: true },
  recipientUser: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
  shipment: { type: mongoose.Schema.Types.ObjectId, ref: "Shipment", default: null, index: true },
  payment: { type: mongoose.Schema.Types.ObjectId, ref: "Payment", default: null, index: true },
  reference: { type: String, trim: true, default: "", index: true },
  category: { type: String, required: true, trim: true, index: true },
  subject: { type: String, required: true, trim: true, maxlength: 200 },
  text: { type: String, required: true, maxlength: 20000 },
  variables: { type: mongoose.Schema.Types.Mixed, default: {} },
  status: {
    type: String,
    enum: ["queued", "processing", "accepted", "delivered", "retry", "failed", "bounced", "complained", "disabled"],
    default: "queued",
    index: true,
  },
  attempts: { type: [attemptSchema], default: [] },
  attemptCount: { type: Number, default: 0 },
  maxAttempts: { type: Number, default: 4 },
  nextAttemptAt: { type: Date, default: Date.now, index: true },
  providerId: { type: String, trim: true, default: "", index: true },
  providerStatus: { type: String, trim: true, default: "" },
  failureReason: { type: String, trim: true, default: "" },
  sentAt: { type: Date, default: null },
  deliveredAt: { type: Date, default: null },
  lockedAt: { type: Date, default: null },
}, { timestamps: true });

notificationDeliverySchema.index({ status: 1, nextAttemptAt: 1 });
notificationDeliverySchema.index({ createdAt: -1 });

export default mongoose.model("NotificationDelivery", notificationDeliverySchema);

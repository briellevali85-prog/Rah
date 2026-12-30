import mongoose from "mongoose";

const paymentAuditLogSchema = new mongoose.Schema(
  {
    payment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      required: true,
      index: true,
    },

    action: {
      type: String,
      required: true,
      enum: [
        "created",
        "status_changed",
        "evidence_uploaded",
        "evidence_removed",
        "transaction_reference_added",
        "verified",
        "rejected",
        "refunded",
        "expired",
        "cancelled",
        "receipt_generated",
        "config_changed",
      ],
    },

    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    performedByRole: {
      type: String,
      enum: ["customer", "staff", "admin", "system"],
      default: "system",
    },

    previousStatus: {
      type: String,
      trim: true,
      default: "",
    },

    newStatus: {
      type: String,
      trim: true,
      default: "",
    },

    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    ipAddress: {
      type: String,
      trim: true,
      default: "",
    },

    userAgent: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true }
);

paymentAuditLogSchema.index({ payment: 1, createdAt: -1 });
paymentAuditLogSchema.index({ performedBy: 1, createdAt: -1 });
paymentAuditLogSchema.index({ action: 1, createdAt: -1 });

const PaymentAuditLog = mongoose.model("PaymentAuditLog", paymentAuditLogSchema);

export default PaymentAuditLog;
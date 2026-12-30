import mongoose from "mongoose";

const paymentEvidenceSchema = new mongoose.Schema(
  {
    fileName: { type: String, required: true, trim: true },
    fileSize: { type: Number, required: true },
    mimeType: { type: String, required: true, trim: true },
    gridFsId: { type: mongoose.Schema.Types.ObjectId, required: true },
    uploadedAt: { type: Date, default: Date.now },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { _id: false }
);

const paymentStatusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      required: true,
      enum: [
        "initiated",
        "awaiting_payment",
        "submitted",
        "under_verification",
        "confirmed",
        "rejected",
        "partially_paid",
        "expired",
        "cancelled",
        "refunded",
      ],
    },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    changedAt: { type: Date, default: Date.now },
    reason: { type: String, trim: true, maxlength: 1000, default: "" },
    notes: { type: String, trim: true, maxlength: 2000, default: "" },
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    paymentReference: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
      uppercase: true,
    },

    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    shipment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shipment",
      default: null,
      index: true,
    },

    invoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Invoice",
      default: null,
      index: true,
    },

    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      default: null,
      index: true,
    },

    purpose: {
      type: String,
      required: true,
      enum: [
        "shipment_booking",
        "shipment_quote",
        "shipment_balance",
        "invoice",
        "customs_charge",
        "additional_charge",
        "other",
      ],
      default: "shipment_booking",
    },

    method: {
      type: String,
      required: true,
      enum: [
        "bank_transfer",
        "crypto",
        "quick_banking",
        "atm_deposit",
        "stripe",
        "manual",
      ],
    },

    methodConfig: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      default: "AED",
    },

    exchangeRate: {
      type: Number,
      default: null,
      min: 0,
    },

    exchangeRateUpdatedAt: {
      type: String,
      trim: true,
      default: "",
    },

    baseCurrencyAmount: {
      type: Number,
      default: null,
      min: 0,
    },

    baseCurrency: {
      type: String,
      trim: true,
      uppercase: true,
      default: "AED",
    },

    transactionReference: {
      type: String,
      trim: true,
      default: "",
    },

    submittedAmount: {
      type: Number,
      default: null,
      min: 0,
    },

    submittedCurrency: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },

    evidence: {
      type: [paymentEvidenceSchema],
      default: [],
    },

    cryptoAsset: {
      type: String,
      enum: ["", "BTC", "ETH", "USDC", "USDT"],
      default: "",
    },

    cryptoNetwork: {
      type: String,
      trim: true,
      default: "",
    },

    cryptoAddress: {
      type: String,
      trim: true,
      default: "",
    },

    cryptoAmount: {
      type: String,
      trim: true,
      default: "",
    },

    cryptoRateUpdatedAt: {
      type: String,
      trim: true,
      default: "",
    },

    cryptoTransactionHash: {
      type: String,
      trim: true,
      default: "",
    },

    cryptoSubmittedAt: {
      type: Date,
      default: null,
    },

    cryptoConfirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    cryptoConfirmedAt: {
      type: Date,
      default: null,
    },

    cryptoConfirmationNotes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    stripeSessionId: {
      type: String,
      trim: true,
      default: "",
    },

    stripePaymentIntentId: {
      type: String,
      trim: true,
      default: "",
    },

    stripeConfirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    stripeConfirmedAt: {
      type: Date,
      default: null,
    },

    stripeConfirmationNotes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    manualConfirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    manualConfirmedAt: {
      type: Date,
      default: null,
    },

    manualConfirmationNotes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    status: {
      type: String,
      required: true,
      enum: [
        "initiated",
        "awaiting_payment",
        "submitted",
        "under_verification",
        "confirmed",
        "rejected",
        "partially_paid",
        "expired",
        "cancelled",
        "refunded",
      ],
      default: "initiated",
      index: true,
    },

    statusHistory: {
      type: [paymentStatusHistorySchema],
      default: [],
    },

    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    verifiedAt: {
      type: Date,
      default: null,
    },

    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    initiatedAt: {
      type: Date,
      default: Date.now,
    },

    submittedAt: {
      type: Date,
      default: null,
    },

    confirmedAt: {
      type: Date,
      default: null,
    },

    expiresAt: {
      type: Date,
      default: null,
    },

    receiptNumber: {
      type: String,
      trim: true,
      default: "",
    },

    receiptGeneratedAt: {
      type: Date,
      default: null,
    },

    refundedAt: {
      type: Date,
      default: null,
    },

    refundAmount: {
      type: Number,
      default: null,
      min: 0,
    },

    refundMethod: {
      type: String,
      trim: true,
      default: "",
    },

    refundReference: {
      type: String,
      trim: true,
      default: "",
    },

    refundNotes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    webhookEvents: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

paymentSchema.index({ customer: 1, status: 1 });
paymentSchema.index({ shipment: 1 });
paymentSchema.index({ invoice: 1 });
paymentSchema.index({ method: 1, status: 1 });
paymentSchema.index({ createdAt: -1 });
paymentSchema.index({ "cryptoTransactionHash": 1 }, { unique: true, sparse: true });

const Payment = mongoose.model("Payment", paymentSchema);

export default Payment;
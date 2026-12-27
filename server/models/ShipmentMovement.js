import mongoose from "mongoose";

const movementSchema = new mongoose.Schema(
  {
    shipment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shipment",
      required: true,
      index: true
    },
    routePlan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RoutePlan",
      default: null
    },
    legIndex: {
      type: Number,
      min: 0
    },
    type: {
      type: String,
      required: true,
      enum: [
        "collection",
        "hub_arrival",
        "hub_departure",
        "transit_arrival",
        "transit_departure",
        "customs_processing",
        "customs_released",
        "customs_held",
        "delivery_attempt",
        "delivery_completed",
        "delivery_failed",
        "exception",
        "hold_placed",
        "hold_resolved",
        "return_initiated",
        "return_completed"
      ],
      index: true
    },
    status: {
      type: String,
      enum: [
        "pending",
        "in_progress",
        "completed",
        "failed",
        "cancelled",
        "on_hold"
      ],
      default: "pending"
    },
    hub: {
      code: {
        type: String,
        uppercase: true,
        trim: true,
        maxlength: 10
      },
      name: {
        type: String,
        trim: true
      },
      city: {
        type: String,
        trim: true
      },
      country: {
        type: String,
        trim: true
      }
    },
    location: {
      type: String,
      trim: true,
      maxlength: 200
    },
    coordinates: {
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 }
    },
    transportMode: {
      type: String,
      enum: [
        "air",
        "sea",
        "road",
        "rail",
        "multimodal",
        "courier",
        "hand_carry"
      ]
    },
    transportProvider: {
      type: String,
      trim: true,
      maxlength: 100
    },
    trackingReference: {
      type: String,
      trim: true,
      maxlength: 100
    },
    cargoDetails: {
      weightKg: { type: Number, min: 0 },
      volumeCbm: { type: Number, min: 0 },
      pieceCount: { type: Number, min: 0 },
      description: { type: String, trim: true, maxlength: 500 }
    },
    customsDetails: {
      declarationNumber: { type: String, trim: true },
      hsCode: { type: String, trim: true },
      declaredValue: { type: Number, min: 0 },
      declaredCurrency: { type: String, uppercase: true, maxlength: 3 },
      status: {
        type: String,
        enum: [
          "not_required",
          "pending",
          "processing",
          "released",
          "held",
          "rejected"
        ]
      },
      documents: [{ type: String, trim: true }],
      officer: { type: String, trim: true },
      clearanceDate: { type: Date }
    },
    deliveryDetails: {
      recipientName: { type: String, trim: true },
      recipientSignature: { type: String, trim: true },
      recipientId: { type: String, trim: true },
      proofPhoto: { type: String, trim: true },
      proofCode: { type: String, trim: true },
      deliveryMethod: {
        type: String,
        enum: [
          "door_delivery",
          "pickup_point",
          "authorized_agent",
          "locker",
          "reception"
        ]
      },
      failureReason: {
        type: String,
        enum: [
          "recipient_unavailable",
          "address_incorrect",
          "access_denied",
          "recipient_refused",
          "payment_required",
          "documentation_missing",
          "weather",
          "operational",
          "other"
        ]
      },
      nextAttemptDate: { type: Date },
      instructions: { type: String, trim: true, maxlength: 1000 }
    },
    exceptionDetails: {
      code: {
        type: String,
        enum: [
          "delay",
          "customs_hold",
          "damage",
          "loss",
          "documentation",
          "weather",
          "operational",
          "security",
          "regulatory",
          "other"
        ]
      },
      description: { type: String, trim: true, maxlength: 2000 },
      severity: {
        type: String,
        enum: ["low", "medium", "high", "critical"],
        default: "medium"
      },
      resolution: { type: String, trim: true, maxlength: 2000 },
      resolvedAt: { type: Date },
      resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
    },
    scheduledAt: {
      type: Date
    },
    startedAt: {
      type: Date
    },
    completedAt: {
      type: Date
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    recordedByRole: {
      type: String,
      enum: ["staff", "admin", "carrier", "system", "customer"],
      default: "staff"
    },
    source: {
      type: String,
      enum: ["manual", "system", "carrier", "api", "scanner"],
      default: "manual"
    },
    visibility: {
      type: String,
      enum: ["public", "internal", "restricted"],
      default: "public"
    },
    proof: {
      type: String,
      trim: true
    },
    proofType: {
      type: String,
      enum: ["photo", "signature", "document", "scan", "code", "other"]
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 2000
    },
    internalNotes: {
      type: String,
      trim: true,
      maxlength: 2000
    }
  },
  { timestamps: true }
);

movementSchema.index({ shipment: 1, createdAt: -1 });
movementSchema.index({ shipment: 1, type: 1 });
movementSchema.index({ hub: 1, createdAt: -1 });
movementSchema.index({ recordedBy: 1, createdAt: -1 });
movementSchema.index({ type: 1, status: 1 });

export default mongoose.model("ShipmentMovement", movementSchema);
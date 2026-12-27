import mongoose from "mongoose";

const routeStopSchema = new mongoose.Schema(
  {
    location: { type: mongoose.Schema.Types.ObjectId, ref: "Hub", required: true },
    locationCode: { type: String, required: true, uppercase: true, trim: true, maxlength: 10 },
    sequence: { type: Number, required: true, min: 1 },
    stopType: {
      type: String,
      required: true,
      enum: ["origin", "transit", "customs_checkpoint", "destination"]
    },
    transportMode: {
      type: String,
      enum: ["air", "sea", "road", "rail", "multimodal", "other"],
      default: null
    },
    estimatedArrival: { type: Date },
    estimatedDeparture: { type: Date },
    customsRequired: { type: Boolean, default: false },
    customsProcess: {
      type: String,
      enum: ["export", "import", "transit", null],
      default: null
    },
    operationalNotes: { type: String, trim: true, maxlength: 2000, default: "" },
    status: {
      type: String,
      enum: ["planned", "in_transit", "processing", "reached", "completed", "exception", "skipped"],
      default: "planned"
    },
    reachedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    latestEvent: { type: String, trim: true, maxlength: 500, default: "" },
    previousStatus: {
      type: String,
      enum: ["planned", "in_transit", "processing", "reached", "completed", "exception", "skipped", null],
      default: null
    }
  },
  { _id: false }
);

const routeLegSchema = new mongoose.Schema(
  {
    sequence: {
      type: Number,
      required: true,
      min: 1
    },
    fromHub: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 10
    },
    toHub: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 10
    },
    transportMode: {
      type: String,
      required: true,
      enum: [
        "air",
        "sea",
        "road",
        "rail",
        "multimodal"
      ]
    },
    transportConnection: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TransportConnection",
      default: null
    },
    status: {
      type: String,
      enum: [
        "planned",
        "ready_for_dispatch",
        "dispatched",
        "in_transit",
        "arrived",
        "completed",
        "delayed",
        "cancelled",
        "on_hold"
      ],
      default: "planned",
      index: true
    },
    estimatedDeparture: {
      type: Date
    },
    actualDeparture: {
      type: Date
    },
    estimatedArrival: {
      type: Date
    },
    actualArrival: {
      type: Date
    },
    estimatedTransitHours: {
      type: Number,
      min: 0
    },
    actualTransitHours: {
      type: Number,
      min: 0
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
      pieceCount: { type: Number, min: 0 }
    },
    customsStatus: {
      type: String,
      enum: [
        "not_required",
        "pending",
        "processing",
        "released",
        "held",
        "rejected"
      ],
      default: "not_required"
    },
    customsDocuments: [{
      type: String,
      trim: true
    }],
    notes: {
      type: String,
      trim: true,
      maxlength: 2000
    },
    delayReason: {
      type: String,
      trim: true,
      maxlength: 1000
    },
    previousStatus: {
      type: String,
      enum: ["planned", "ready_for_dispatch", "dispatched", "in_transit", "arrived", "completed", "delayed", "cancelled", "on_hold", null],
      default: null
    }
  },
  { _id: false, timestamps: true }
);

const routePlanSchema = new mongoose.Schema(
  {
    shipment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shipment",
      required: true,
      index: true
    },
    version: { type: Number, default: 1, min: 1 },
    isActive: { type: Boolean, default: true, index: true },
    previousVersion: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RoutePlan",
      default: null
    },
    changeReason: { type: String, trim: true, maxlength: 2000, default: "" },
    selectionType: {
      type: String,
      enum: ["manual", "legacy_automatic"],
      default: "manual"
    },
    status: {
      type: String,
      enum: [
        "draft",
        "planned",
        "pending_review",
        "confirmed",
        "in_progress",
        "completed",
        "cancelled",
        "on_hold"
      ],
      default: "draft",
      index: true
    },
    originHub: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 10
    },
    destinationHub: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 10
    },
    stops: {
      type: [routeStopSchema],
      default: []
    },
    legs: {
      type: [routeLegSchema],
      default: [],
      validate: {
        validator: (arr) => arr.length > 0,
        message: "At least one route leg is required"
      }
    },
    currentLegIndex: {
      type: Number,
      default: 0,
      min: 0
    },
    totalEstimatedTransitHours: {
      type: Number,
      min: 0
    },
    totalActualTransitHours: {
      type: Number,
      min: 0
    },
    estimatedDeparture: {
      type: Date
    },
    estimatedArrival: {
      type: Date
    },
    actualDeparture: {
      type: Date
    },
    actualArrival: {
      type: Date
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    reviewedAt: {
      type: Date
    },
    confirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    confirmedAt: {
      type: Date
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 3000
    },
    internalNotes: {
      type: String,
      trim: true,
      maxlength: 3000
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    }
  },
  { timestamps: true }
);

routePlanSchema.index({ status: 1, createdAt: -1 });
routePlanSchema.index({ originHub: 1, destinationHub: 1 });
routePlanSchema.index(
  { shipment: 1, isActive: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);

export default mongoose.model("RoutePlan", routePlanSchema);
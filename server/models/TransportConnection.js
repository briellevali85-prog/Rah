import mongoose from "mongoose";

const transportConnectionSchema = new mongoose.Schema(
  {
    fromHub: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 10,
      index: true
    },
    toHub: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 10,
      index: true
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
    supportedServices: {
      type: [{
        type: String,
        enum: [
          "domestic",
          "international",
          "express",
          "same_day",
          "business"
        ]
      }],
      default: [],
      validate: {
        validator: (arr) => arr.length > 0,
        message: "At least one supported service is required"
      }
    },
    cargoCapabilities: {
      type: [{
        type: String,
        enum: [
          "parcel",
          "bulk_goods",
          "documents",
          "hazardous",
          "perishable",
          "oversized",
          "high_value",
          "live_animals"
        ]
      }],
      default: [],
      validate: {
        validator: (arr) => arr.length > 0,
        message: "At least one cargo capability is required"
      }
    },
    estimatedTransitHours: {
      type: Number,
      min: 0
    },
    estimatedTransitDays: {
      type: Number,
      min: 0
    },
    operationalStatus: {
      type: String,
      enum: [
        "planned",
        "active",
        "temporarily_unavailable",
        "inactive"
      ],
      default: "planned",
      index: true
    },
    provider: {
      type: String,
      trim: true,
      maxlength: 100
    },
    departureSchedule: {
      frequency: {
        type: String,
        enum: [
          "daily",
          "weekly",
          "biweekly",
          "monthly",
          "on_demand",
          "scheduled"
        ],
        default: "on_demand"
      },
      daysOfWeek: [{
        type: Number,
        min: 0,
        max: 6
      }],
      departureTime: {
        type: String,
        trim: true
      },
      cutoffTime: {
        type: String,
        trim: true
      }
    },
    cargoRestrictions: {
      maxWeightKg: { type: Number, min: 0 },
      maxDimensionsCm: {
        length: { type: Number, min: 0 },
        width: { type: Number, min: 0 },
        height: { type: Number, min: 0 }
      },
      prohibitedItems: [{ type: String, trim: true }],
      specialRequirements: [{ type: String, trim: true }]
    },
    transitEstimates: {
      minHours: { type: Number, min: 0 },
      maxHours: { type: Number, min: 0 },
      typicalHours: { type: Number, min: 0 }
    },
    costInformation: {
      baseRate: { type: Number, min: 0 },
      rateUnit: {
        type: String,
        enum: ["per_kg", "per_cbm", "per_shipment", "per_container"],
        default: "per_kg"
      },
      currency: {
        type: String,
        uppercase: true,
        trim: true,
        maxlength: 3,
        default: "AED"
      },
      surcharges: [{
        name: String,
        amount: Number,
        currency: { type: String, uppercase: true, maxlength: 3 },
        condition: String
      }]
    },
    customsRequirements: {
      exportDocuments: [{ type: String, trim: true }],
      importDocuments: [{ type: String, trim: true }],
      specialProcedures: [{ type: String, trim: true }],
      restrictedCommodities: [{ type: String, trim: true }]
    },
    effectiveFrom: {
      type: Date
    },
    effectiveUntil: {
      type: Date
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 2000
    }
  },
  { timestamps: true }
);

transportConnectionSchema.index({ fromHub: 1, toHub: 1, operationalStatus: 1 });
transportConnectionSchema.index({ fromHub: 1, operationalStatus: 1 });
transportConnectionSchema.index({ toHub: 1, operationalStatus: 1 });

export default mongoose.model("TransportConnection", transportConnectionSchema);
import mongoose from "mongoose";

const addressSchema = new mongoose.Schema(
  {
    contactName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    street: { type: String, required: true, trim: true },
    district: { type: String, trim: true, default: "" },
    city: { type: String, required: true, trim: true },
    state: { type: String, trim: true },
    postalCode: { type: String, trim: true },
    country: { type: String, required: true, trim: true }
  },
  { _id: false }
);

const trackingEventSchema = new mongoose.Schema({
  // Operational status at the time this event was recorded.
  status: {
    type: String,
    required: true
  },

  // Structured tracking milestone.
  eventCode: {
    type: String,
    enum: [
      "shipment_registered",
      "pickup_completed",
      "origin_facility_arrival",
      "facility_processed",
      "facility_departure",
      "transit_hub_arrival",
      "international_dispatch",
      "destination_country_arrival",
      "customs_processing",
      "customs_released",
      "destination_facility_arrival",
      "delivery_preparation",
      "out_for_delivery",
      "delivery_attempted",
      "delivered",
      "exception_placed",
      "exception_resolved",
      "return_initiated",
      "returned_to_sender",
      "shipment_confirmed",
      "shipment_cancelled",
    ],
    default: null
  },

  // Customer-facing milestone heading.
  title: {
    type: String,
    trim: true,
    default: ""
  },

  // Detailed tracking narrative.
  description: {
    type: String,
    required: true
  },

  location: {
    type: String,
    default: ""
  },

  mapDistrict: {
    type: String,
    trim: true,
    maxlength: 100,
    default: ""
  },

  routePlan: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "RoutePlan",
    default: null
  },

  routeStopSequence: {
    type: Number,
    min: 1,
    default: null
  },

  source: {
    type: String,
    enum: ["system", "staff", "admin", "carrier"],
    default: "system"
  },

  // Staff member or system that recorded the event.
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
  },

  timestamp: {
    type: Date,
    default: Date.now
  }
});

const bookingReviewSchema = new mongoose.Schema(
  {
    decidedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    decidedAt: {
      type: Date,
      default: null
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    }
  },
  { _id: false }
);

const packageSchema = new mongoose.Schema(
  {
    description: { type: String, required: true, trim: true },
    category: { type: String, default: "general" },
    quantity: { type: Number, default: 1, min: 1, max: 1000 },
    weightKg: { type: Number, required: true, min: 0.01 },
    lengthCm: { type: Number, min: 0, default: 0 },
    widthCm: { type: Number, min: 0, default: 0 },
    heightCm: { type: Number, min: 0, default: 0 }
  },
  { _id: false }
);

// CURRENT SHIPMENT HOLD
const activeHoldSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
      enum: [
        "customs",
        "payment",
        "documentation",
        "address",
        "delivery",
        "restricted_item",
        "operational",
        "other"
      ]
    },

    reason: {
      type: String,
      required: true,
      enum: [
        "customs_payment_required",
        "customs_documentation_required",
        "customs_inspection",
        "customs_release_pending",
        "outstanding_shipment_charges",
        "address_confirmation_required",
        "recipient_unavailable",
        "failed_delivery",
        "restricted_item_review",
        "operational_delay",
        "damaged_package_review",
        "missing_information",
        "other"
      ]
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000
    },

    requiredAction: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },

    responsibleParty: {
      type: String,
      required: true,
      enum: [
        "customer",
        "operations",
        "customs",
        "delivery_team",
        "carrier",
        "recipient",
        "other"
      ]
    },

    resolutionStatus: {
      type: String,
      enum: [
        "open",
        "awaiting_customer",
        "awaiting_payment",
        "under_review",
        "resolved"
      ],
      default: "open"
    },

    previousStatus: {
  type: String,
  enum: [
    "pending",
    "confirmed",
    "picked_up",
    "in_transit",
    "customs_clearance",
    "out_for_delivery",
    "failed_delivery"
  ],
  default: null
},

    internalNotes: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: ""
    },

    placedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    placedAt: {
      type: Date,
      default: Date.now
    },
    routePlan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RoutePlan",
      default: null
    },
    routeStopSequence: {
      type: Number,
      min: 1,
      default: null
    },

    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    resolvedAt: {
      type: Date,
      default: null
    },

    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ""
    }
  },
  { _id: false }
);

// PERMANENT HOLD HISTORY
const holdHistorySchema = new mongoose.Schema({
  action: {
    type: String,
    required: true,
    enum: ["placed", "updated", "resolved"]
  },

  category: {
    type: String,
    required: true
  },

  reason: {
    type: String,
    required: true
  },

  description: {
    type: String,
    default: ""
  },

  requiredAction: {
    type: String,
    default: ""
  },

  responsibleParty: {
    type: String,
    default: ""
  },

  resolutionStatus: {
    type: String,
    default: "open"
  },

  notes: {
    type: String,
    default: ""
  },

  actor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
  },

  timestamp: {
    type: Date,
    default: Date.now
  }
});

const shipmentSchema = new mongoose.Schema(
  {
    trackingNumber: {
      type: String,
      required: true,
      unique: true,
      index: true
    },

    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
      default: null
    },

    service: {
      type: String,
      required: true,
      enum: [
        "domestic",
        "international",
        "express",
        "same_day",
        "business"
      ]
    },

    senderType: {
      type: String,
      enum: ["individual", "business"],
      default: "individual"
    },

    businessTaxId: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },

    shipmentType: {
      type: String,
      enum: ["documents", "packages"],
      default: "packages"
    },

    // Physical shipment lifecycle.
    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "picked_up",
        "in_transit",
        "customs_clearance",
        "out_for_delivery",
        "delivered",
        "failed_delivery",
        "on_hold",
        "cancelled"
      ],
      default: "pending",
      index: true
    },

    // Booking decision lifecycle.
    bookingStatus: {
      type: String,
      enum: [
        "not_required",
        "pending_review",
        "approved",
        "rejected"
      ],
      default: "not_required",
      index: true
    },

    bookingReview: {
      type: bookingReviewSchema,
      default: () => ({})
    },

    // Current unresolved shipment hold.
    activeHold: {
      type: activeHoldSchema,
      default: null
    },

    // Historical record of all shipment holds.
    holdHistory: {
      type: [holdHistorySchema],
      default: []
    },

    sender: {
      type: addressSchema,
      required: true
    },

    recipient: {
      type: addressSchema,
      required: true
    },

    parcel: {
      description: {
        type: String,
        required: true,
        trim: true
      },
      category: {
        type: String,
        default: "general"
      },
      quantity: {
        type: Number,
        default: 1,
        min: 1
      },
      weightKg: {
        type: Number,
        required: true,
        min: 0.01
      },
      lengthCm: {
        type: Number,
        min: 0
      },
      widthCm: {
        type: Number,
        min: 0
      },
      heightCm: {
        type: Number,
        min: 0
      }
    },

    packages: {
      type: [packageSchema],
      default: []
    },

    route: {
      origin: {
        district: { type: String, trim: true, default: "" },
        city: { type: String, required: true },
        country: { type: String, required: true },
        coordinates: {
          lat: { type: Number, min: -90, max: 90, default: null },
          lng: { type: Number, min: -180, max: 180, default: null }
        }
      },
      destination: {
        district: { type: String, trim: true, default: "" },
        city: { type: String, required: true },
        country: { type: String, required: true },
        coordinates: {
          lat: { type: Number, min: -90, max: 90, default: null },
          lng: { type: Number, min: -180, max: 180, default: null }
        }
      }
    },

    estimatedDelivery: {
      type: Date,
      default: null
    },
    quote: {
      amount: { type: Number, default: null, min: 0 },
      currency: { type: String, trim: true, uppercase: true, default: "AED" },
      currencyFallback: { type: String, trim: true, uppercase: true, default: "" },
      exchangeRate: { type: Number, default: null, min: 0 },
      exchangeRateUpdatedAt: { type: String, trim: true, default: "" },
      chargeableWeightKg: { type: Number, default: null, min: 0 },
      expiresAt: { type: Date, default: null },
      indicative: { type: Boolean, default: true },
      calculation: { type: mongoose.Schema.Types.Mixed, default: {} }
    },
    payment: {
      status: { type: String, enum: ["pending", "manual_review", "paid", "failed", "refunded"], default: "pending" },
      provider: { type: String, trim: true, default: "" },
      providerReference: { type: String, trim: true, default: "" },
      checkoutUrl: { type: String, trim: true, default: "" },
      paymentIntentId: { type: String, trim: true, default: "" },
      cryptoAsset: { type: String, enum: ["", "BTC", "ETH", "USDC", "USDT"], default: "" },
      cryptoNetwork: { type: String, trim: true, default: "" },
      cryptoAddress: { type: String, trim: true, default: "" },
      cryptoAmount: { type: String, trim: true, default: "" },
      cryptoRateUpdatedAt: { type: String, trim: true, default: "" },
      cryptoTransactionHash: { type: String, trim: true, default: "" },
      cryptoSubmittedAt: { type: Date, default: null },
      cryptoConfirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      cryptoConfirmedAt: { type: Date, default: null },
      cryptoConfirmationNotes: { type: String, trim: true, maxlength: 1000, default: "" },
      stripeConfirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      stripeConfirmedAt: { type: Date, default: null },
      stripeConfirmationNotes: { type: String, trim: true, maxlength: 1000, default: "" },
      manualConfirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      manualConfirmedAt: { type: Date, default: null },
      manualConfirmationNotes: { type: String, trim: true, maxlength: 1000, default: "" },
      amount: { type: Number, default: null, min: 0 },
      currency: { type: String, trim: true, uppercase: true, default: "AED" },
      paidAt: { type: Date, default: null },
      webhookEvents: { type: [String], default: [] },
      refundReference: { type: String, trim: true, default: "" }
    },
    customs: {
      declarationNumber: { type: String, trim: true, default: "" },
      hsCode: { type: String, trim: true, default: "" },
      goodsOrigin: { type: String, trim: true, default: "" },
      declaredValue: { type: Number, default: null, min: 0 },
      declaredCurrency: { type: String, trim: true, uppercase: true, default: "AED" },
      status: { type: String, enum: ["not_required", "pending", "processing", "released", "held", "rejected"], default: "not_required" },
      documents: { type: [String], default: [] }
    },
    pickup: {
      requestedDate: { type: Date, default: null },
      timeWindow: { type: String, trim: true, default: "" },
      instructions: { type: String, trim: true, maxlength: 1000, default: "" },
      status: { type: String, enum: ["not_requested", "requested", "scheduled", "completed", "failed"], default: "not_requested" }
    },

    deliveryAttempts: {
      type: Number,
      default: 0,
      min: 0
    },

    trackingHistory: {
      type: [trackingEventSchema],
      default: []
    }
  },
  { timestamps: true }
);

// One transaction hash can pay for only one shipment.
shipmentSchema.index(
  { "payment.cryptoTransactionHash": 1 },
  { unique: true, partialFilterExpression: { "payment.cryptoTransactionHash": { $gt: "" } } }
);

const Shipment = mongoose.model("Shipment", shipmentSchema);

export default Shipment;
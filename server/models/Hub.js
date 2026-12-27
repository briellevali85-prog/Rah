import mongoose from "mongoose";

const hubSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 10,
      index: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    locationCategory: {
      type: String,
      enum: [
        "headquarters",
        "branch",
        "logistics_hub",
        "warehouse",
        "distribution_center",
        "airport_cargo",
        "seaport",
        "inland_terminal",
        "customs_office",
        "partner_facility",
        "checkpoint"
      ],
      default: "logistics_hub",
      index: true
    },
    ownershipType: {
      type: String,
      enum: ["rihla_owned", "rihla_operated", "partner", "external"],
      default: "rihla_operated"
    },
    coordinateStatus: {
      type: String,
      enum: ["unverified", "city_level", "facility_verified"],
      default: "unverified"
    },
    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    state: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },
    country: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    countryCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 3
    },
    region: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50
    },
    role: {
      type: String,
      required: true,
      enum: [
        "regional_headquarters",
        "regional_branch",
        "seaport",
        "airport",
        "distribution_center",
        "customs_gateway"
      ],
      default: "distribution_center"
    },
    capabilities: {
      type: [{
        type: String,
        enum: [
          "domestic",
          "international",
          "air_cargo",
          "sea_cargo",
          "road_transport",
          "rail_transport",
          "parcel",
          "bulk_goods",
          "documents",
          "express",
          "customs_clearance",
          "warehousing",
          "fulfilment"
        ]
      }],
      default: [],
      validate: {
        validator: (arr) => arr.length > 0,
        message: "At least one capability is required"
      }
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
    acceptsInbound: {
      type: Boolean,
      default: false
    },
    acceptsOutbound: {
      type: Boolean,
      default: false
    },
    timezone: {
      type: String,
      trim: true,
      default: "UTC"
    },
    coordinates: {
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 }
    },
    contact: {
      phone: { type: String, trim: true },
      email: { type: String, trim: true, lowercase: true },
      address: { type: String, trim: true }
    },
    fullAddress: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ""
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
    },
    operatingHours: {
      monday: { open: String, close: String, closed: Boolean },
      tuesday: { open: String, close: String, closed: Boolean },
      wednesday: { open: String, close: String, closed: Boolean },
      thursday: { open: String, close: String, closed: Boolean },
      friday: { open: String, close: String, closed: Boolean },
      saturday: { open: String, close: String, closed: Boolean },
      sunday: { open: String, close: String, closed: Boolean }
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 2000
    }
  },
  { timestamps: true }
);

hubSchema.index({ region: 1, operationalStatus: 1 });
hubSchema.index({ city: 1, country: 1 });

export default mongoose.model("Hub", hubSchema);
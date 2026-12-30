import mongoose from "mongoose";

const atmDepositConfigSchema = new mongoose.Schema(
  {
    bankName: {
      type: String,
      required: true,
      trim: true,
    },

    accountHolderName: {
      type: String,
      required: true,
      trim: true,
    },

    accountNumber: {
      type: String,
      required: true,
      trim: true,
    },

    bankCountry: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    supportedCurrency: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    depositInstructions: {
      type: String,
      trim: true,
      default: "",
    },

    supportedAtmNetworks: {
      type: [String],
      default: [],
    },

    minAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    maxAmount: {
      type: Number,
      default: null,
    },

    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
      index: true,
    },

    availableCountries: {
      type: [String],
      default: [],
      index: true,
    },

    displayOrder: {
      type: Number,
      default: 0,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

atmDepositConfigSchema.index({ status: 1, bankCountry: 1, supportedCurrency: 1 });
atmDepositConfigSchema.index({ availableCountries: 1 });

const AtmDepositConfig = mongoose.model("AtmDepositConfig", atmDepositConfigSchema);

export default AtmDepositConfig;
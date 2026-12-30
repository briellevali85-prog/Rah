import mongoose from "mongoose";

const quickBankingMethodSchema = new mongoose.Schema(
  {
    serviceName: {
      type: String,
      required: true,
      trim: true,
    },

    countryAvailability: {
      type: [String],
      default: [],
      index: true,
    },

    supportedCurrencies: {
      type: [String],
      default: [],
    },

    accountDetails: {
      type: String,
      trim: true,
      default: "",
    },

    customerInstructions: {
      type: String,
      trim: true,
      default: "",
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

    evidenceRequired: {
      type: Boolean,
      default: true,
    },

    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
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

quickBankingMethodSchema.index({ status: 1, countryAvailability: 1 });
quickBankingMethodSchema.index({ serviceName: 1 });

const QuickBankingMethod = mongoose.model("QuickBankingMethod", quickBankingMethodSchema);

export default QuickBankingMethod;
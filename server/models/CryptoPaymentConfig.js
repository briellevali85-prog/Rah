import mongoose from "mongoose";

const cryptoPaymentConfigSchema = new mongoose.Schema(
  {
    asset: {
      type: String,
      required: true,
      enum: ["BTC", "ETH", "USDC", "USDT"],
      trim: true,
      uppercase: true,
    },

    network: {
      type: String,
      required: true,
      trim: true,
    },

    receivingAddress: {
      type: String,
      required: true,
      trim: true,
    },

    conversionRate: {
      type: Number,
      default: null,
      min: 0,
    },

    qrCodeUrl: {
      type: String,
      trim: true,
      default: "",
    },

    supportedCurrency: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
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

    requiredConfirmations: {
      type: Number,
      default: 1,
      min: 0,
    },

    paymentExpiryMinutes: {
      type: Number,
      default: 60,
      min: 1,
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

    customerInstructions: {
      type: String,
      trim: true,
      default: "",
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

cryptoPaymentConfigSchema.index({ asset: 1, network: 1 }, { unique: true });
cryptoPaymentConfigSchema.index({ status: 1, supportedCurrency: 1 });
cryptoPaymentConfigSchema.index({ availableCountries: 1 });

const CryptoPaymentConfig = mongoose.model("CryptoPaymentConfig", cryptoPaymentConfigSchema);

export default CryptoPaymentConfig;
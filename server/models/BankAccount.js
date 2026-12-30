import mongoose from "mongoose";

const bankAccountSchema = new mongoose.Schema(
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

    iban: {
      type: String,
      trim: true,
      default: "",
    },

    swiftBic: {
      type: String,
      trim: true,
      default: "",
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

    paymentInstructions: {
      type: String,
      trim: true,
      default: "",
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

    minAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    maxAmount: {
      type: Number,
      default: null,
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

bankAccountSchema.index({ status: 1, bankCountry: 1, supportedCurrency: 1 });
bankAccountSchema.index({ availableCountries: 1 });

const BankAccount = mongoose.model("BankAccount", bankAccountSchema);

export default BankAccount;
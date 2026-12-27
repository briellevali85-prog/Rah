import mongoose from "mongoose";

const quotePackageSchema = new mongoose.Schema(
  {
    packageType: { type: String, required: true, trim: true, maxlength: 80 },
    quantity: { type: Number, required: true, min: 1 },
    weightKg: { type: Number, required: true, min: 0 },
    lengthCm: { type: Number, required: true, min: 0 },
    widthCm: { type: Number, required: true, min: 0 },
    heightCm: { type: Number, required: true, min: 0 },
    stackable: { type: Boolean, required: true },
  },
  { _id: false }
);

const bulkQuoteRequestSchema = new mongoose.Schema(
  {
    requestNumber: { type: String, required: true, unique: true, index: true },
    requestType: {
      type: String,
      enum: ["quote", "booking_assessment"],
      default: "quote",
      required: true,
    },
    status: {
      type: String,
      enum: ["received", "in_review", "quoted", "quote_accepted", "ready_to_book", "not_available", "closed"],
      default: "received",
      index: true,
    },
    supportTicketNumber: { type: String, required: true, index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    supportTicket: { type: mongoose.Schema.Types.ObjectId, ref: "SupportTicket", default: null },
    contactName: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 30, default: "" },
    organization: { type: String, trim: true, maxlength: 150, default: "" },
    sender: {
      contactName: { type: String, required: true, trim: true, maxlength: 100 },
      phone: { type: String, trim: true, maxlength: 30, default: "" },
      city: { type: String, required: true, trim: true, maxlength: 100 },
      country: { type: String, required: true, trim: true, maxlength: 100 },
      collectionAddress: { type: String, trim: true, maxlength: 500, default: "" },
    },
    recipient: {
      contactName: { type: String, required: true, trim: true, maxlength: 100 },
      phone: { type: String, trim: true, maxlength: 30, default: "" },
      city: { type: String, required: true, trim: true, maxlength: 100 },
      country: { type: String, required: true, trim: true, maxlength: 100 },
    },
    cargoCategories: {
      type: [{ type: String, enum: [
        "cartons_boxes",
        "pallets",
        "crates",
        "commercial_inventory",
        "equipment_machinery",
        "heavy_large",
        "multi_package",
      ] }],
      validate: [(categories) => categories.length > 0, "Select at least one cargo category."],
    },
    cargoDescription: { type: String, required: true, trim: true, maxlength: 3000 },
    packages: { type: [quotePackageSchema], required: true, validate: [(packages) => packages.length > 0, "Add at least one package type."] },
    totalWeightKg: { type: Number, required: true, min: 0 },
    preferredService: {
      type: String,
      enum: ["no_preference", "domestic", "international", "express"],
      default: "no_preference",
    },
    preferredTiming: { type: String, trim: true, maxlength: 200, default: "" },
    specialHandling: { type: String, trim: true, maxlength: 2000, default: "" },
    quoteDetails: {
      serviceOption: { type: String, trim: true, maxlength: 150, default: "" },
      currency: { type: String, uppercase: true, trim: true, default: "" },
      transportCharge: { type: Number, min: 0, default: null },
      collectionCharge: { type: Number, min: 0, default: null },
      handlingCharge: { type: Number, min: 0, default: null },
      dutiesTaxesEstimate: { type: Number, min: 0, default: null },
      estimatedTimeframe: { type: String, trim: true, maxlength: 200, default: "" },
      specialConditions: { type: String, trim: true, maxlength: 2000, default: "" },
      validUntil: { type: Date, default: null },
    },
    emailDeliveryStatus: {
      type: String,
      enum: ["not_configured", "sent", "failed"],
      default: "not_configured",
    },
  },
  { timestamps: true }
);

export default mongoose.model("BulkQuoteRequest", bulkQuoteRequestSchema);


import mongoose from "mongoose";

const savedAddressSchema = new mongoose.Schema({
  label: { type: String, trim: true, maxlength: 50, default: "" },
  category: {
    type: String,
    enum: ["home", "office", "business", "warehouse", "other"],
    default: "other",
  },
  contactName: { type: String, trim: true, maxlength: 100, default: "" },
  companyName: { type: String, trim: true, maxlength: 150, default: "" },
  email: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
  phone: { type: String, trim: true, maxlength: 30, default: "" },
  country: { type: String, trim: true, maxlength: 100, default: "" },
  state: { type: String, trim: true, maxlength: 100, default: "" },
  city: { type: String, trim: true, maxlength: 100, default: "" },
  postalCode: { type: String, trim: true, maxlength: 20, default: "" },
  street: { type: String, trim: true, maxlength: 300, default: "" },
  building: { type: String, trim: true, maxlength: 150, default: "" },
  district: { type: String, trim: true, maxlength: 100, default: "" },
  additionalInformation: { type: String, trim: true, maxlength: 500, default: "" },
  deliveryInstructions: { type: String, trim: true, maxlength: 1000, default: "" },
  coordinates: {
    lat: { type: Number, min: -90, max: 90, default: null },
    lng: { type: Number, min: -180, max: 180, default: null },
  },
  defaultSender: { type: Boolean, default: false },
  defaultRecipient: { type: Boolean, default: false },
  frequentlyUsed: { type: Boolean, default: false },
});

const accountAuditSchema = new mongoose.Schema({
  action: { type: String, required: true, trim: true, maxlength: 100 },
  detail: { type: String, trim: true, maxlength: 500, default: "" },
  timestamp: { type: Date, default: Date.now },
}, { _id: false });

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },

    phone: {
      type: String,
      trim: true,
      default: "",
      maxlength: 30,
    },

    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },

    role: {
      type: String,
      enum: ["customer", "staff", "admin"],
      default: "customer",
    },

    accountStatus: {
      type: String,
      enum: ["active", "suspended"],
      default: "active",
    },
    emailVerified: { type: Boolean, default: false },
    phoneVerified: { type: Boolean, default: false },
    phoneVerificationHash: { type: String, select: false, default: null },
    phoneVerificationExpires: { type: Date, select: false, default: null },
    phoneVerificationAttempts: { type: Number, select: false, default: 0 },
    twoFactorEnabled: { type: Boolean, default: false },
    // Keep "sms" only for backward-compatible reads of existing records.
    twoFactorMethod: { type: String, enum: ["authenticator", "sms"], default: "authenticator" },
    totpSecret: { type: String, select: false, default: "" },
    twoFactorPendingSecret: { type: String, select: false, default: "" },
    recoveryCodeHashes: { type: [String], select: false, default: [] },
    twoFactorSmsHash: { type: String, select: false, default: null },
    twoFactorSmsExpires: { type: Date, select: false, default: null },
    twoFactorSmsAttempts: { type: Number, select: false, default: 0 },
    twoFactorChallengeHash: { type: String, select: false, default: null },
    twoFactorChallengeExpires: { type: Date, select: false, default: null },
    firstName: { type: String, trim: true, maxlength: 50, default: "" },
    lastName: { type: String, trim: true, maxlength: 50, default: "" },
    profileImage: { type: String, trim: true, maxlength: 2000, default: "" },
    secondaryPhone: { type: String, trim: true, maxlength: 30, default: "" },
    countryOfResidence: { type: String, trim: true, maxlength: 100, default: "" },
    preferredContactMethod: {
      type: String,
      enum: ["email", "phone", "whatsapp"],
      default: "email",
    },
    notificationPreferences: {
      email: { type: Boolean, default: true },
      // Legacy field retained so existing user documents remain readable.
      sms: { type: Boolean, default: false },
      whatsapp: { type: Boolean, default: false },
      bookingReceived: { type: Boolean, default: true },
      shipmentConfirmed: { type: Boolean, default: true },
      collectionCompleted: { type: Boolean, default: true },
      shipmentMovement: { type: Boolean, default: true },
      routeArrival: { type: Boolean, default: true },
      customsProcessing: { type: Boolean, default: true },
      customsAction: { type: Boolean, default: true },
      customsRelease: { type: Boolean, default: true },
      outForDelivery: { type: Boolean, default: true },
      deliveryException: { type: Boolean, default: true },
      delivered: { type: Boolean, default: true },
      supportMessages: { type: Boolean, default: true },
      securityAlerts: { type: Boolean, default: true },
      verificationUpdates: { type: Boolean, default: true },
      accountChanges: { type: Boolean, default: true },
      serviceAnnouncements: { type: Boolean, default: false },
      promotionalCommunications: { type: Boolean, default: false },
    },
    deliveryPreferences: {
      addressId: { type: mongoose.Schema.Types.ObjectId, default: null },
      contactMethod: {
        type: String,
        enum: ["email", "phone", "whatsapp"],
        default: "email",
      },
      instructions: { type: String, trim: true, maxlength: 1000, default: "" },
      availability: { type: String, trim: true, maxlength: 300, default: "" },
      alternativeRecipientName: { type: String, trim: true, maxlength: 100, default: "" },
      alternativeRecipientPhone: { type: String, trim: true, maxlength: 30, default: "" },
    },
    regionalPreferences: {
      currency: { type: String, trim: true, uppercase: true, maxlength: 3, default: "AED" },
      language: { type: String, trim: true, maxlength: 20, default: "en" },
      timeZone: { type: String, trim: true, maxlength: 100, default: "Asia/Dubai" },
      dateFormat: { type: String, enum: ["locale", "day-first", "month-first"], default: "locale" },
      weightUnit: { type: String, enum: ["kg", "lb"], default: "kg" },
      dimensionUnit: { type: String, enum: ["cm", "in"], default: "cm" },
    },
    businessProfile: {
      enabled: { type: Boolean, default: false },
      registeredName: { type: String, trim: true, maxlength: 200, default: "" },
      tradingName: { type: String, trim: true, maxlength: 200, default: "" },
      registrationNumber: { type: String, trim: true, maxlength: 100, default: "" },
      taxId: { type: String, trim: true, maxlength: 100, default: "" },
      email: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
      phone: { type: String, trim: true, maxlength: 30, default: "" },
      registeredAddress: { type: String, trim: true, maxlength: 1000, default: "" },
      primaryContact: { type: String, trim: true, maxlength: 150, default: "" },
      billingContact: { type: String, trim: true, maxlength: 150, default: "" },
      shippingAddress: { type: String, trim: true, maxlength: 1000, default: "" },
      additionalInformation: { type: String, trim: true, maxlength: 2000, default: "" },
    },
    accountClosure: {
      status: {
        type: String,
        enum: ["none", "requested", "reviewing", "closed", "cancelled"],
        default: "none",
      },
      requestedAt: { type: Date, default: null },
      reason: { type: String, trim: true, maxlength: 1000, default: "" },
    },
    notificationHistory: {
      type: [{
        // Legacy values retained for historical delivery records; new deliveries are email/in_app.
        type: { type: String, enum: ["email", "sms", "whatsapp", "in_app"], required: true },
        subject: { type: String, trim: true, maxlength: 200, default: "" },
        message: { type: String, trim: true, maxlength: 4000, required: true },
        status: { type: String, enum: ["queued", "sent", "failed"], default: "queued" },
        providerReference: { type: String, trim: true, default: "" },
        createdAt: { type: Date, default: Date.now }
      }],
      default: []
    },
    savedAddresses: { type: [savedAddressSchema], default: [] },
    accountAudit: { type: [accountAuditSchema], default: [] },
    emailVerificationTokenHash: { type: String, select: false, default: null },
    emailVerificationExpires: { type: Date, select: false, default: null },
    passwordResetTokenHash: { type: String, select: false, default: null },
    passwordResetExpires: { type: Date, select: false, default: null }
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model("User", userSchema);

export default User;

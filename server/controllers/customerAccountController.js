import bcrypt from "bcryptjs";
import crypto from "crypto";
import mongoose from "mongoose";
import User from "../models/User.js";
import UserSession from "../models/UserSession.js";
import Shipment from "../models/Shipment.js";
import SupportTicket from "../models/SupportTicket.js";
import BulkQuoteRequest from "../models/BulkQuoteRequest.js";
import { getPlannedRoute } from "../services/plannedRoute.js";
import { getShipmentJourney } from "../services/shipmentJourneyService.js";
import { sendTemplateNotification } from "../services/notificationService.js";
import { isValidE164Phone, isValidEmail } from "../utils/contactValidation.js";
import { publicUser } from "./authController.js";

const supportedCurrencies = new Set(["AED", "USD", "EUR", "GBP", "CAD", "AUD", "INR", "SGD"]);
const contactMethods = new Set(["email", "phone", "whatsapp"]);
const addressCategories = new Set(["home", "office", "business", "warehouse", "other"]);
const notificationChannelConfigured = {
  email: () => Boolean(process.env.RESEND_API_KEY && (process.env.EMAIL_FROM || process.env.NOTIFICATION_FROM_EMAIL)) && process.env.EMAIL_ENABLED !== "false",
};
const clean = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";
const audit = (user, action, detail = "") => {
  user.accountAudit.push({ action, detail, timestamp: new Date() });
  user.accountAudit = user.accountAudit.slice(-100);
};

export const buildShipmentPreview = async (shipment) => {
  const [route, journey] = await Promise.all([
    getPlannedRoute(shipment),
    getShipmentJourney(shipment),
  ]);
  return {
    trackingNumber: shipment.trackingNumber,
    service: shipment.service,
    status: shipment.status,
    bookingStatus: shipment.bookingStatus,
    route: shipment.route,
    estimatedDelivery: shipment.estimatedDelivery,
    quote: shipment.quote,
    payment: shipment.payment ? {
      status: shipment.payment.status,
      provider: shipment.payment.provider,
      cryptoAsset: shipment.payment.cryptoAsset,
      amount: shipment.payment.amount,
      currency: shipment.payment.currency,
      paidAt: shipment.payment.paidAt,
      refundedAt: shipment.payment.refundedAt,
    } : null,
    sender: shipment.sender,
    recipient: shipment.recipient,
    parcel: shipment.parcel,
    packages: shipment.packages,
    customs: shipment.customs,
    createdAt: shipment.createdAt,
    updatedAt: shipment.updatedAt,
    activeHold: shipment.activeHold ? {
      category: shipment.activeHold.category,
      reason: shipment.activeHold.reason,
      description: shipment.activeHold.description,
      requiredAction: shipment.activeHold.requiredAction,
      responsibleParty: shipment.activeHold.responsibleParty,
      resolutionStatus: shipment.activeHold.resolutionStatus,
      placedAt: shipment.activeHold.placedAt,
    } : null,
    journey,
    map: {
      journey,
      route,
      stops: route?.stops || [],
      origin: shipment.route?.origin || null,
      current: journey?.currentStop || journey?.lastConfirmedLocation || null,
      destination: shipment.route?.destination || null,
    },
  };
};

const verifyPassword = async (user, password, message = "Enter your current password to continue.") => {
  if (typeof password !== "string" || !password) {
    throw Object.assign(new Error(message), { status: 400 });
  }
  const matches = await bcrypt.compare(password, user.password);
  if (!matches) throw Object.assign(new Error("Your current password is incorrect."), { status: 401 });
};

export const getCustomerOverview = async (req, res, next) => {
  try {
    const [user, shipments, allShipments, tickets, notifications] = await Promise.all([
      User.findById(req.user.id),
      Shipment.find({ customer: req.user.id })
        .sort({ createdAt: -1 })
        .limit(6)
        .select("trackingNumber service status bookingStatus route estimatedDelivery quote payment activeHold createdAt updatedAt trackingHistory")
        .lean(),
      Shipment.find({ customer: req.user.id })
        .select("trackingNumber status bookingStatus payment activeHold"),
      SupportTicket.find({ customer: req.user.id })
        .sort({ lastActivityAt: -1, createdAt: -1 })
        .limit(5)
        .select("ticketNumber subject status category unreadByCustomer lastActivityAt createdAt"),
      User.findById(req.user.id).select("notificationHistory"),
    ]);
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });

    const previews = await Promise.all(shipments.map(buildShipmentPreview));
    const counts = {
      active: allShipments.filter((item) => !["delivered", "cancelled"].includes(item.status)).length,
      awaitingConfirmation: allShipments.filter((item) => item.bookingStatus === "pending_review").length,
      inTransit: allShipments.filter((item) => item.status === "in_transit").length,
      outForDelivery: allShipments.filter((item) => item.status === "out_for_delivery").length,
      delivered: allShipments.filter((item) => item.status === "delivered").length,
      requiringAction: allShipments.filter((item) =>
        item.activeHold?.responsibleParty === "customer"
        || ["pending", "failed"].includes(item.payment?.status)
      ).length,
    };
    const alerts = [
      ...allShipments.filter((item) => item.activeHold).map((item) => ({
        id: `hold-${item.trackingNumber}`,
        category: "shipment_action",
        title: `${item.trackingNumber} requires attention`,
        message: item.activeHold.requiredAction || item.activeHold.description,
        trackingNumber: item.trackingNumber,
        createdAt: item.activeHold.placedAt,
      })),
      ...notifications?.notificationHistory
        .filter((item) => item.type === "in_app")
        .slice(-5)
        .reverse()
        .map((item) => ({
          id: String(item._id),
          category: "notification",
          title: item.subject || "RIHLA update",
          message: item.message,
          createdAt: item.createdAt,
        })) || [],
      ...tickets.filter((ticket) => ticket.unreadByCustomer > 0).map((ticket) => ({
        id: `support-${ticket.ticketNumber}`,
        category: "support",
        title: `${ticket.ticketNumber} has a new reply`,
        message: ticket.subject,
        ticketNumber: ticket.ticketNumber,
        createdAt: ticket.lastActivityAt,
      })),
    ].sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt)).slice(0, 8);

    return res.json({
      success: true,
      overview: {
        user: publicUser(user),
        counts,
        recentShipments: previews,
        alerts,
        supportTickets: tickets,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getCustomerShipment = async (req, res, next) => {
  try {
    const shipment = await Shipment.findOne({
      customer: req.user.id,
      trackingNumber: String(req.params.trackingNumber || "").trim().toUpperCase(),
    }).lean();
    if (!shipment) return res.status(404).json({ success: false, message: "Shipment not found." });
    return res.json({ success: true, shipment: await buildShipmentPreview(shipment) });
  } catch (error) {
    next(error);
  }
};

export const updateCustomerProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select("+password");
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    const firstName = clean(req.body.firstName, 50);
    const lastName = clean(req.body.lastName, 50);
    const email = clean(req.body.email, 254).toLowerCase();
    const phone = clean(req.body.phone, 30);
    const secondaryPhone = clean(req.body.secondaryPhone, 30);
    const changedSensitiveContact = email !== user.email || phone !== user.phone;
    if (changedSensitiveContact) await verifyPassword(user, req.body.currentPassword);
    if (!firstName || !lastName) return res.status(400).json({ success: false, message: "Enter your first and last name." });
    if (!email || !isValidEmail(email)) return res.status(400).json({ success: false, message: "Enter a valid email address." });
    if (phone && !isValidE164Phone(phone)) return res.status(400).json({ success: false, message: "Enter a valid primary phone number." });
    if (secondaryPhone && !isValidE164Phone(secondaryPhone)) return res.status(400).json({ success: false, message: "Enter a valid secondary phone number." });
    if (email !== user.email && await User.exists({ email, _id: { $ne: user._id } })) {
      return res.status(409).json({ success: false, message: "Another account already uses that email address." });
    }
    if (!contactMethods.has(req.body.preferredContactMethod || "email")) {
      return res.status(400).json({ success: false, message: "Select a valid preferred contact method." });
    }
    const profileImage = clean(req.body.profileImage, 2000);
    if (profileImage && !/^https:\/\//i.test(profileImage)) {
      return res.status(400).json({ success: false, message: "Profile image must be an HTTPS URL." });
    }

    if (email !== user.email) user.emailVerified = false;
    if (phone !== user.phone) user.phoneVerified = false;
    user.firstName = firstName;
    user.lastName = lastName;
    user.fullName = `${firstName} ${lastName}`.trim();
    user.email = email;
    user.phone = phone;
    user.secondaryPhone = secondaryPhone;
    user.profileImage = profileImage;
    user.countryOfResidence = clean(req.body.countryOfResidence, 100);
    user.preferredContactMethod = req.body.preferredContactMethod || "email";
    audit(user, "profile_updated", changedSensitiveContact ? "Profile and contact information updated; contact verification reset." : "Profile information updated.");
    await user.save();
    return res.json({ success: true, message: "Profile updated.", user: publicUser(user) });
  } catch (error) {
    next(error);
  }
};

const normalizeAddress = (body) => ({
  label: clean(body.label, 50),
  category: addressCategories.has(body.category) ? body.category : "other",
  contactName: clean(body.contactName, 100),
  companyName: clean(body.companyName, 150),
  email: clean(body.email, 254).toLowerCase(),
  phone: clean(body.phone, 30),
  country: clean(body.country, 100),
  state: clean(body.state, 100),
  city: clean(body.city, 100),
  postalCode: clean(body.postalCode, 20),
  street: clean(body.street, 300),
  building: clean(body.building, 150),
  district: clean(body.district, 100),
  additionalInformation: clean(body.additionalInformation, 500),
  deliveryInstructions: clean(body.deliveryInstructions, 1000),
  frequentlyUsed: Boolean(body.frequentlyUsed),
  defaultSender: Boolean(body.defaultSender),
  defaultRecipient: Boolean(body.defaultRecipient),
  coordinates: body.coordinates && Number.isFinite(Number(body.coordinates.lat)) && Number.isFinite(Number(body.coordinates.lng))
    ? { lat: Number(body.coordinates.lat), lng: Number(body.coordinates.lng) }
    : { lat: null, lng: null },
});

const validateAddress = (address) => {
  if (!address.label || !address.contactName || !address.phone || !address.country || !address.city || !address.street) {
    return "Enter a label, contact name, phone, country, city and street address.";
  }
  if (!isValidE164Phone(address.phone)) return "Enter an address phone number with its country calling code.";
  if (address.email && !isValidEmail(address.email)) return "Enter a valid address email.";
  return "";
};

const applyAddressDefaults = (user, address) => {
  if (address.defaultSender) {
    user.savedAddresses.forEach((item) => { if (String(item._id) !== String(address._id)) item.defaultSender = false; });
  }
  if (address.defaultRecipient) {
    user.savedAddresses.forEach((item) => { if (String(item._id) !== String(address._id)) item.defaultRecipient = false; });
  }
};

export const createCustomerAddress = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    if (user.savedAddresses.length >= 20) return res.status(409).json({ success: false, message: "You can save up to 20 addresses." });
    const address = normalizeAddress(req.body);
    const validationError = validateAddress(address);
    if (validationError) return res.status(400).json({ success: false, message: validationError });
    const added = user.savedAddresses.create(address);
    user.savedAddresses.push(added);
    applyAddressDefaults(user, added);
    audit(user, "address_created", `Saved address ${added.label}.`);
    await user.save();
    return res.status(201).json({ success: true, message: "Address saved.", address: added });
  } catch (error) {
    next(error);
  }
};

export const updateCustomerAddress = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    const address = user.savedAddresses.id(req.params.addressId);
    if (!address) return res.status(404).json({ success: false, message: "Saved address not found." });
    const values = normalizeAddress(req.body);
    const validationError = validateAddress(values);
    if (validationError) return res.status(400).json({ success: false, message: validationError });
    address.set(values);
    applyAddressDefaults(user, address);
    audit(user, "address_updated", `Updated address ${address.label}.`);
    await user.save();
    return res.json({ success: true, message: "Address updated.", address });
  } catch (error) {
    next(error);
  }
};

export const deleteCustomerAddress = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    const address = user.savedAddresses.id(req.params.addressId);
    if (!address) return res.status(404).json({ success: false, message: "Saved address not found." });
    if (String(user.deliveryPreferences?.addressId || "") === String(address._id)) {
      return res.status(409).json({ success: false, message: "Choose another preferred delivery address before deleting this one." });
    }
    const label = address.label;
    address.deleteOne();
    audit(user, "address_deleted", `Deleted address ${label}.`);
    await user.save();
    return res.json({ success: true, message: "Address deleted." });
  } catch (error) {
    next(error);
  }
};

export const updateCustomerPreferences = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    const delivery = req.body.delivery || {};
    const regional = req.body.regional || {};
    const notifications = req.body.notifications || {};

    if (delivery.contactMethod && !contactMethods.has(delivery.contactMethod)) {
      return res.status(400).json({ success: false, message: "Select a valid delivery contact method." });
    }
    if (delivery.alternativeRecipientPhone && !isValidE164Phone(delivery.alternativeRecipientPhone)) {
      return res.status(400).json({ success: false, message: "Enter a valid alternative recipient phone." });
    }
    if (delivery.addressId) {
      if (!mongoose.isValidObjectId(delivery.addressId) || !user.savedAddresses.id(delivery.addressId)) {
        return res.status(400).json({ success: false, message: "Select an address from your address book." });
      }
      user.deliveryPreferences.addressId = delivery.addressId;
    } else if (delivery.addressId === null) {
      user.deliveryPreferences.addressId = null;
    }
    if (delivery.contactMethod !== undefined) user.deliveryPreferences.contactMethod = delivery.contactMethod;
    if (delivery.instructions !== undefined) user.deliveryPreferences.instructions = clean(delivery.instructions, 1000);
    if (delivery.availability !== undefined) user.deliveryPreferences.availability = clean(delivery.availability, 300);
    if (delivery.alternativeRecipientName !== undefined) user.deliveryPreferences.alternativeRecipientName = clean(delivery.alternativeRecipientName, 100);
    if (delivery.alternativeRecipientPhone !== undefined) user.deliveryPreferences.alternativeRecipientPhone = clean(delivery.alternativeRecipientPhone, 30);

    if (regional.currency && !supportedCurrencies.has(String(regional.currency).toUpperCase())) {
      return res.status(400).json({ success: false, message: "Select a supported display currency." });
    }
    const allowedRegional = {
      language: ["en"],
      dateFormat: ["locale", "day-first", "month-first"],
      weightUnit: ["kg", "lb"],
      dimensionUnit: ["cm", "in"],
    };
    for (const [key, values] of Object.entries(allowedRegional)) {
      if (regional[key] !== undefined && !values.includes(regional[key])) {
        return res.status(400).json({ success: false, message: `Select a valid ${key}.` });
      }
      if (regional[key] !== undefined) user.regionalPreferences[key] = regional[key];
    }
    if (regional.currency) user.regionalPreferences.currency = regional.currency.toUpperCase();
    if (regional.timeZone !== undefined) {
      const timeZone = clean(regional.timeZone, 100);
      try {
        Intl.DateTimeFormat("en", { timeZone }).format();
      } catch {
        return res.status(400).json({ success: false, message: "Select a valid time zone." });
      }
      user.regionalPreferences.timeZone = timeZone;
    }
    for (const [key, value] of Object.entries(notifications)) {
      if (key === "email" && key in user.notificationPreferences && typeof value === "boolean") {
        if (key in notificationChannelConfigured && value && !notificationChannelConfigured[key]()) {
          return res.status(409).json({ success: false, message: `${key.toUpperCase()} delivery is not currently configured. The preference was not enabled.` });
        }
        user.notificationPreferences[key] = value;
      } else if (key in user.notificationPreferences && typeof value === "boolean" && !["sms", "whatsapp"].includes(key)) {
        user.notificationPreferences[key] = value;
      }
    }
    audit(user, "preferences_updated", "Account preferences updated.");
    await user.save();
    return res.json({
      success: true,
      message: "Preferences saved.",
      deliveryPreferences: user.deliveryPreferences,
      regionalPreferences: user.regionalPreferences,
      notificationPreferences: user.notificationPreferences,
    });
  } catch (error) {
    next(error);
  }
};

export const updateBusinessProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    const email = clean(req.body.email, 254).toLowerCase();
    const phone = clean(req.body.phone, 30);
    if (email && !isValidEmail(email)) return res.status(400).json({ success: false, message: "Enter a valid business email." });
    if (phone && !isValidE164Phone(phone)) return res.status(400).json({ success: false, message: "Enter a valid business phone number." });
    if (req.body.enabled && !clean(req.body.registeredName, 200)) {
      return res.status(400).json({ success: false, message: "Enter the registered business name." });
    }
    for (const key of ["registeredName", "tradingName", "registrationNumber", "taxId", "registeredAddress", "primaryContact", "billingContact", "shippingAddress", "additionalInformation"]) {
      if (req.body[key] !== undefined) user.businessProfile[key] = clean(req.body[key], 2000);
    }
    user.businessProfile.enabled = Boolean(req.body.enabled);
    user.businessProfile.email = email;
    user.businessProfile.phone = phone;
    audit(user, "business_profile_updated");
    await user.save();
    return res.json({ success: true, message: "Business profile updated.", businessProfile: user.businessProfile });
  } catch (error) {
    next(error);
  }
};

export const changeCustomerPassword = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select("+password");
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    await verifyPassword(user, req.body.currentPassword);
    const password = String(req.body.newPassword || "");
    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({ success: false, message: "New password must be between 8 and 72 characters." });
    }
    user.password = await bcrypt.hash(password, 12);
    audit(user, "password_changed", "Password changed through the customer account.");
    await user.save();
    await UserSession.updateMany(
      { user: req.user.id, sessionId: { $ne: req.user.sessionId }, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    await sendTemplateNotification({
      eventKey: "password_changed",
      eventId: `password-changed:${user._id}:${user.updatedAt?.toISOString() || Date.now()}`,
      recipient: user.email,
      recipientUser: user._id,
      reference: user.email,
      category: "security",
      variables: {
        customerName: user.fullName,
        eventDate: new Date().toLocaleString(),
      },
      essential: true,
    });
    return res.json({ success: true, message: "Password changed successfully." });
  } catch (error) {
    next(error);
  }
};

export const requestAccountClosure = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select("+password");
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    await verifyPassword(user, req.body.currentPassword);
    if (["requested", "reviewing"].includes(user.accountClosure?.status)) {
      return res.status(409).json({ success: false, message: "An account closure request is already under review." });
    }
    user.accountClosure = {
      status: "requested",
      requestedAt: new Date(),
      reason: clean(req.body.reason, 1000),
    };
    audit(user, "account_closure_requested");
    await user.save();
    return res.json({ success: true, message: "Account closure request submitted for review.", accountClosure: user.accountClosure });
  } catch (error) {
    next(error);
  }
};

export const requestEmailVerification = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    if (user.emailVerified) return res.json({ success: true, message: "Your email is already verified." });
    const rawToken = crypto.randomBytes(32).toString("hex");
    user.emailVerificationTokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();
    const verificationUrl = `${process.env.CLIENT_URL || "http://localhost:5173"}/account?verifyEmail=${encodeURIComponent(rawToken)}`;
    const emailConfigured = Boolean(
      process.env.RESEND_API_KEY
      && (process.env.EMAIL_SECURITY_FROM || process.env.EMAIL_FROM || process.env.NOTIFICATION_FROM_EMAIL)
    ) && process.env.EMAIL_ENABLED !== "false";
    if (process.env.NODE_ENV === "production" && !emailConfigured) {
      user.emailVerificationTokenHash = null;
      user.emailVerificationExpires = null;
      await user.save();
      return res.status(503).json({ success: false, message: "Email verification delivery is not configured. Contact RIHLA support." });
    }
    if (emailConfigured) {
      await sendTemplateNotification({
        eventKey: "email_verification",
        eventId: `email-verification:${user._id}:${user.emailVerificationExpires.toISOString()}`,
        recipient: user.email,
        recipientUser: user._id,
        reference: user.email,
        category: "security",
        variables: { customerName: user.fullName, actionUrl: verificationUrl },
        essential: true,
      });
    }
    return res.json({
      success: true,
      message: process.env.NODE_ENV === "production"
        ? "Verification instructions have been sent to your email."
        : "Verification token generated.",
      developmentToken: process.env.NODE_ENV === "production" ? undefined : rawToken,
    });
  } catch (error) {
    next(error);
  }
};

export const verifyCustomerEmail = async (req, res, next) => {
  try {
    const tokenHash = crypto.createHash("sha256").update(String(req.body.token || "")).digest("hex");
    const user = await User.findOne({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpires: { $gt: new Date() },
    });
    if (!user) return res.status(400).json({ success: false, message: "Verification link is invalid or expired." });
    user.emailVerified = true;
    user.emailVerificationTokenHash = null;
    user.emailVerificationExpires = null;
    audit(user, "email_verified");
    await user.save();
    return res.json({ success: true, message: "Email verified.", user: publicUser(user) });
  } catch (error) {
    next(error);
  }
};

export const getCustomerDocuments = async (req, res, next) => {
  try {
    const shipments = await Shipment.find({
      customer: req.user.id,
      "payment.status": "paid",
    }).select("trackingNumber service payment paidAt createdAt").lean();
    return res.json({
      success: true,
      documents: shipments.map((shipment) => ({
        id: `receipt-${shipment.trackingNumber}`,
        type: "payment_receipt",
        title: `Payment receipt · ${shipment.trackingNumber}`,
        trackingNumber: shipment.trackingNumber,
        createdAt: shipment.payment?.paidAt || shipment.createdAt,
        url: `/api/payments/${encodeURIComponent(shipment.trackingNumber)}/receipt`,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getCustomerQuotes = async (req, res, next) => {
  try {
    const quotes = await BulkQuoteRequest.find({ customer: req.user.id })
      .sort({ createdAt: -1 })
      .select("requestNumber requestType status supportTicketNumber sender recipient totalWeightKg cargoDescription preferredService quoteDetails createdAt")
      .lean();
    return res.json({ success: true, quotes });
  } catch (error) {
    next(error);
  }
};

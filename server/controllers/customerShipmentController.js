import mongoose from "mongoose";
import Shipment from "../models/Shipment.js";
import { sendOperationsAlert } from "../services/notificationService.js";
import generateTrackingNumber from "../utils/generateTrackingNumber.js";
import { calculateQuote, verifyQuoteConfirmation } from "../services/pricingService.js";
import { verifyGeocodeConfirmation } from "../services/geocodingService.js";
import { isValidE164Phone, isValidEmail } from "../utils/contactValidation.js";
import { buildShipmentPreview } from "./customerAccountController.js";

const validServices = [
  "domestic",
  "international",
  "express",
  "same_day",
  "business",
];
const isNonEmptyObject = (value) =>
  value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).length > 0;

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// CUSTOMER BOOKING
export const createCustomerShipment = async (req, res, next) => {
  try {
    const {
      service,
      sender,
      recipient,
      parcel,
      packages,
      senderType = "individual",
      businessTaxId = "",
      shipmentType = "packages",
      preferredCurrency,
      route,
      estimatedDelivery,
    } = req.body;

    if (!validServices.includes(service)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid shipping service.",
      });
    }

    if (!["individual", "business"].includes(senderType)) {
      return res.status(400).json({
        success: false,
        message: "Please select an individual or business shipment.",
      });
    }
    if (
      senderType === "business" &&
      (typeof businessTaxId !== "string" || !businessTaxId.trim() || businessTaxId.length > 100)
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter the business VAT or Tax ID to continue.",
      });
    }
    if (!["documents", "packages"].includes(shipmentType)) {
      return res.status(400).json({
        success: false,
        message: "Please select documents or packages.",
      });
    }
    if (packages !== undefined && (!Array.isArray(packages) || packages.length === 0)) {
      return res.status(400).json({
        success: false,
        message: "Add at least one package entry.",
      });
    }
    const shipmentPackages = packages || [parcel];
    if (shipmentPackages.length > 20) {
      return res.status(400).json({
        success: false,
        message: "A shipment can include no more than 20 package entries.",
      });
    }
    const invalidPackageIndex = shipmentPackages.findIndex((item) => {
      const weight = Number(item?.weightKg);
      const quantity = Number(item?.quantity ?? 1);
      const dimensions = [item?.lengthCm ?? 0, item?.widthCm ?? 0, item?.heightCm ?? 0]
        .map(Number);
      return !item || typeof item.description !== "string" || !item.description.trim()
        || !Number.isFinite(weight) || weight < 0.01
        || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000
        || dimensions.some((value) => !Number.isFinite(value) || value < 0)
        || (shipmentType === "packages"
          && (req.body.shipmentType !== undefined || packages !== undefined)
          && dimensions.some((value) => value <= 0));
    });
    if (invalidPackageIndex !== -1) {
      return res.status(400).json({
        success: false,
        message: `Please check the description, quantity, dimensions and minimum weight (0.01 kg) for item ${invalidPackageIndex + 1}.`,
      });
    }

    if (
      !isNonEmptyObject(sender) ||
      !isNonEmptyObject(recipient) ||
      !isNonEmptyObject(parcel) ||
      !isNonEmptyObject(route)
    ) {
      return res.status(400).json({
        success: false,
        message: "Sender, recipient, parcel and route details are required.",
      });
    }

    const addressPairs = [
      [route.origin, sender],
      [route.destination, recipient],
    ];
    for (const [label, address] of [["Sender", sender], ["Recipient", recipient]]) {
      const phone = typeof address.phone === "string" ? address.phone.trim() : "";
      const email = typeof address.email === "string" ? address.email.trim() : "";
      if (!isValidE164Phone(phone)) {
        return res.status(400).json({
          success: false,
          message: `${label} phone number must include a valid country calling code.`,
        });
      }
      if (address.email !== undefined && address.email !== null && typeof address.email !== "string") {
        return res.status(400).json({
          success: false,
          message: `${label} email address must be valid.`,
        });
      }
      if (email && !isValidEmail(email)) {
        return res.status(400).json({
          success: false,
          message: `${label} email address must be valid.`,
        });
      }
      address.phone = phone;
      address.email = email.toLowerCase();
    }

    const confirmations = addressPairs.map(([point, address]) =>
      point?.geocodeToken
        ? verifyGeocodeConfirmation(point.geocodeToken, req.user.id, address)
        : null
    );
    const hasGeocodeToken = addressPairs.some(([point]) => Boolean(point?.geocodeToken));
    if (hasGeocodeToken && confirmations.some((confirmation) => !confirmation)) {
      return res.status(400).json({
        success: false,
        message: "Address confirmation expired or no longer matches the booking. Locate both addresses again.",
      });
    }
    if (process.env.GEOCODING_REQUIRED === "true" && confirmations.some((confirmation) => !confirmation)) {
      return res.status(400).json({
        success: false,
        message: "Locate and confirm both addresses before booking.",
      });
    }
    addressPairs.forEach(([point, address], index) => {
      if (confirmations[index]) {
        if (confirmations[index].address) {
          Object.assign(address, confirmations[index].address);
        }
        point.coordinates = confirmations[index].coordinates;
        point.district = confirmations[index].district || point.district;
        point.geocodeConfirmed = true;
      } else {
        point.coordinates = undefined;
        point.geocodeConfirmed = false;
      }
      delete point.geocodeToken;
    });

    if (process.env.GEOCODING_REQUIRED === "true") {
      const hasCoordinates = addressPairs.every(([point]) =>
        Number.isFinite(point.coordinates?.lat) && Number.isFinite(point.coordinates?.lng)
      );
      if (!hasCoordinates) {
        return res.status(400).json({
          success: false,
          message: "Locate and confirm both addresses before booking.",
        });
      }
    }

    const trackingNumber = generateTrackingNumber();
    const quoteInput = {
      service,
      originCountry: route.origin?.country,
      destinationCountry: route.destination?.country,
      shipmentType,
      packages: shipmentPackages,
      preferredCurrency
    };
    const quote = await calculateQuote(quoteInput);
    if (!req.body.quoteConfirmationToken || !verifyQuoteConfirmation(req.body.quoteConfirmationToken, quoteInput, quote)) {
      return res.status(400).json({
        success: false,
        message: "The estimate expired or shipment details changed after calculation. Calculate the estimate again.",
      });
    }

    const shipment = await Shipment.create({
      trackingNumber,
      customer: new mongoose.Types.ObjectId(req.user.id),

      service,
      senderType,
      businessTaxId: senderType === "business" ? String(businessTaxId).trim() : "",
      shipmentType,
      sender,
      recipient,
      parcel: shipmentPackages[0],
      packages: shipmentPackages,
      route,
      quote,
      pickup: req.body.pickup || { status: "not_requested" },

      estimatedDelivery: estimatedDelivery || undefined,

      // Shipment delivery lifecycle.
      status: "pending",

      // Booking approval lifecycle.
      bookingStatus: "pending_review",

      bookingReview: {
        decidedBy: null,
        decidedAt: null,
        reason: "",
      },

      trackingHistory: [
        {
          status: "pending",
          description:
            "Booking received. Awaiting operations review and approval.",
          location: route.origin?.city || "Booking received",
          source: "system",
          timestamp: new Date(),
        },
      ],
    });
    await sendOperationsAlert({
      eventId: `booking-review:${shipment._id}`,
      subject: "New shipment booking requires review",
      message: `${shipment.trackingNumber} is awaiting operations review for ${shipment.service} service.`,
      reference: shipment.trackingNumber,
      shipment: shipment._id,
      actionUrl: `${process.env.CLIENT_URL}/operations?shipment=${encodeURIComponent(shipment.trackingNumber)}`,
    });

    return res.status(201).json({
      success: true,
      message:
        "Your shipment booking has been submitted and is awaiting review.",

      shipment: {
        trackingNumber: shipment.trackingNumber,
        service: shipment.service,
        status: shipment.status,
        bookingStatus: shipment.bookingStatus,
        origin: shipment.route.origin,
        destination: shipment.route.destination,
        quote: shipment.quote,
        createdAt: shipment.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// CUSTOMER SHIPMENT HISTORY
export const getMyShipments = async (req, res, next) => {
  try {
    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(
        1,
        Number.parseInt(req.query.limit, 10) || 10
      )
    );

    // Customers can only access their own shipments.
    const filter = {
      customer: req.user.id,
    };

    // Filter by physical shipment status.
    if (req.query.status) {
      filter.status = req.query.status;
    }
    const categories = {
      active: () => { filter.status = { $nin: ["delivered", "cancelled"] }; },
      awaiting_confirmation: () => { filter.bookingStatus = "pending_review"; },
      in_transit: () => { filter.status = "in_transit"; },
      out_for_delivery: () => { filter.status = "out_for_delivery"; },
      delivered: () => { filter.status = "delivered"; },
      on_hold: () => { filter.$or = [{ status: "on_hold" }, { activeHold: { $ne: null } }]; },
      cancelled: () => { filter.status = "cancelled"; },
    };
    if (req.query.category) {
      if (req.query.category !== "all" && !categories[req.query.category]) {
        return res.status(400).json({ success: false, message: "Invalid shipment category filter." });
      }
      categories[req.query.category]?.();
    }
    if (req.query.dateFrom) {
      const date = new Date(req.query.dateFrom);
      if (Number.isNaN(date.getTime())) return res.status(400).json({ success: false, message: "Enter a valid start date." });
      filter.createdAt = { ...(filter.createdAt || {}), $gte: date };
    }
    if (req.query.dateTo) {
      const date = new Date(req.query.dateTo);
      if (Number.isNaN(date.getTime())) return res.status(400).json({ success: false, message: "Enter a valid end date." });
      date.setHours(23, 59, 59, 999);
      filter.createdAt = { ...(filter.createdAt || {}), $lte: date };
    }

    // Filter by booking decision status.
    if (req.query.bookingStatus) {
      const validBookingStatuses = [
        "not_required",
        "pending_review",
        "approved",
        "rejected",
      ];

      if (!validBookingStatuses.includes(req.query.bookingStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid booking status filter.",
        });
      }

      filter.bookingStatus = req.query.bookingStatus;
    }

    // Search by tracking number.
    if (req.query.search) {
      const search = String(req.query.search)
        .trim()
        .slice(0, 60);

      if (search) {
        filter.trackingNumber = {
          $regex: escapeRegex(search),
          $options: "i",
        };
      }
    }

    const [shipments, total] = await Promise.all([
      Shipment.find(filter)
        .select(
          "trackingNumber service status bookingStatus bookingReview.reason route estimatedDelivery quote payment activeHold trackingHistory createdAt updatedAt"
        )
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Shipment.countDocuments(filter),
    ]);

    const shipmentViews = await Promise.all(shipments.map(buildShipmentPreview));
    return res.status(200).json({
      success: true,
      shipments: shipmentViews,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};
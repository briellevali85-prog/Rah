import Shipment from "../models/Shipment.js";
import { getShipmentGuidance } from "../services/shipmentWorkflow.js";
import { sendAutomaticNotification } from "../services/notificationService.js";

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET ALL BOOKINGS AWAITING REVIEW
export const getPendingBookings = async (req, res, next) => {
  try {
    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
    );

    const filter = {
      bookingStatus: "pending_review",
    };

    if (req.query.search) {
      const search = String(req.query.search).trim().slice(0, 60);

      if (search) {
        filter.trackingNumber = {
          $regex: escapeRegex(search),
          $options: "i",
        };
      }
    }

    const [bookings, total] = await Promise.all([
      Shipment.find(filter)
        .select(
          "trackingNumber customer service status bookingStatus sender recipient parcel route estimatedDelivery createdAt"
        )
        .populate("customer", "fullName email phone")
        .sort({ createdAt: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Shipment.countDocuments(filter),
    ]);

    const bookingsWithGuidance = bookings.map((booking) => ({
      ...booking,
      nextAction: getShipmentGuidance(booking),
    }));

    return res.status(200).json({
      success: true,
      bookings: bookingsWithGuidance,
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

// GET ONE BOOKING FOR OPERATIONS REVIEW
export const getBookingDetails = async (req, res, next) => {
  try {
    const trackingNumber = req.params.trackingNumber.trim().toUpperCase();

    const booking = await Shipment.findOne({ trackingNumber })
      .populate("customer", "fullName email phone")
      .populate("bookingReview.decidedBy", "fullName email")
      .lean();

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    return res.status(200).json({
      success: true,
      booking: {
        ...booking,
        nextAction: getShipmentGuidance(booking),
      },
    });
  } catch (error) {
    next(error);
  }
};

// APPROVE CUSTOMER BOOKING
export const approveBooking = async (req, res, next) => {
  try {
    const trackingNumber = req.params.trackingNumber.trim().toUpperCase();

    const existingBooking = await Shipment.findOne({ trackingNumber });

    if (!existingBooking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    if (existingBooking.bookingStatus !== "pending_review") {
      return res.status(409).json({
        success: false,
        message: "This booking has already received a decision.",
        bookingStatus: existingBooking.bookingStatus,
      });
    }

    const now = new Date();

    const updatedBooking = await Shipment.findOneAndUpdate(
      {
        _id: existingBooking._id,
        bookingStatus: "pending_review",
      },
      {
        $set: {
          bookingStatus: "approved",
          status: "confirmed",
          bookingReview: {
            decidedBy: req.user.id,
            decidedAt: now,
            reason: "",
          },
        },
        $push: {
          trackingHistory: {
            status: "confirmed",
            description: "Booking approved by operations.",
            location: existingBooking.route?.origin
              ? `${existingBooking.route.origin.city}, ${existingBooking.route.origin.country}`
              : "",
            source: "admin",
            timestamp: now,
          },
        },
      },
      {
        new: true,
        runValidators: true,
      }
    )
      .populate("customer", "fullName email phone notificationPreferences")
      .populate("bookingReview.decidedBy", "fullName email");

    if (!updatedBooking) {
      return res.status(409).json({
        success: false,
        message: "Another operations user has already processed this booking.",
      });
    }

    const bookingData = updatedBooking.toObject();

    if (updatedBooking.customer) {
      await sendAutomaticNotification(
        updatedBooking.customer,
        `RIHLA booking approved — ${updatedBooking.trackingNumber}`,
        `Hello ${updatedBooking.customer.fullName},\n\nYour booking ${updatedBooking.trackingNumber} has been approved by RIHLA operations.\n\nService: ${updatedBooking.service}\nStatus: Confirmed\n\nTrack your shipment: ${process.env.CLIENT_URL}/track/${encodeURIComponent(updatedBooking.trackingNumber)}\n\nRIHLA Global Operations`,
        "shipmentConfirmed",
        {
          templateKey: "booking_confirmed",
          eventId: `booking-confirmed:${updatedBooking._id}`,
          shipment: updatedBooking._id,
          reference: updatedBooking.trackingNumber,
          actionUrl: `${process.env.CLIENT_URL}/track/${encodeURIComponent(updatedBooking.trackingNumber)}`,
          variables: {
            customerName: updatedBooking.customer.fullName,
            trackingNumber: updatedBooking.trackingNumber,
            service: updatedBooking.service,
          },
        }
      );
    }

    return res.status(200).json({
      success: true,
      message: "Booking approved successfully.",
      booking: {
        ...bookingData,
        nextAction: getShipmentGuidance(bookingData),
      },
    });
  } catch (error) {
    next(error);
  }
};

// REJECT CUSTOMER BOOKING
export const rejectBooking = async (req, res, next) => {
  try {
    const trackingNumber = req.params.trackingNumber.trim().toUpperCase();

    const reason =
      typeof req.body.reason === "string"
        ? req.body.reason.trim()
        : "";

    if (reason.length < 5) {
      return res.status(400).json({
        success: false,
        message: "Please provide a rejection reason of at least 5 characters.",
      });
    }

    if (reason.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "The rejection reason cannot exceed 1000 characters.",
      });
    }

    const existingBooking = await Shipment.findOne({ trackingNumber });

    if (!existingBooking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    if (existingBooking.bookingStatus !== "pending_review") {
      return res.status(409).json({
        success: false,
        message: "This booking has already received a decision.",
        bookingStatus: existingBooking.bookingStatus,
      });
    }

    const now = new Date();

    const updatedBooking = await Shipment.findOneAndUpdate(
      {
        _id: existingBooking._id,
        bookingStatus: "pending_review",
      },
      {
        $set: {
          bookingStatus: "rejected",
          bookingReview: {
            decidedBy: req.user.id,
            decidedAt: now,
            reason,
          },
        },
        $push: {
          trackingHistory: {
            status: "booking_rejected",
            description: `Booking rejected by operations: ${reason}`,
            location: existingBooking.route?.origin
              ? `${existingBooking.route.origin.city}, ${existingBooking.route.origin.country}`
              : "",
            source: "admin",
            timestamp: now,
          },
        },
      },
      {
        new: true,
        runValidators: true,
      }
    )
      .populate("customer", "fullName email phone notificationPreferences")
      .populate("bookingReview.decidedBy", "fullName email");

    if (!updatedBooking) {
      return res.status(409).json({
        success: false,
        message: "Another operations user has already processed this booking.",
      });
    }

    const bookingData = updatedBooking.toObject();

    return res.status(200).json({
      success: true,
      message: "Booking rejected successfully.",
      booking: {
        ...bookingData,
        nextAction: getShipmentGuidance(bookingData),
      },
    });
  } catch (error) {
    next(error);
  }
};
import express from "express";
import { authenticate, authorize, optionalAuthenticate } from "../middleware/authMiddleware.js";
import trackingEngine from "../services/trackingEngine.js";
import { getPlannedRoute } from "../services/plannedRoute.js";
import { getShipmentJourney } from "../services/shipmentJourneyService.js";

const router = express.Router();

// GET /api/tracking/:trackingNumber - Public tracking (no auth required)
router.get("/:trackingNumber", optionalAuthenticate, async (req, res, next) => {
  try {
    const trackingNumber = req.params.trackingNumber.trim().toUpperCase();
    
    // Find shipment by tracking number
    const Shipment = (await import("../models/Shipment.js")).default;
    const shipment = await Shipment.findOne({ trackingNumber })
      .select("trackingNumber status service shipmentType route trackingHistory estimatedDelivery")
      .lean();
    
    if (!shipment) {
      return res.status(404).json({ 
        success: false, 
        message: "Shipment not found" 
      });
    }

    // Filter only public events
    const publicEvents = (shipment.trackingHistory || [])
      .filter(event => event.visibility !== "internal" && event.visibility !== "restricted")
      .map(event => {
        const EVENT_LABELS = {
          shipment_registered: "Shipment registered",
          pickup_completed: "Package picked up",
          origin_facility_arrival: "Arrived at origin facility",
          facility_processed: "Processed at facility",
          facility_departure: "Departed facility",
          transit_hub_arrival: "Arrived at transit hub",
          international_dispatch: "International dispatch",
          destination_country_arrival: "Arrived in destination country",
          customs_processing: "Customs clearance in progress",
          customs_released: "Released by customs",
          destination_facility_arrival: "Arrived at destination facility",
          delivery_preparation: "Preparing for delivery",
          out_for_delivery: "Out for delivery",
          delivery_attempted: "Delivery attempted",
          delivered: "Delivered to recipient",
          exception_placed: "Shipment exception recorded",
          exception_resolved: "Shipment exception resolved",
          return_initiated: "Return initiated",
          returned_to_sender: "Returned to sender",
          shipment_confirmed: "Shipment confirmed",
          shipment_cancelled: "Shipment cancelled"
        };

        const EVENT_ICONS = {
          shipment_registered: "◉",
          pickup_completed: "▣",
          origin_facility_arrival: "⌂",
          facility_processed: "⚙",
          facility_departure: "➜",
          transit_hub_arrival: "◇",
          international_dispatch: "✈",
          destination_country_arrival: "◎",
          customs_processing: "▤",
          customs_released: "✓",
          destination_facility_arrival: "⌂",
          delivery_preparation: "▣",
          out_for_delivery: "🚚",
          delivery_attempted: "!",
          delivered: "✓",
          exception_placed: "!",
          exception_resolved: "✓",
          return_initiated: "↶",
          returned_to_sender: "↶"
        };

        return {
          id: event._id,
          status: event.status,
          eventCode: event.eventCode,
          title: event.title || EVENT_LABELS[event.eventCode] || event.status,
          description: event.description,
          location: event.location,
          mapDistrict: event.mapDistrict,
          routePlan: event.routePlan || null,
          routeStopSequence: event.routeStopSequence || null,
          timestamp: event.timestamp,
          icon: EVENT_ICONS[event.eventCode] || "●",
          source: event.source
        };
      })
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    // Get current location from latest event
    const latestEvent = publicEvents[publicEvents.length - 1];
    const plannedRoute = await getPlannedRoute(shipment);
    const journey = await getShipmentJourney(shipment);
    const currentStop = plannedRoute?.stops.find((stop) =>
      ["in_transit", "processing", "reached", "exception"].includes(stop.status)
    ) || [...(plannedRoute?.stops || [])].reverse().find((stop) => stop.status === "completed");
    const currentLocation = currentStop ? {
      name: currentStop.name,
      city: currentStop.city,
      state: currentStop.state,
      country: currentStop.country,
      coordinates: currentStop.coordinates,
      routeStopSequence: currentStop.sequence,
      status: currentStop.status,
    } : latestEvent ? {
      city: latestEvent.mapDistrict || latestEvent.location?.split(",")[0],
      country: latestEvent.location?.split(",")[1]?.trim()
    } : null;

    res.json({
      success: true,
      tracking: {
        trackingNumber: shipment.trackingNumber,
        status: shipment.status,
        estimatedDelivery: shipment.estimatedDelivery,
        origin: shipment.route?.origin,
        destination: shipment.route?.destination,
        currentLocation,
        stops: plannedRoute?.stops || [],
        route: plannedRoute,
        journey,
        events: journey ? [] : publicEvents
      }
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/tracking/shipment/:shipmentId - Internal tracking (authenticated)
router.get("/shipment/:shipmentId", authenticate, async (req, res, next) => {
  try {
    const trackingEngine = (await import("../services/trackingEngine.js")).default;
    const timeline = await trackingEngine.getInternalTimeline(req.params.shipmentId);
    res.json({ success: true, timeline });
  } catch (error) {
    next(error);
  }
});

// GET /api/tracking/shipment/:shipmentId/summary - Shipment summary
router.get("/shipment/:shipmentId/summary", authenticate, async (req, res, next) => {
  try {
    const trackingEngine = (await import("../services/trackingEngine.js")).default;
    const summary = await trackingEngine.getShipmentSummary(req.params.shipmentId);
    res.json({ success: true, summary });
  } catch (error) {
    next(error);
  }
});

// GET /api/tracking/search - Search shipments (staff/admin)
router.get("/search", authenticate, authorize("staff", "admin"), async (req, res, next) => {
  try {
    const trackingEngine = (await import("../services/trackingEngine.js")).default;
    const { trackingNumber, status, customer, dateFrom, dateTo, page = 1, limit = 20, sort = "-createdAt" } = req.query;
    
    const criteria = {};
    if (trackingNumber) criteria.trackingNumber = trackingNumber;
    if (status) criteria.status = status;
    if (customer) criteria.customer = customer;
    if (dateFrom || dateTo) {
      criteria.dateFrom = dateFrom;
      criteria.dateTo = dateTo;
    }
    
    const result = await trackingEngine.searchShipments(criteria, {
      page: parseInt(page),
      limit: parseInt(limit),
      sort
    });
    
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

// GET /api/tracking/stats - Tracking statistics (staff/admin)
router.get("/stats", authenticate, authorize("staff", "admin"), async (req, res, next) => {
  try {
    const trackingEngine = (await import("../services/trackingEngine.js")).default;
    const { dateFrom, dateTo } = req.query;
    const stats = await trackingEngine.getTrackingStats(dateFrom, dateTo);
    res.json({ success: true, stats });
  } catch (error) {
    next(error);
  }
});

export default router;
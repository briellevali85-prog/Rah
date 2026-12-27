import Shipment from "../models/Shipment.js";
import ShipmentMovement from "../models/ShipmentMovement.js";
import RoutePlan from "../models/RoutePlan.js";

/**
 * RIHLA Tracking Engine
 * Converts verified operational events into customer-visible shipment timeline
 */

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

class TrackingEngine {
  /**
   * Get public tracking timeline for a shipment
   */
  async getPublicTimeline(shipmentId) {
    const shipment = await Shipment.findById(shipmentId)
      .select("trackingNumber status route trackingHistory estimatedDelivery")
      .lean();

    if (!shipment) {
      throw new Error("Shipment not found");
    }

    // Filter only public events
    const publicEvents = (shipment.trackingHistory || [])
      .filter(event => event.visibility !== "internal" && event.visibility !== "restricted")
      .map(event => this.formatEvent(event))
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    // Get route plan for additional context
    const routePlan = await RoutePlan.findOne({ shipment: shipmentId })
      .select("legs status currentLegIndex")
      .lean();

    return {
      trackingNumber: shipment.trackingNumber,
      status: shipment.status,
      estimatedDelivery: shipment.estimatedDelivery,
      route: shipment.route,
      events: publicEvents,
      routePlan: routePlan ? this.formatRoutePlan(routePlan) : null,
      currentLocation: this.getCurrentLocation(shipment, publicEvents)
    };
  }

  /**
   * Get internal tracking timeline (for operations staff)
   */
  async getInternalTimeline(shipmentId) {
    const shipment = await Shipment.findById(shipmentId)
      .select("trackingNumber status route trackingHistory estimatedDelivery")
      .lean();

    if (!shipment) {
      throw new Error("Shipment not found");
    }

    // Include all events (public + internal)
    const allEvents = (shipment.trackingHistory || [])
      .map(event => this.formatEvent(event, true))
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    // Get movements for additional detail
    const movements = await ShipmentMovement.find({ shipment: shipmentId })
      .sort({ createdAt: -1 })
      .populate("recordedBy", "fullName email role")
      .lean();

    // Get route plan
    const routePlan = await RoutePlan.findOne({ shipment: shipmentId })
      .populate("legs.transportConnection")
      .lean();

    return {
      trackingNumber: shipment.trackingNumber,
      status: shipment.status,
      estimatedDelivery: shipment.estimatedDelivery,
      route: shipment.route,
      events: allEvents,
      movements: movements.map(m => this.formatMovement(m)),
      routePlan: routePlan ? this.formatRoutePlan(routePlan) : null,
      currentLocation: this.getCurrentLocation(shipment, allEvents)
    };
  }

  /**
   * Format a tracking event for output
   */
  formatEvent(event, includeInternal = false) {
    const formatted = {
      id: event._id,
      status: event.status,
      eventCode: event.eventCode,
      title: event.title || EVENT_LABELS[event.eventCode] || event.status,
      description: event.description,
      location: event.location,
      mapDistrict: event.mapDistrict,
      timestamp: event.timestamp,
      icon: EVENT_ICONS[event.eventCode] || "●",
      source: event.source,
      visibility: event.visibility,
      routePlan: event.routePlan || null,
      routeStopSequence: event.routeStopSequence || null,
    };

    if (includeInternal) {
      formatted.createdBy = event.createdBy;
      formatted.recordedByRole = event.recordedByRole;
    }

    return formatted;
  }

  /**
   * Format a movement record for output
   */
  formatMovement(movement) {
    return {
      id: movement._id,
      type: movement.type,
      status: movement.status,
      hub: movement.hub,
      location: movement.location,
      coordinates: movement.coordinates,
      transportMode: movement.transportMode,
      transportProvider: movement.transportProvider,
      trackingReference: movement.trackingReference,
      cargoDetails: movement.cargoDetails,
      customsDetails: movement.customsDetails,
      deliveryDetails: movement.deliveryDetails,
      exceptionDetails: movement.exceptionDetails,
      scheduledAt: movement.scheduledAt,
      startedAt: movement.startedAt,
      completedAt: movement.completedAt,
      recordedBy: movement.recordedBy,
      recordedByRole: movement.recordedByRole,
      source: movement.source,
      visibility: movement.visibility,
      proof: movement.proof,
      proofType: movement.proofType,
      notes: movement.notes,
      internalNotes: movement.internalNotes,
      createdAt: movement.createdAt,
      updatedAt: movement.updatedAt
    };
  }

  /**
   * Format route plan for output
   */
  formatRoutePlan(routePlan) {
    return {
      id: routePlan._id,
      status: routePlan.status,
      originHub: routePlan.originHub,
      destinationHub: routePlan.destinationHub,
      currentLegIndex: routePlan.currentLegIndex,
      totalEstimatedTransitHours: routePlan.totalEstimatedTransitHours,
      totalActualTransitHours: routePlan.totalActualTransitHours,
      estimatedDeparture: routePlan.estimatedDeparture,
      estimatedArrival: routePlan.estimatedArrival,
      actualDeparture: routePlan.actualDeparture,
      actualArrival: routePlan.actualArrival,
      legs: routePlan.legs.map((leg, index) => ({
        sequence: leg.sequence || index + 1,
        fromHub: leg.fromHub,
        toHub: leg.toHub,
        transportMode: leg.transportMode,
        transportProvider: leg.transportProvider,
        status: leg.status,
        estimatedDeparture: leg.estimatedDeparture,
        actualDeparture: leg.actualDeparture,
        estimatedArrival: leg.estimatedArrival,
        actualArrival: leg.actualArrival,
        estimatedTransitHours: leg.estimatedTransitHours,
        actualTransitHours: leg.actualTransitHours,
        transportProvider: leg.transportProvider,
        trackingReference: leg.trackingReference,
        customsStatus: leg.customsStatus,
        delayReason: leg.delayReason,
        isCurrent: index === routePlan.currentLegIndex
      }))
    };
  }

  /**
   * Get current location from latest event
   */
  getCurrentLocation(shipment, events) {
    if (!events || events.length === 0) {
      return {
        city: shipment.route?.origin?.city,
        country: shipment.route?.origin?.country,
        hubCode: null
      };
    }

    const latestEvent = events[events.length - 1];
    return {
      city: latestEvent.mapDistrict || latestEvent.location?.split(",")[0] || shipment.route?.origin?.city,
      country: shipment.route?.destination?.country || shipment.route?.origin?.country,
      hubCode: null // Would need to map from event
    };
  }

  /**
   * Get shipment summary for dashboard/list views
   */
  async getShipmentSummary(shipmentId) {
    const shipment = await Shipment.findById(shipmentId)
      .select("trackingNumber status route estimatedDelivery trackingHistory")
      .lean();

    if (!shipment) {
      throw new Error("Shipment not found");
    }

    const latestEvent = shipment.trackingHistory
      ? shipment.trackingHistory
          .filter(e => e.visibility !== "internal" && e.visibility !== "restricted")
          .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))[0]
      : null;

    return {
      trackingNumber: shipment.trackingNumber,
      status: shipment.status,
      estimatedDelivery: shipment.estimatedDelivery,
      origin: shipment.route?.origin,
      destination: shipment.route?.destination,
      latestEvent: latestEvent ? this.formatEvent(latestEvent) : null,
      eventCount: shipment.trackingHistory?.length || 0
    };
  }

  /**
   * Search shipments by tracking number or criteria
   */
  async searchShipments(criteria, options = {}) {
    const { page = 1, limit = 20, sort = "-createdAt" } = options;
    
    const query = {};
    if (criteria.trackingNumber) {
      query.trackingNumber = { $regex: criteria.trackingNumber, $options: "i" };
    }
    if (criteria.status) {
      query.status = criteria.status;
    }
    if (criteria.customer) {
      query.customer = criteria.customer;
    }
    if (criteria.dateFrom || criteria.dateTo) {
      query.createdAt = {};
      if (criteria.dateFrom) query.createdAt.$gte = new Date(criteria.dateFrom);
      if (criteria.dateTo) query.createdAt.$lte = new Date(criteria.dateTo);
    }

    const [shipments, total] = await Promise.all([
      Shipment.find(query)
        .select("trackingNumber status route estimatedDelivery createdAt")
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Shipment.countDocuments(query)
    ]);

    return {
      shipments: shipments.map(s => ({
        trackingNumber: s.trackingNumber,
        status: s.status,
        origin: s.route?.origin,
        destination: s.route?.destination,
        estimatedDelivery: s.estimatedDelivery,
        createdAt: s.createdAt
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    };
  }

  /**
   * Get tracking statistics
   */
  async getTrackingStats(dateFrom, dateTo) {
    const match = {};
    if (dateFrom || dateTo) {
      match.createdAt = {};
      if (dateFrom) match.createdAt.$gte = new Date(dateFrom);
      if (dateTo) match.createdAt.$lte = new Date(dateTo);
    }

    const stats = await Shipment.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 }
        }
      }
    ]);

    const statusCounts = {};
    for (const stat of stats) {
      statusCounts[stat._id] = stat.count;
    }

    // Get event counts
    const eventStats = await Shipment.aggregate([
      { $match: match },
      { $unwind: "$trackingHistory" },
      { $match: { "trackingHistory.visibility": { $ne: "internal" } } },
      {
        $group: {
          _id: "$trackingHistory.eventCode",
          count: { $sum: 1 }
        }
      }
    ]);

    const eventCounts = {};
    for (const stat of eventStats) {
      eventCounts[stat._id] = stat.count;
    }

    return {
      statusCounts,
      eventCounts,
      totalShipments: Object.values(statusCounts).reduce((a, b) => a + b, 0)
    };
  }
}

export default new TrackingEngine();
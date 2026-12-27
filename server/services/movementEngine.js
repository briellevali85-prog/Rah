import Shipment from "../models/Shipment.js";
import ShipmentMovement from "../models/ShipmentMovement.js";
import RoutePlan from "../models/RoutePlan.js";
import Hub from "../models/Hub.js";
import { applyRouteProgress } from "./routeProgressService.js";

/**
 * RIHLA Movement Engine
 * Records and manages shipment movements through the network
 */

const MOVEMENT_TYPE_TO_EVENT_CODE = {
  collection: "pickup_completed",
  hub_arrival: "origin_facility_arrival",
  hub_departure: "facility_departure",
  transit_arrival: "transit_hub_arrival",
  transit_departure: "transit_hub_arrival",
  customs_processing: "customs_processing",
  customs_released: "customs_released",
  customs_held: "customs_processing",
  delivery_attempt: "delivery_attempted",
  delivery_completed: "delivered",
  delivery_failed: "delivery_attempted",
  exception: "exception_placed",
  hold_placed: "exception_placed",
  hold_resolved: "exception_resolved",
  return_initiated: "return_initiated",
  return_completed: "returned_to_sender"
};

const MOVEMENT_TYPE_TO_SHIPMENT_STATUS = {
  collection: "picked_up",
  hub_arrival: "in_transit",
  hub_departure: "in_transit",
  transit_arrival: "in_transit",
  transit_departure: "in_transit",
  customs_processing: "customs_clearance",
  customs_released: "in_transit",
  customs_held: "customs_clearance",
  delivery_attempt: "out_for_delivery",
  delivery_completed: "delivered",
  delivery_failed: "failed_delivery",
  exception: "on_hold",
  hold_placed: "on_hold",
  hold_resolved: "in_transit",
  return_initiated: "on_hold",
  return_completed: "returned_to_sender"
};

class MovementEngine {
  /**
   * Record a shipment movement
   */
  async recordMovement(params) {
    const {
      shipmentId,
      routePlanId,
      legIndex,
      type,
      hub,
      location,
      coordinates,
      transportMode,
      transportProvider,
      trackingReference,
      cargoDetails,
      customsDetails,
      deliveryDetails,
      exceptionDetails,
      scheduledAt,
      recordedBy,
      recordedByRole = "staff",
      source = "manual",
      visibility = "public",
      proof,
      proofType,
      notes,
      internalNotes
    } = params;

    // Validate shipment exists
    const shipment = await Shipment.findById(shipmentId);
    if (!shipment) {
      throw new Error("Shipment not found");
    }

    // Validate route plan if provided
    let routePlan = null;
    if (routePlanId) {
      routePlan = await RoutePlan.findById(routePlanId);
      if (!routePlan) {
        throw new Error("Route plan not found");
      }
    }

    // Validate hub if provided
    let hubInfo = null;
    if (hub?.code) {
      const hubDoc = await Hub.findOne({ code: hub.code.toUpperCase() });
      if (hubDoc) {
        hubInfo = {
          code: hubDoc.code,
          name: hubDoc.name,
          city: hubDoc.city,
          country: hubDoc.country
        };
      }
    }

    // Create movement record
    const movement = new ShipmentMovement({
      shipment: shipmentId,
      routePlan: routePlanId,
      legIndex: legIndex || 0,
      type,
      status: "completed",
      hub: hubInfo || hub,
      location: location || (hubInfo ? `${hubInfo.city}, ${hubInfo.country}` : ""),
      coordinates,
      transportMode,
      transportProvider,
      trackingReference,
      cargoDetails,
      customsDetails,
      deliveryDetails,
      exceptionDetails,
      scheduledAt: scheduledAt || new Date(),
      startedAt: new Date(),
      completedAt: new Date(),
      recordedBy,
      recordedByRole,
      source,
      visibility: visibility || "public",
      proof,
      proofType,
      notes,
      internalNotes
    });

    await movement.save();

    // Update shipment status based on movement type
    await this.updateShipmentStatus(shipmentId, type, movement);

    // Update route plan leg status if applicable
    if (routePlan && typeof legIndex === "number") {
      await this.updateRoutePlanLeg(routePlan._id, legIndex, type, movement);
    }

    // Add tracking event to shipment history
    await this.addTrackingEvent(shipmentId, type, movement);

    return movement;
  }

  /**
   * Update shipment status based on movement type
   */
  async updateShipmentStatus(shipmentId, movementType, movement) {
    const newStatus = MOVEMENT_TYPE_TO_SHIPMENT_STATUS[movement.type];
    if (!newStatus) return;

    const shipment = await Shipment.findById(shipmentId);
    if (!shipment) return;

    // Don't override delivered or cancelled status
    if (["delivered", "cancelled", "returned_to_sender"].includes(shipment.status)) {
      return;
    }

    // Don't downgrade status (e.g., don't go from in_transit back to picked_up)
    const statusOrder = [
      "pending",
      "confirmed",
      "picked_up",
      "in_transit",
      "customs_clearance",
      "out_for_delivery",
      "delivered",
      "failed_delivery",
      "on_hold",
      "cancelled"
    ];

    const currentIndex = statusOrder.indexOf(shipment.status);
    const newIndex = statusOrder.indexOf(newStatus);

    if (newIndex >= currentIndex || newStatus === "on_hold" || newStatus === "failed_delivery") {
      shipment.status = newStatus;
      await shipment.save();
    }
  }

  /**
   * Update route plan leg status based on movement
   */
  async updateRoutePlanLeg(routePlanId, legIndex, movementType, movement) {
    const routePlan = await RoutePlan.findById(routePlanId);
    if (!routePlan || legIndex < 0 || legIndex >= routePlan.legs.length) return;

    const leg = routePlan.legs[legIndex];
    const now = new Date();

    switch (movementType) {
      case "hub_arrival":
        leg.status = "arrived";
        leg.actualArrival = movement.completedAt || new Date();
        break;
      case "hub_departure":
        leg.status = "dispatched";
        leg.actualDeparture = movement.completedAt || new Date();
        break;
      case "transit_arrival":
        leg.status = "arrived";
        leg.actualArrival = movement.completedAt || new Date();
        break;
      case "transit_departure":
        leg.status = "dispatched";
        leg.actualDeparture = movement.completedAt || new Date();
        break;
      case "customs_released":
        leg.customsStatus = "released";
        break;
      case "customs_held":
        leg.customsStatus = "held";
        break;
      case "delivery_completed":
        leg.status = "completed";
        break;
      case "delivery_failed":
        leg.status = "delayed";
        leg.delayReason = movement.exceptionDetails?.description;
        break;
    }

    // Update actual transit hours if we have both departure and arrival
    if (leg.actualDeparture && leg.actualArrival) {
      leg.actualTransitHours = (leg.actualArrival - leg.actualDeparture) / (1000 * 60 * 60);
    }

    // Update route plan overall status
    const allCompleted = routePlan.legs.every(l => l.status === "completed");
    const anyInProgress = routePlan.legs.some(l => 
      ["dispatched", "in_transit", "arrived", "ready_for_dispatch"].includes(l.status)
    );

    if (routePlan.legs.every(l => l.status === "completed")) {
      routePlan.status = "completed";
      routePlan.actualArrival = new Date();
    } else if (routePlan.legs.some(l => ["dispatched", "in_transit", "arrived", "ready_for_dispatch"].includes(l.status))) {
      routePlan.status = "in_progress";
      if (!routePlan.actualDeparture) {
        routePlan.actualDeparture = new Date();
      }
    }

    // Update totals
    routePlan.totalActualTransitHours = routePlan.legs
      .filter(l => l.actualTransitHours)
      .reduce((sum, l) => sum + l.actualTransitHours, 0);

    await routePlan.save();
  }

  /**
   * Add tracking event to shipment history
   */
  async addTrackingEvent(shipmentId, movementType, movement) {
    const eventCode = MOVEMENT_TYPE_TO_EVENT_CODE[movementType];
    if (!eventCode) return;

    const titles = {
      collection: "Shipment collected",
      hub_arrival: "Arrived at facility",
      hub_departure: "Departed facility",
      transit_arrival: "Arrived at transit hub",
      transit_departure: "Departed transit hub",
      customs_processing: "Customs processing started",
      customs_released: "Released from customs",
      customs_held: "Customs hold placed",
      delivery_attempt: "Delivery attempted",
      delivery_completed: "Delivered",
      delivery_failed: "Delivery attempt failed",
      exception: "Exception recorded",
      hold_placed: "Hold placed",
      hold_resolved: "Hold resolved",
      return_initiated: "Return initiated",
      return_completed: "Returned to sender"
    };

    const descriptions = {
      collection: `Shipment collected from ${movement.location || "sender location"}`,
      hub_arrival: `Shipment arrived at ${movement.hub?.name || movement.hub?.code || "facility"}`,
      hub_departure: `Shipment departed from ${movement.hub?.name || movement.hub?.code || "facility"}`,
      transit_arrival: `Shipment arrived at transit hub ${movement.hub?.name || movement.hub?.code}`,
      transit_departure: `Shipment departed transit hub ${movement.hub?.name || movement.hub?.code}`,
      customs_processing: `Customs processing started at ${movement.hub?.name || movement.hub?.code || "facility"}`,
      customs_released: `Customs clearance completed at ${movement.hub?.name || movement.hub?.code || "facility"}`,
      customs_held: `Customs hold placed at ${movement.hub?.name || movement.hub?.code || "facility"}`,
      delivery_attempt: `Delivery attempted at ${movement.location}`,
      delivery_completed: `Shipment delivered to ${movement.deliveryDetails?.recipientName || "recipient"}`,
      delivery_failed: `Delivery failed: ${movement.deliveryDetails?.failureReason || "unknown reason"}`,
      exception: `Exception: ${movement.exceptionDetails?.description || "Unknown issue"}`,
      hold_placed: `Hold placed: ${movement.exceptionDetails?.description || "Unknown reason"}`,
      hold_resolved: `Hold resolved: ${movement.exceptionDetails?.resolution || "Resolved"}`,
      return_initiated: "Return initiated",
      return_completed: "Shipment returned to sender"
    };

    const routePlanId = movement.routePlan || null;
    let routeStopSequence = null;
    if (routePlanId && movement.hub?.code) {
      const routePlan = await RoutePlan.findById(routePlanId).lean();
      routeStopSequence = routePlan?.stops.find((stop) => stop.locationCode === movement.hub.code)?.sequence || null;
    }
    if (routePlanId && routeStopSequence) {
      const shipment = await Shipment.findById(shipmentId);
      if (shipment) {
        await applyRouteProgress({
          shipment,
          routePlanId,
          routeStopSequence,
          eventCode,
          title: titles[movementType] || "Shipment update",
          description: descriptions[movementType] || "Shipment status updated",
        });
      }
    }

    const event = {
      status: MOVEMENT_TYPE_TO_SHIPMENT_STATUS[movementType] || "in_transit",
      eventCode,
      title: titles[movementType] || "Shipment update",
      description: descriptions[movementType] || "Shipment status updated",
      location: movement.location || "",
      mapDistrict: movement.hub?.city || "",
      source: movement.source === "carrier" ? "carrier" : movement.recordedByRole === "system" ? "system" : "staff",
      createdBy: movement.recordedBy,
      routePlan: routePlanId,
      routeStopSequence,
      timestamp: movement.completedAt || new Date()
    };

    await Shipment.findByIdAndUpdate(
      movement.shipment,
      { $push: { trackingHistory: event } }
    );
  }

  /**
   * Record collection
   */
  async recordCollection(params) {
    return this.recordMovement({
      ...params,
      type: "collection",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record hub arrival
   */
  async recordHubArrival(params) {
    return this.recordMovement({
      ...params,
      type: "hub_arrival",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record hub departure
   */
  async recordHubDeparture(params) {
    return this.recordMovement({
      ...params,
      type: "hub_departure",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record transit arrival
   */
  async recordTransitArrival(params) {
    return this.recordMovement({
      ...params,
      type: "transit_arrival",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record transit departure
   */
  async recordTransitDeparture(params) {
    return this.recordMovement({
      ...params,
      type: "transit_departure",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record customs processing
   */
  async recordCustomsProcessing(params) {
    return this.recordMovement({
      ...params,
      type: "customs_processing",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record customs released
   */
  async recordCustomsReleased(params) {
    return this.recordMovement({
      ...params,
      type: "customs_released",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record customs held
   */
  async recordCustomsHeld(params) {
    return this.recordMovement({
      ...params,
      type: "customs_held",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record delivery attempt
   */
  async recordDeliveryAttempt(params) {
    return this.recordMovement({
      ...params,
      type: "delivery_attempt",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record delivery completed
   */
  async recordDeliveryCompleted(params) {
    return this.recordMovement({
      ...params,
      type: "delivery_completed",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record delivery failed
   */
  async recordDeliveryFailed(params) {
    return this.recordMovement({
      ...params,
      type: "delivery_failed",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record exception
   */
  async recordException(params) {
    return this.recordMovement({
      ...params,
      type: "exception",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record hold placed
   */
  async recordHoldPlaced(params) {
    return this.recordMovement({
      ...params,
      type: "hold_placed",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Record hold resolved
   */
  async recordHoldResolved(params) {
    return this.recordMovement({
      ...params,
      type: "hold_resolved",
      scheduledAt: params.scheduledAt || new Date()
    });
  }

  /**
   * Get movements for a shipment
   */
  async getMovements(shipmentId, options = {}) {
    const { type, status, limit = 100, skip = 0 } = options;
    
    const query = { shipment: shipmentId };
    if (type) query.type = type;
    if (status) query.status = status;

    return ShipmentMovement.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("recordedBy", "fullName email role")
      .lean();
  }

  /**
   * Get movements for a hub
   */
  async getHubMovements(hubCode, options = {}) {
    const { type, status, dateFrom, dateTo, limit = 100, skip = 0 } = options;
    
    const query = { "hub.code": hubCode.toUpperCase() };
    if (type) query.type = type;
    if (status) query.status = status;
    if (dateFrom || dateTo) {
      query.createdAt = {};
      if (dateFrom) query.createdAt.$gte = new Date(dateFrom);
      if (dateTo) query.createdAt.$lte = new Date(dateTo);
    }

    return ShipmentMovement.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("shipment", "trackingNumber service status")
      .populate("recordedBy", "fullName email role")
      .lean();
  }

  /**
   * Get pending movements for a shipment
   */
  async getPendingMovements(shipmentId) {
    return ShipmentMovement.find({
      shipment: shipmentId,
      status: { $in: ["pending", "in_progress"] }
    }).sort({ scheduledAt: 1 }).lean();
  }
}

export default new MovementEngine();
import RoutePlan from "../models/RoutePlan.js";
import CustomsRecord from "../models/CustomsRecord.js";
import { publicRouteSegments, publicRouteStops } from "./routeProgressService.js";

const findSaved = (shipment) =>
  RoutePlan.findOne({
    shipment: shipment._id,
    isActive: { $ne: false },
    status: { $in: ["confirmed", "in_progress", "completed"] }
  }).sort({ confirmedAt: -1 }).lean();

const applyShipmentStatus = (plan, shipment) => {
  if (shipment.status !== "on_hold") return;
  const activeStop = [...plan.stops].reverse().find((stop) =>
    ["processing", "reached", "in_transit"].includes(stop.status)
  );
  if (activeStop) {
    activeStop.status = "exception";
    activeStop.latestEvent = shipment.activeHold?.description || "Shipment temporarily on hold.";
  }
};

// The stops a shipment passes through, safe to show to customers.
export async function getPlannedStops(shipment) {
  try {
    const plan = await findSaved(shipment);
    if (!plan) return [];
    const fullPlan = await RoutePlan.findById(plan._id).populate("stops.location").lean();
    const records = await CustomsRecord.find({ routePlan: plan._id }).lean();
    const bySequence = new Map(records.map((record) => [record.stopSequence, record]));
    fullPlan.stops = fullPlan.stops.map((stop) => ({
      ...stop,
      customsRecord: bySequence.get(stop.sequence) || null,
    }));
    applyShipmentStatus(fullPlan, shipment);
    return publicRouteStops(fullPlan);
  } catch (error) {
    console.error(`No planned route for ${shipment.trackingNumber}:`, error.message);
    return [];
  }
}

export async function getPlannedRoute(shipment) {
  try {
    const plan = await findSaved(shipment);
    if (!plan) return null;
    const fullPlan = await RoutePlan.findById(plan._id).populate("stops.location").lean();
    const records = await CustomsRecord.find({ routePlan: plan._id }).lean();
    const bySequence = new Map(records.map((record) => [record.stopSequence, record]));
    fullPlan.stops = fullPlan.stops.map((stop) => ({
      ...stop,
      customsRecord: bySequence.get(stop.sequence) || null,
    }));
    applyShipmentStatus(fullPlan, shipment);
    const route = {
      id: String(fullPlan._id),
      version: fullPlan.version,
      status: fullPlan.status,
      stops: publicRouteStops(fullPlan),
      segments: publicRouteSegments(fullPlan),
    };
    if (shipment.status === "on_hold") {
      const current = [...route.segments].reverse().find((segment) =>
        ["in_transit", "dispatched", "arrived"].includes(segment.status)
      );
      if (current) current.status = "on_hold";
    }
    return route;
  } catch (error) {
    console.error(`No planned route for ${shipment.trackingNumber}:`, error.message);
    return null;
  }
}
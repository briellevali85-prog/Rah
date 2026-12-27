import RoutePlan from "../models/RoutePlan.js";
import { applyRouteProgress } from "./routeProgressService.js";

export async function getCurrentRouteStop(shipment) {
  const routePlan = await RoutePlan.findOne({
    shipment: shipment._id,
    isActive: { $ne: false },
    status: { $in: ["confirmed", "in_progress", "completed", "on_hold"] },
  }).sort({ confirmedAt: -1 });
  if (!routePlan) return null;
  const latestArrivalSequence = [...(shipment.trackingHistory || [])]
    .reverse()
    .find((event) =>
      String(event.routePlan || "") === String(routePlan._id)
      && [
        "origin_facility_arrival",
        "transit_hub_arrival",
        "destination_country_arrival",
        "destination_facility_arrival",
        "customs_processing",
      ].includes(event.eventCode)
    )?.routeStopSequence;
  const activeStop = routePlan.stops.find((item) =>
    ["in_transit", "processing", "reached", "exception"].includes(item.status)
  ) || null;
  const arrivalStop = latestArrivalSequence
    ? routePlan.stops.find((item) => item.sequence === Number(latestArrivalSequence))
    : null;
  const latestSequence = [...(shipment.trackingHistory || [])]
    .reverse()
    .find((event) => String(event.routePlan || "") === String(routePlan._id))?.routeStopSequence;
  const latestStop = latestSequence
    ? routePlan.stops.find((item) => item.sequence === Number(latestSequence))
    : null;
  const stop = activeStop
    || arrivalStop
    || latestStop
    || [...routePlan.stops].reverse().find((item) => item.status === "completed");
  return { routePlan, stop };
}

export async function appendRouteTimelineEvent(shipment, {
  routePlanId,
  routeStopSequence,
  eventCode,
  title,
  description,
  source = "admin",
  createdBy = null,
  location = "",
  mapDistrict = "",
}) {
  const progress = await applyRouteProgress({
    shipment,
    routePlanId,
    routeStopSequence,
    eventCode,
    title,
    description,
  });
  shipment.trackingHistory.push({
    status: shipment.status,
    eventCode,
    title,
    description,
    location,
    mapDistrict,
    source,
    createdBy,
    routePlan: progress.routePlan?._id || routePlanId || null,
    routeStopSequence: progress.stop?.sequence || routeStopSequence || null,
    timestamp: new Date(),
  });
  return progress;
}

export async function setCurrentRouteHold(shipment, {
  active,
  title,
  description,
  actor,
  routePlanId = null,
  routeStopSequence = null,
}) {
  const current = await getCurrentRouteStop(shipment);
  if (!current?.routePlan || !current.stop) return null;
  const routePlan = current.routePlan;
  const stop = current.stop;
  const holdEvents = [...(shipment.trackingHistory || [])].filter(
    (event) => event.eventCode === "exception_placed"
      && String(event.routePlan || "") === String(routePlan._id)
  );
  const latestHoldSequence = holdEvents.at(-1)?.routeStopSequence;
  const heldSequence = routeStopSequence || latestHoldSequence;
  const heldStop = !active && heldSequence
    ? routePlan.stops.find((item) => item.sequence === Number(heldSequence))
    : null;
  const targetStop = heldStop || stop;
  if (!targetStop.previousStatus || targetStop.previousStatus === "exception") {
    targetStop.previousStatus = targetStop.completedAt || targetStop.status === "completed"
      ? "completed"
      : targetStop.reachedAt || targetStop.status === "processing"
        ? "reached"
        : "processing";
  }
  targetStop.status = active ? "exception" : targetStop.previousStatus;
  if (!active && targetStop.status === "exception") targetStop.status = targetStop.completedAt ? "completed" : "reached";
  targetStop.latestEvent = `${title}: ${description}`.slice(0, 500);
  if (!active) targetStop.previousStatus = undefined;

  const incomingLeg = routePlan.legs.find((leg) => leg.sequence === Math.max(1, targetStop.sequence - 1));
  const outgoingLeg = routePlan.legs.find((leg) => leg.sequence === targetStop.sequence);
  const affectedLeg = outgoingLeg?.status === "in_transit" ? outgoingLeg : incomingLeg;
  if (affectedLeg) {
    if (active) {
      affectedLeg.previousStatus = affectedLeg.status;
      affectedLeg.status = "on_hold";
    } else {
      affectedLeg.status = affectedLeg.previousStatus || "arrived";
      affectedLeg.previousStatus = undefined;
    }
  }
  routePlan.updatedBy = actor;
  await routePlan.save();
  return { routePlan, stop: targetStop };
}

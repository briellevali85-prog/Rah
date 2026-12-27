import RoutePlan from "../models/RoutePlan.js";

const arrivalEvents = new Set([
  "origin_facility_arrival",
  "transit_hub_arrival",
  "destination_country_arrival",
  "destination_facility_arrival",
]);
const processingEvents = new Set(["customs_processing"]);
const completionEvents = new Set([
  "facility_departure",
  "international_dispatch",
  "delivered",
]);

export function applyPublicStopProgress(stop, eventCode, timestamp = new Date()) {
  if (arrivalEvents.has(eventCode)) {
    stop.status = "reached";
    stop.reachedAt ||= timestamp;
  } else if (processingEvents.has(eventCode)) {
    stop.status = "processing";
    stop.reachedAt ||= timestamp;
  } else if (eventCode === "customs_released") {
    stop.status = "reached";
    stop.reachedAt ||= timestamp;
  } else if (completionEvents.has(eventCode)) {
    stop.status = "completed";
    stop.reachedAt ||= timestamp;
    stop.completedAt ||= timestamp;
  } else if (eventCode === "shipment_cancelled" || eventCode === "exception_placed") {
    stop.status = "exception";
  }
  return stop;
}

export async function applyRouteProgress({
  shipment,
  routePlanId,
  routeStopSequence,
  eventCode,
  title,
  description,
  timestamp = new Date(),
}) {
  if (!routePlanId || !routeStopSequence) return { routePlan: null, stop: null };

  const routePlan = await RoutePlan.findOne({
    _id: routePlanId,
    shipment: shipment._id,
    isActive: { $ne: false },
    status: { $in: ["confirmed", "in_progress", "completed"] },
  });
  if (!routePlan) {
    throw Object.assign(new Error("Select a confirmed active route before publishing this stop."), { status: 409 });
  }

  const stop = routePlan.stops.find((item) => item.sequence === Number(routeStopSequence));
  if (!stop) {
    throw Object.assign(new Error("The selected route stop does not belong to this route."), { status: 400 });
  }
  if (arrivalEvents.has(eventCode)) {
    for (const priorStop of routePlan.stops) {
      if (priorStop.sequence >= stop.sequence || ["completed", "skipped"].includes(priorStop.status)) continue;
      priorStop.status = "completed";
      priorStop.previousStatus = undefined;
      priorStop.reachedAt ||= timestamp;
      priorStop.completedAt ||= timestamp;
    }
  }

  stop.latestEvent = `${title}: ${description}`.slice(0, 500);
  applyPublicStopProgress(stop, eventCode, timestamp);

  const legIndex = Math.max(0, stop.sequence - 2);
  const leg = routePlan.legs[legIndex];
  if (arrivalEvents.has(eventCode) && leg) {
    leg.status = "arrived";
    leg.actualArrival = timestamp;
  }
  const outgoingLeg = routePlan.legs[stop.sequence - 1];
  if (completionEvents.has(eventCode) && outgoingLeg) {
    outgoingLeg.status = eventCode === "delivered" ? "completed" : "in_transit";
    outgoingLeg.actualDeparture = timestamp;
  }
  if (eventCode === "delivered") {
    routePlan.status = "completed";
    routePlan.currentLegIndex = Math.max(routePlan.legs.length - 1, 0);
  } else if (routePlan.status === "confirmed") {
    routePlan.status = "in_progress";
  }
  await routePlan.save();
  return { routePlan, stop };
}

export function publicRouteStops(plan) {
  return [...(plan?.stops || [])]
    .sort((left, right) => left.sequence - right.sequence)
    .filter((stop) => stop.location)
    .map((stop) => ({
      sequence: stop.sequence,
      locationId: String(stop.location._id || ""),
      code: stop.locationCode,
      name: stop.location.name,
      city: stop.location.city,
      state: stop.location.state || "",
      country: stop.location.country,
      coordinates: stop.location.coordinates,
      category: stop.location.locationCategory,
      stopType: stop.stopType,
      transportMode: stop.transportMode,
      customs: stop.customsRequired ? stop.customsProcess : null,
      customsStatus: stop.customsRecord?.status || null,
      status: stop.status,
      reached: ["reached", "completed"].includes(stop.status),
      reachedAt: stop.reachedAt,
      completedAt: stop.completedAt,
      latestEvent: stop.latestEvent,
    }));
}

export function publicRouteSegments(plan) {
  return [...(plan?.legs || [])].sort((left, right) => left.sequence - right.sequence).map((leg) => ({
    sequence: leg.sequence,
    fromSequence: leg.sequence,
    toSequence: leg.sequence + 1,
    transportMode: leg.transportMode,
    status: leg.status,
  }));
}

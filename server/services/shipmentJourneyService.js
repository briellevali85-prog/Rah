import { getPlannedRoute } from "./plannedRoute.js";

const publicStatus = (stop, segment, customsStatus) => {
  if (stop.status === "exception") return stop.customsRequired ? "on_hold" : "exception";
  if (["held", "rejected"].includes(customsStatus)) return "customs_hold";
  if (["processing", "inspection", "documents_required"].includes(customsStatus) || stop.status === "processing") {
    return "processing";
  }
  if (stop.status === "completed") {
    return stop.stopType === "destination" ? "completed" : "departed";
  }
  if (stop.status === "reached") return "current";
  if (segment?.status === "in_transit" || segment?.status === "dispatched") return "upcoming";
  return "upcoming";
};

const publicEvent = (event) => ({
  id: String(event._id || ""),
  eventCode: event.eventCode || null,
  title: event.title || "",
  description: event.description || "",
  timestamp: event.timestamp,
});

export function publicRouteJourneyStops({ stops = [], events = [] }) {
  return stops.map((stop) => ({
    ...stop,
    events: events
      .filter((event) => Number(event.routeStopSequence) === Number(stop.sequence))
      .sort((left, right) => new Date(left.timestamp) - new Date(right.timestamp))
      .map(publicEvent),
  }));
}

export async function getShipmentJourney(shipment) {
  const route = await getPlannedRoute(shipment);
  if (!route) return null;

  const routeEvents = (shipment.trackingHistory || []).filter((event) =>
    String(event.routePlan || "") === route.id
      && Number.isInteger(Number(event.routeStopSequence))
  );
  const eventsByStop = new Map();
  for (const event of routeEvents) {
    const sequence = Number(event.routeStopSequence);
    if (!eventsByStop.has(sequence)) eventsByStop.set(sequence, []);
    eventsByStop.get(sequence).push(event);
  }

  const stops = route.stops.map((stop) => {
    const events = (eventsByStop.get(stop.sequence) || [])
      .sort((left, right) => new Date(left.timestamp) - new Date(right.timestamp));
    const incomingSegment = route.segments.find((segment) => segment.toSequence === stop.sequence);
    const outgoingSegment = route.segments.find((segment) => segment.fromSequence === stop.sequence);
    const status = publicStatus(stop, outgoingSegment, stop.customsStatus);
    return {
      ...stop,
      status,
      events: events.map(publicEvent),
      arrivalAt: stop.reachedAt || events.find((event) =>
        ["origin_facility_arrival", "transit_hub_arrival", "destination_country_arrival", "destination_facility_arrival"].includes(event.eventCode)
      )?.timestamp || null,
      departureAt: stop.completedAt || events.filter((event) =>
        ["facility_departure", "international_dispatch"].includes(event.eventCode)
      ).at(-1)?.timestamp || null,
      incomingSegmentStatus: incomingSegment?.status || null,
      outgoingSegmentStatus: outgoingSegment?.status || null,
    };
  });

  const currentStop = stops.find((stop) => ["current", "processing", "customs_hold", "on_hold", "exception"].includes(stop.status))
    || null;
  const activeSegment = route.segments.find((segment) => ["in_transit", "dispatched"].includes(segment.status)) || null;
  const lastConfirmedLocation = [...stops].reverse().find((stop) =>
    ["departed", "completed", "current", "processing", "customs_hold", "on_hold", "exception"].includes(stop.status)
  ) || null;
  const nextExpectedLocation = activeSegment
    ? stops.find((stop) => stop.sequence === activeSegment.toSequence) || null
    : stops.find((stop) => stop.status === "upcoming") || null;
  const latestEvent = routeEvents.sort((left, right) => new Date(right.timestamp) - new Date(left.timestamp))[0] || null;

  return {
    routePlanId: route.id,
    routeVersion: route.version || 1,
    status: shipment.status,
    stops,
    segments: route.segments,
    currentStop: currentStop ? {
      sequence: currentStop.sequence,
      name: currentStop.name,
      status: currentStop.status,
    } : null,
    lastConfirmedLocation: lastConfirmedLocation ? {
      sequence: lastConfirmedLocation.sequence,
      name: lastConfirmedLocation.name,
      status: lastConfirmedLocation.status,
    } : null,
    nextExpectedLocation: nextExpectedLocation ? {
      sequence: nextExpectedLocation.sequence,
      name: nextExpectedLocation.name,
      status: nextExpectedLocation.status,
    } : null,
    activeSegment,
    lastUpdate: latestEvent ? publicEvent(latestEvent) : null,
  };
}

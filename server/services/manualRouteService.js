import Hub from "../models/Hub.js";

const stopTypes = ["origin", "transit", "customs_checkpoint", "destination"];
const modes = ["air", "sea", "road", "rail", "multimodal", "other"];
const customsProcesses = ["export", "import", "transit", null];

export async function buildManualRouteStops(rawStops) {
  if (!Array.isArray(rawStops) || rawStops.length < 2) {
    throw Object.assign(new Error("Select an origin and destination to build a route."), { status: 400 });
  }
  if (rawStops.length > 30) {
    throw Object.assign(new Error("A route cannot contain more than 30 stops."), { status: 400 });
  }

  const normalized = rawStops.map((stop, index) => ({
    ...stop,
    sequence: index + 1,
    location: stop.location || stop.locationId,
    locationCode: String(stop.locationCode || stop.code || "").trim().toUpperCase(),
    stopType: stop.stopType || (index === 0 ? "origin" : index === rawStops.length - 1 ? "destination" : "transit"),
  }));

  if (normalized.filter((stop) => stop.stopType === "origin").length !== 1
    || normalized.filter((stop) => stop.stopType === "destination").length !== 1
    || normalized[0].stopType !== "origin"
    || normalized.at(-1).stopType !== "destination") {
    throw Object.assign(new Error("A route must begin with one origin and end with one destination."), { status: 400 });
  }

  const ids = normalized.map((stop) => stop.location).filter(Boolean);
  if (new Set(ids.map(String)).size !== ids.length) {
    throw Object.assign(new Error("A location cannot be selected more than once in a route."), { status: 400 });
  }

  for (const stop of normalized) {
    if (!stopTypes.includes(stop.stopType) || (stop.transportMode && !modes.includes(stop.transportMode))) {
      throw Object.assign(new Error("Select a valid stop type and transport mode."), { status: 400 });
    }
    if (!customsProcesses.includes(stop.customsProcess ?? null)) {
      throw Object.assign(new Error("Select a valid customs process."), { status: 400 });
    }
    if (stop.customsRequired && !stop.customsProcess) {
      throw Object.assign(new Error("Customs checkpoints require a process type."), { status: 400 });
    }
    if (!stop.customsRequired && stop.stopType === "customs_checkpoint") {
      throw Object.assign(new Error("A customs checkpoint must require customs processing."), { status: 400 });
    }
  }

  const hubs = await Hub.find({
    _id: { $in: ids },
    operationalStatus: "active",
    "coordinates.lat": { $gte: -90, $lte: 90 },
    "coordinates.lng": { $gte: -180, $lte: 180 },
  }).lean();
  const byId = new Map(hubs.map((hub) => [String(hub._id), hub]));

  if (hubs.length !== ids.length) {
    throw Object.assign(new Error("Every route stop must be an active location with valid coordinates."), { status: 400 });
  }

  for (const stop of normalized) {
    const hub = byId.get(String(stop.location));
    stop.locationCode = hub.code;
  }

  return normalized.map((stop) => ({
    ...stop,
    customsRequired: Boolean(stop.customsRequired),
  }));
}

export function stopsToLegs(stops) {
  return stops.slice(1).map((stop, index) => ({
    sequence: index + 1,
    fromHub: stops[index].locationCode,
    toHub: stop.locationCode,
    transportMode: stops[index].transportMode || "multimodal",
    status: "planned",
    estimatedArrival: stop.estimatedArrival || undefined,
    estimatedDeparture: stops[index].estimatedDeparture || undefined,
    customsStatus: stop.customsRequired ? "pending" : "not_required",
    notes: stop.operationalNotes || "",
  }));
}

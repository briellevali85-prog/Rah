import RoutePlan from "../models/RoutePlan.js";
import Shipment from "../models/Shipment.js";
import CustomsRecord from "../models/CustomsRecord.js";

const restoredStatus = (stop, events) => {
  const latest = events.at(-1);
  if (stop.completedAt || ["facility_departure", "international_dispatch", "delivered"].includes(latest?.eventCode)) {
    return "completed";
  }
  if (stop.reachedAt || [
    "origin_facility_arrival",
    "transit_hub_arrival",
    "destination_country_arrival",
    "destination_facility_arrival",
    "customs_processing",
    "customs_released",
  ].includes(latest?.eventCode)) {
    return "reached";
  }
  return "planned";
};

export async function cleanupReleasedHolds() {
  const shipments = await Shipment.find({
    "trackingHistory.eventCode": "exception_resolved",
  }).select("trackingHistory activeHold");
  let routeStops = 0;
  let customsRecords = 0;
  for (const shipment of shipments) {
    const resolvedStops = new Map();
    for (const event of shipment.trackingHistory) {
      if (event.eventCode !== "exception_resolved") continue;
      resolvedStops.set(String(event.routePlan || ""), [
        ...(resolvedStops.get(String(event.routePlan || "")) || []),
        Number(event.routeStopSequence),
      ]);
    }
    for (const [routePlanId, sequences] of resolvedStops) {
      if (!routePlanId) continue;
      const plan = await RoutePlan.findById(routePlanId);
      if (!plan) continue;
      let changed = false;
      for (const stop of plan.stops) {
        const isActiveHoldStop = shipment.activeHold
          && String(shipment.activeHold.routePlan || "") === routePlanId
          && Number(shipment.activeHold.routeStopSequence) === Number(stop.sequence);
        if (!sequences.includes(Number(stop.sequence)) || isActiveHoldStop || stop.status !== "exception") continue;
        const events = shipment.trackingHistory
          .filter((event) =>
            String(event.routePlan || "") === routePlanId
            && Number(event.routeStopSequence) === Number(stop.sequence)
          )
          .sort((left, right) => new Date(left.timestamp) - new Date(right.timestamp));
        stop.status = restoredStatus(stop, events);
        stop.previousStatus = undefined;
        stop.latestEvent = `${stop.latestEvent || "Shipment hold resolved"} · Cleared`;
        changed = true;
        routeStops += 1;
      }
      if (changed) await plan.save();
    }
  }

  const records = await CustomsRecord.find({ status: "held" });
  for (const record of records) {
    const shipment = await Shipment.findById(record.shipment).select("trackingHistory activeHold");
    const resolvedAtStop = shipment?.trackingHistory?.some(
      (event) => event.eventCode === "exception_resolved"
        && String(event.routePlan || "") === String(record.routePlan)
        && Number(event.routeStopSequence) === Number(record.stopSequence)
    );
    const activeAtStop = shipment?.activeHold
      && String(shipment.activeHold.routePlan || "") === String(record.routePlan)
      && Number(shipment.activeHold.routeStopSequence) === Number(record.stopSequence);
    if (!resolvedAtStop || activeAtStop) continue;
    record.status = "released";
    record.history.push({ status: "released", notes: "Normalized after resolved shipment hold." });
    await record.save();
    customsRecords += 1;
  }
  return { routeStops, customsRecords };
}

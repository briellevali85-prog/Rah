import assert from "node:assert/strict";
import test from "node:test";
import { publicRouteJourneyStops } from "./shipmentJourneyService.js";

test("route stops remain one ordered customer journey and events are grouped by stop", () => {
  const result = publicRouteJourneyStops({
    stops: [
      { sequence: 1, name: "Origin", status: "completed" },
      { sequence: 2, name: "Transit", status: "reached" },
      { sequence: 3, name: "Destination", status: "planned" },
    ],
    events: [
      { routeStopSequence: 2, eventCode: "transit_hub_arrival", timestamp: "2026-01-02T10:00:00Z", title: "Arrived" },
      { routeStopSequence: 1, eventCode: "facility_departure", timestamp: "2026-01-01T10:00:00Z", title: "Departed" },
    ],
  });
  assert.deepEqual(result.map((stop) => stop.sequence), [1, 2, 3]);
  assert.equal(result[0].events[0].title, "Departed");
  assert.equal(result[1].events[0].title, "Arrived");
  assert.deepEqual(result[2].events, []);
});

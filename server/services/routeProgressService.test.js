import assert from "node:assert/strict";
import test from "node:test";
import RoutePlan from "../models/RoutePlan.js";
import { applyPublicStopProgress, applyRouteProgress, publicRouteSegments, publicRouteStops } from "./routeProgressService.js";

test("public route output includes every selected location in route order", () => {
  const plan = {
    stops: [
      {
        sequence: 2,
        locationCode: "SECOND",
        location: { name: "Second Hub", city: "City", country: "Country", coordinates: { lat: 2, lng: 3 } },
        stopType: "destination",
        status: "planned",
      },
      {
        sequence: 1,
        locationCode: "FIRST",
        location: { name: "First Hub", city: "City", country: "Country", coordinates: { lat: 1, lng: 2 } },
        stopType: "origin",
        status: "completed",
      },
      {
        sequence: 3,
        locationCode: "INVALID",
        location: { name: "Invalid Hub", city: "City", country: "Country", coordinates: null },
      },
    ],
    legs: [
      { sequence: 1, transportMode: "air", status: "in_transit" },
    ],
  };

  const stops = publicRouteStops(plan);
  assert.deepEqual(stops.map((stop) => stop.code), ["FIRST", "SECOND", "INVALID"]);
  assert.equal(stops[2].coordinates, null);
  assert.equal(stops[0].status, "completed");
  assert.deepEqual(publicRouteSegments(plan)[0], {
    sequence: 1,
    fromSequence: 1,
    toSequence: 2,
    transportMode: "air",
    status: "in_transit",
  });

});

test("customs release keeps the stop at its checkpoint until departure", () => {
  const timestamp = new Date("2026-01-10T10:00:00Z");
  const stop = { status: "processing", reachedAt: timestamp, completedAt: null };
  applyPublicStopProgress(stop, "customs_released", new Date("2026-01-10T11:00:00Z"));
  assert.equal(stop.status, "reached");
  assert.equal(stop.completedAt, null);
  applyPublicStopProgress(stop, "facility_departure", new Date("2026-01-10T12:00:00Z"));
  assert.equal(stop.status, "completed");
  assert.equal(stop.completedAt.toISOString(), "2026-01-10T12:00:00.000Z");
});

test("arrival advances stale earlier route stops without blocking the journey", async (context) => {
  const timestamp = new Date("2026-01-10T12:00:00Z");
  const routePlan = {
      _id: "507f191e810c19729de860eb",
      shipment: "507f191e810c19729de860ea",
      status: "in_progress",
      stops: [
        { sequence: 1, status: "completed" },
        { sequence: 2, status: "reached", reachedAt: new Date("2026-01-10T10:00:00Z"), completedAt: null },
        { sequence: 3, status: "processing", reachedAt: new Date("2026-01-10T11:00:00Z"), completedAt: null },
        { sequence: 4, status: "planned" },
      ],
      legs: [
        { sequence: 1, status: "completed" },
        { sequence: 2, status: "completed" },
        { sequence: 3, status: "planned" },
      ],
      save: async () => {},
  };
  context.mock.method(RoutePlan, "findOne", async () => routePlan);

  const result = await applyRouteProgress({
      shipment: { _id: routePlan.shipment },
      routePlanId: routePlan._id,
      routeStopSequence: 4,
      eventCode: "transit_hub_arrival",
      title: "Arrived",
      description: "Arrival recorded.",
      timestamp,
  });

  assert.equal(result.stop.sequence, 4);
  assert.equal(result.stop.status, "reached");
  assert.equal(routePlan.stops[1].status, "completed");
  assert.equal(routePlan.stops[2].status, "completed");
  assert.equal(routePlan.stops[1].completedAt.toISOString(), timestamp.toISOString());
});

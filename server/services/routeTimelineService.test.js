import assert from "node:assert/strict";
import test from "node:test";
import RoutePlan from "../models/RoutePlan.js";
import { getCurrentRouteStop, setCurrentRouteHold } from "./routeTimelineService.js";

test("current stop prefers the active reached location over a previous departure event", async (context) => {
  const shipment = {
    _id: "507f191e810c19729de860ea",
    trackingHistory: [
      {
        routePlan: "507f191e810c19729de860eb",
        routeStopSequence: 2,
        eventCode: "transit_hub_arrival",
      },
      {
        routePlan: "507f191e810c19729de860eb",
        routeStopSequence: 2,
        eventCode: "facility_departure",
      },
      {
        routePlan: "507f191e810c19729de860eb",
        routeStopSequence: 3,
        eventCode: "transit_hub_arrival",
      },
    ],
  };
  const routePlan = {
    _id: "507f191e810c19729de860eb",
    stops: [
      { sequence: 1, status: "completed" },
      { sequence: 2, status: "completed" },
      { sequence: 3, status: "reached" },
      { sequence: 4, status: "planned" },
    ],
  };
  context.mock.method(RoutePlan, "findOne", () => ({
    sort: async () => routePlan,
  }));

  const result = await getCurrentRouteStop(shipment);
  assert.equal(result.stop.sequence, 3);
  assert.equal(result.stop.status, "reached");
});

test("hold release clears exception and restores the held stop's completed state", async (context) => {
  const routePlan = {
    _id: "507f191e810c19729de860eb",
    stops: [
      { sequence: 1, status: "completed", completedAt: new Date() },
      { sequence: 2, status: "completed", completedAt: new Date() },
      { sequence: 3, status: "exception", previousStatus: "exception", completedAt: new Date() },
    ],
    legs: [],
    save: async () => {},
  };
  const shipment = {
    _id: "507f191e810c19729de860ea",
    trackingHistory: [{
      routePlan: routePlan._id,
      routeStopSequence: 3,
      eventCode: "exception_placed",
    }],
  };
  context.mock.method(RoutePlan, "findOne", () => ({
    sort: async () => routePlan,
  }));

  const result = await setCurrentRouteHold(shipment, {
    active: false,
    title: "Shipment cleared",
    description: "Hold resolved.",
    actor: null,
    routeStopSequence: 3,
  });
  assert.equal(result.stop.sequence, 3);
  assert.equal(result.stop.status, "completed");
  assert.equal(result.stop.previousStatus, undefined);
});

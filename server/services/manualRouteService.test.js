import assert from "node:assert/strict";
import test from "node:test";
import { stopsToLegs } from "./manualRouteService.js";

test("manual route legs follow the operator-selected stop order and outgoing modes", () => {
  const stops = [
    { locationCode: "DXB-HQ", transportMode: "air" },
    { locationCode: "LON-HQ", transportMode: "road" },
    { locationCode: "MAN-DC", transportMode: null, customsRequired: true, operationalNotes: "Import checkpoint" },
  ];

  assert.deepEqual(
    stopsToLegs(stops).map((leg) => ({
      sequence: leg.sequence,
      fromHub: leg.fromHub,
      toHub: leg.toHub,
      transportMode: leg.transportMode,
    })),
    [
      { sequence: 1, fromHub: "DXB-HQ", toHub: "LON-HQ", transportMode: "air" },
      { sequence: 2, fromHub: "LON-HQ", toHub: "MAN-DC", transportMode: "road" },
    ]
  );
});

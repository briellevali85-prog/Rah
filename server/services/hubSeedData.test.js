import assert from "node:assert/strict";
import test from "node:test";
import { verifiedHubs } from "./hubSeedData.js";

test("verified RIHLA locations are unique, active and route eligible", () => {
  assert.ok(verifiedHubs.length >= 20);
  assert.equal(new Set(verifiedHubs.map((hub) => hub.code)).size, verifiedHubs.length);

  for (const hub of verifiedHubs) {
    assert.equal(hub.operationalStatus, "active", hub.code);
    assert.ok(Number.isFinite(hub.coordinates?.lat), hub.code);
    assert.ok(Number.isFinite(hub.coordinates?.lng), hub.code);
    assert.ok(hub.acceptsInbound, hub.code);
    assert.ok(hub.acceptsOutbound, hub.code);
  }
});

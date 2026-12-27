import assert from "node:assert/strict";
import test from "node:test";
import { holdReferenceFor } from "./supportController.js";

test("active hold references are stable for the same placed timestamp", () => {
  const placedAt = new Date("2026-01-10T10:00:00Z");
  assert.equal(holdReferenceFor({ placedAt }), "HOLD-1768039200000");
  assert.equal(holdReferenceFor({ placedAt: placedAt.toISOString() }), "HOLD-1768039200000");
});

test("a hold without a recorded placement cannot be associated", () => {
  assert.equal(holdReferenceFor(null), "");
  assert.equal(holdReferenceFor({}), "");
});

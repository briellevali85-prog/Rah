import assert from "node:assert/strict";
import test from "node:test";
import {
  getFrankfurterSnapshot,
  isFrankfurterSnapshotFresh,
  refreshFrankfurterRates,
} from "./frankfurterService.js";

const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("caches a valid Frankfurter USD snapshot", async () => {
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    return {
      ok: true,
      json: async () => ({
        amount: 1,
        base: "USD",
        date: "2026-12-24",
        rates: { EUR: 0.93, GBP: 0.84 },
      }),
    };
  };

  const first = await refreshFrankfurterRates();
  const second = getFrankfurterSnapshot();
  assert.equal(requests, 1);
  assert.equal(first.providerDate, "2026-12-24");
  assert.deepEqual(second.rates, { USD: 1, EUR: 0.93, GBP: 0.84 });
  assert.equal(isFrankfurterSnapshotFresh(second), true);
});

test("rejects an invalid Frankfurter response", async () => {
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ base: "USD", rates: null }),
  });
  await assert.rejects(refreshFrankfurterRates(), /valid exchange-rate snapshot/);
});

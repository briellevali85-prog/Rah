import assert from "node:assert/strict";
import express from "express";
import test from "node:test";
import pricingRoutes from "./pricingRoutes.js";

let server;
let endpoint;

test.before(async () => {
  process.env.PRICING_CONFIGURED = "false";
  process.env.PRICING_CURRENCY = "AED";
  process.env.PRICING_BASE_FEE = "20";
  process.env.PRICING_PER_KG = "8";
  process.env.PRICING_INTERNATIONAL_SURCHARGE = "55";
  process.env.PRICING_EXPRESS_SURCHARGE = "35";
  process.env.PRICING_SAME_DAY_SURCHARGE = "75";
  process.env.PRICING_BUSINESS_DISCOUNT = "0.1";
  process.env.PRICING_VOLUMETRIC_DIVISOR = "5000";
  process.env.JWT_SECRET = "test-jwt-secret";

  const app = express();
  app.use(express.json());
  app.use("/api/pricing", pricingRoutes);
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  endpoint = `http://127.0.0.1:${server.address().port}/api/pricing/quote`;
});

test.after(async () => {
  if (server) await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test("returns a quote for a multi-package request", async () => {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service: "domestic",
      shipmentType: "packages",
      originCountry: "United Arab Emirates",
      destinationCountry: "United Arab Emirates",
      preferredCurrency: "AED",
      packages: [
        { description: "Books", weightKg: 1, lengthCm: 20, widthCm: 20, heightCm: 20 },
        { description: "Clothes", weightKg: 2, lengthCm: 10, widthCm: 10, heightCm: 10 },
      ],
    }),
  });
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.quote.amount, 48.8);
  assert.equal(data.quote.currency, "AED");
  assert.equal(data.quote.calculation.packageCount, 2);
});

test("rejects package quotes without all dimensions", async () => {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service: "domestic",
      shipmentType: "packages",
      packages: [{ description: "Books", weightKg: 1, lengthCm: 20, widthCm: 20 }],
    }),
  });
  const data = await response.json();

  assert.equal(response.status, 400);
  assert.match(data.message, /Enter all three dimensions/);
});

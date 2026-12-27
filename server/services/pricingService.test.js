import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateQuote,
  createQuoteConfirmation,
  verifyQuoteConfirmation,
} from "./pricingService.js";
import { getAvailablePricingCurrencies } from "./frankfurterService.js";

const pricingEnvironment = [
  "PRICING_CONFIGURED",
  "PRICING_CURRENCY",
  "PRICING_BASE_FEE",
  "PRICING_PER_KG",
  "PRICING_INTERNATIONAL_SURCHARGE",
  "PRICING_EXPRESS_SURCHARGE",
  "PRICING_SAME_DAY_SURCHARGE",
  "PRICING_BUSINESS_DISCOUNT",
  "PRICING_VOLUMETRIC_DIVISOR",
  "JWT_SECRET",
];
let previousEnvironment;

test.beforeEach(() => {
  previousEnvironment = Object.fromEntries(
    pricingEnvironment.map((name) => [name, process.env[name]])
  );
  Object.assign(process.env, {
    PRICING_CONFIGURED: "false",
    PRICING_CURRENCY: "AED",
    PRICING_BASE_FEE: "20",
    PRICING_PER_KG: "8",
    PRICING_INTERNATIONAL_SURCHARGE: "55",
    PRICING_EXPRESS_SURCHARGE: "35",
    PRICING_SAME_DAY_SURCHARGE: "75",
    PRICING_BUSINESS_DISCOUNT: "0.1",
    PRICING_VOLUMETRIC_DIVISOR: "5000",
  });
  process.env.FRANKFURTER_SUPPORTED_CURRENCIES = "USD,EUR,GBP";
});

test.afterEach(() => {
  for (const [name, value] of Object.entries(previousEnvironment)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

test("charges actual weight when it exceeds package volumetric weight", async () => {
  const quote = await calculateQuote({
    service: "domestic",
    shipmentType: "packages",
    packages: [{ weightKg: 2, lengthCm: 10, widthCm: 10, heightCm: 10 }],
  });

  assert.equal(quote.amount, 36);
  assert.equal(quote.chargeableWeightKg, 2);
  assert.equal(quote.indicative, true);
});

test("sums chargeable weight independently across multiple package entries", async () => {
  const quote = await calculateQuote({
    service: "domestic",
    shipmentType: "packages",
    packages: [
      { weightKg: 1, lengthCm: 20, widthCm: 20, heightCm: 20, quantity: 2 },
      { weightKg: 2, lengthCm: 10, widthCm: 10, heightCm: 10 },
    ],
  });

  assert.equal(quote.chargeableWeightKg, 5.2);
  assert.equal(quote.calculation.actualWeightKg, 4);
  assert.equal(quote.calculation.volumetricWeightKg, 3.4);
  assert.equal(quote.calculation.packageCount, 3);
  assert.equal(quote.amount, 61.6);
});

test("rates documents by actual weight only", async () => {
  const quote = await calculateQuote({
    service: "domestic",
    shipmentType: "documents",
    packages: [{ weightKg: 1.5, lengthCm: 100, widthCm: 100, heightCm: 100 }],
  });

  assert.equal(quote.chargeableWeightKg, 1.5);
  assert.equal(quote.calculation.volumetricWeightKg, 0);
  assert.equal(quote.amount, 32);
});

test("adds the configured cross-border and express charges to a route quote", async () => {
  const quote = await calculateQuote({
    service: "express",
    originCountry: "United Arab Emirates",
    destinationCountry: "United States",
    shipmentType: "packages",
    packages: [{ weightKg: 1, lengthCm: 10, widthCm: 10, heightCm: 10 }],
  });

  assert.equal(quote.calculation.international, true);
  assert.equal(quote.calculation.internationalSurcharge, 55);
  assert.equal(quote.amount, 118);
});

test("rejects missing or invalid confirmed weight instead of producing a fallback quote", async () => {
  await assert.rejects(
    () => calculateQuote({ shipmentType: "packages", packages: [{ weightKg: 0 }] }),
    /at least 0\.01 kg/
  );
});

test("applies Frankfurter conversion through the AED/USD anchor", async () => {
  const input = {
    service: "domestic",
    shipmentType: "packages",
    packages: [{ weightKg: 2 }],
  };

  const fxContext = {
    anchor: { aedPerUsd: 3.6725 },
    frankfurter: { providerDate: "2026-12-01", retrievedAt: "2026-12-01T12:00:00Z", rates: { USD: 1, EUR: 0.93 } },
  };
  const converted = await calculateQuote({ ...input, preferredCurrency: "USD" }, fxContext);
  assert.equal(converted.currency, "USD");
  assert.equal(converted.amount, 9.8);
  assert.equal(converted.exchangeRateUpdatedAt, "2026-12-01T12:00:00Z");

  await assert.rejects(
    () => calculateQuote({ ...input, preferredCurrency: "CAD" }, fxContext),
    /conversion rate for CAD is not currently available/
  );
});

test("exports cached Frankfurter currency configuration without manual FX rates", async () => {
  const config = await getAvailablePricingCurrencies({
    anchor: { aedPerUsd: 3.6725 },
    frankfurter: { providerDate: "2026-12-01", retrievedAt: new Date().toISOString(), rates: { USD: 1, EUR: 0.93, GBP: 0.84 } },
  });
  assert.equal(config.baseCurrency, "AED");
  assert.equal(config.currencies.some((item) => item.currency === "AED"), true);
});

test("quote confirmation rejects changed shipment details", async () => {
  process.env.JWT_SECRET = "test-jwt-secret";
  const input = {
    service: "domestic",
    originCountry: "United Arab Emirates",
    destinationCountry: "United Arab Emirates",
    shipmentType: "packages",
    preferredCurrency: "AED",
    packages: [{ weightKg: 2, quantity: 1, lengthCm: 10, widthCm: 10, heightCm: 10 }],
  };
  const quote = await calculateQuote(input);
  const token = createQuoteConfirmation(input, quote);
  assert.equal(verifyQuoteConfirmation(token, input, quote), true);
  assert.equal(verifyQuoteConfirmation(token, {
    ...input,
    packages: [{ ...input.packages[0], weightKg: 3 }],
  }, quote), false);
});

test("marks a quote confirmed only after the tariff configuration is approved", async () => {
  process.env.PRICING_CONFIGURED = "true";
  const quote = await calculateQuote({
    service: "domestic",
    shipmentType: "packages",
    packages: [{ weightKg: 1 }],
  });

  assert.equal(quote.indicative, false);
});

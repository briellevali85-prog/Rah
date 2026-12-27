import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import {
  getAedUsdConfig,
  getFreshFrankfurterSnapshot,
} from "./frankfurterService.js";

const getRate = (name, fallback) => {
  const configured = process.env[name];
  if (configured === undefined || configured === "") return fallback;
  const rate = Number(configured);
  if (!Number.isFinite(rate) || rate < 0) {
    throw new Error(`${name} must be a non-negative number.`);
  }
  return rate;
};

export { getAvailablePricingCurrencies as getPricingCurrencyConfig } from "./frankfurterService.js";

const toNonNegativeNumber = (value, fieldName) => {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new Error(`${fieldName} must be a non-negative number.`);
  }
  return number;
};

export const calculateQuote = async ({
  service = "domestic",
  originCountry = "United Arab Emirates",
  destinationCountry = "United Arab Emirates",
  shipmentType = "packages",
  packages,
  preferredCurrency,
  weightKg,
  lengthCm = 0,
  widthCm = 0,
  heightCm = 0,
  quantity = 1
}, fxContext = null) => {
  if (!["domestic", "international", "express", "same_day", "business"].includes(service)) {
    throw new Error("Please select a valid shipping service.");
  }
  if (!["documents", "packages"].includes(shipmentType)) {
    throw new Error("Please select documents or packages.");
  }

  const items = Array.isArray(packages) && packages.length > 0
    ? packages
    : [{ weightKg, lengthCm, widthCm, heightCm, quantity }];
  if (items.length > 20) {
    throw new Error("A shipment can include no more than 20 package entries.");
  }
  const volumetricDivisor = getRate("PRICING_VOLUMETRIC_DIVISOR", 5000);
  if (volumetricDivisor <= 0) {
    throw new Error("PRICING_VOLUMETRIC_DIVISOR must be greater than zero.");
  }

  let actualWeightKg = 0;
  let volumetricWeightKg = 0;
  let chargeableWeightKg = 0;
  let packageCount = 0;

  for (const [index, item] of items.entries()) {
    const itemNumber = index + 1;
    const weight = Number(item.weightKg);
    if (!Number.isFinite(weight) || weight < 0.01) {
      throw new Error(`Weight for item ${itemNumber} must be at least 0.01 kg.`);
    }
    const pieces = Number(item.quantity ?? 1);
    if (!Number.isInteger(pieces) || pieces < 1 || pieces > 1000) {
      throw new Error(`Quantity for item ${itemNumber} must be a whole number between 1 and 1000.`);
    }
    const length = toNonNegativeNumber(item.lengthCm ?? 0, `Length for item ${itemNumber}`);
    const width = toNonNegativeNumber(item.widthCm ?? 0, `Width for item ${itemNumber}`);
    const height = toNonNegativeNumber(item.heightCm ?? 0, `Height for item ${itemNumber}`);
    const volumeCm3 = length * width * height;
    if (!Number.isFinite(volumeCm3)) {
      throw new Error(`Dimensions for item ${itemNumber} are too large to calculate.`);
    }
    const itemVolumetricWeight = shipmentType === "documents"
      ? 0
      : volumeCm3 / volumetricDivisor;
    const itemChargeableWeight = Math.max(weight, itemVolumetricWeight) * pieces;

    actualWeightKg += weight * pieces;
    volumetricWeightKg += itemVolumetricWeight * pieces;
    chargeableWeightKg += itemChargeableWeight;
    packageCount += pieces;
  }

  const international = service === "international" ||
    String(originCountry).trim().toLowerCase() !== String(destinationCountry).trim().toLowerCase();

  const base = getRate("PRICING_BASE_FEE", 20);
  const perKg = getRate("PRICING_PER_KG", 8);
  const internationalSurcharge = getRate("PRICING_INTERNATIONAL_SURCHARGE", 55);
  const expressSurcharge = getRate("PRICING_EXPRESS_SURCHARGE", 35);
  const sameDaySurcharge = getRate("PRICING_SAME_DAY_SURCHARGE", 75);
  const businessDiscount = getRate("PRICING_BUSINESS_DISCOUNT", 0.1);
  if (businessDiscount > 1) {
    throw new Error("PRICING_BUSINESS_DISCOUNT must be between zero and one.");
  }
  let amount = base + chargeableWeightKg * perKg;
  if (international) amount += internationalSurcharge;
  if (service === "express") amount += expressSurcharge;
  if (service === "same_day") amount += sameDaySurcharge;
  if (service === "business") amount *= 1 - businessDiscount;
  const baseTariffAmount = amount;

  const baseCurrency = String(process.env.PRICING_CURRENCY || "AED").toUpperCase();
  const requestedCurrency = String(preferredCurrency || baseCurrency).toUpperCase();
  const configuredCurrencies = String(process.env.FRANKFURTER_SUPPORTED_CURRENCIES || "USD,EUR,GBP,CAD,AUD,INR,SGD")
    .split(",")
    .map((currency) => currency.trim().toUpperCase());
  let currency = requestedCurrency;
  let exchangeRate = 1;
  let exchangeAnchor = null;
  let frankfurterDate = null;
  let retrievedAt = null;
  if (requestedCurrency !== baseCurrency) {
    if (!configuredCurrencies.includes(requestedCurrency)) {
      const error = new Error(`A conversion rate for ${requestedCurrency} is not currently available.`);
      error.status = 422;
      throw error;
    }
    const anchor = fxContext?.anchor || await getAedUsdConfig();
    const frankfurter = fxContext?.frankfurter || await getFreshFrankfurterSnapshot();
    if (!anchor) {
      const error = new Error("Operations must configure the AED per USD anchor before converted quotes are available.");
      error.status = 422;
      throw error;
    }
    const targetRate = Number(frankfurter.rates[requestedCurrency]);
    if (!Number.isFinite(targetRate) || targetRate <= 0) {
      const error = new Error(`Frankfurter has no fresh ${requestedCurrency} rate.`);
      error.status = 422;
      throw error;
    }
    exchangeRate = targetRate / anchor.aedPerUsd;
    amount *= exchangeRate;
    exchangeAnchor = anchor.aedPerUsd;
    frankfurterDate = frankfurter.providerDate;
    retrievedAt = frankfurter.retrievedAt;
  }
  if (!Number.isFinite(amount)) {
    throw new Error("The calculated estimate exceeds the supported amount range.");
  }

  return {
    amount: Math.round((amount + Number.EPSILON) * 100) / 100,
    currency,
    exchangeRate,
    exchangeRateUpdatedAt: retrievedAt,
    providerDate: frankfurterDate,
    aedPerUsd: exchangeAnchor,
    chargeableWeightKg: Math.round(chargeableWeightKg * 100) / 100,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    indicative: process.env.PRICING_CONFIGURED !== "true",
    calculation: {
      base,
      perKg,
      actualWeightKg: Math.round(actualWeightKg * 100) / 100,
      volumetricWeightKg: Math.round(volumetricWeightKg * 100) / 100,
      packageCount,
      international,
      internationalSurcharge: international ? internationalSurcharge : 0,
      service,
      shipmentType,
      businessDiscount: service === "business" ? businessDiscount : 0,
      baseCurrency,
      exchangeRate,
      aedPerUsd: exchangeAnchor,
      baseAmount: Math.round((baseTariffAmount + Number.EPSILON) * 100) / 100
    }
  };
};

const quoteFingerprint = (input) => crypto.createHash("sha256").update(JSON.stringify({
  service: input.service,
  originCountry: String(input.originCountry || "").trim().toLowerCase(),
  destinationCountry: String(input.destinationCountry || "").trim().toLowerCase(),
  shipmentType: input.shipmentType,
  preferredCurrency: String(input.preferredCurrency || "").toUpperCase(),
  packages: (input.packages || []).map((item) => ({
    weightKg: Number(item.weightKg),
    quantity: Number(item.quantity ?? 1),
    lengthCm: Number(item.lengthCm ?? 0),
    widthCm: Number(item.widthCm ?? 0),
    heightCm: Number(item.heightCm ?? 0),
  })),
})).digest("hex");

export const createQuoteConfirmation = (input, quote) => jwt.sign({
  fingerprint: quoteFingerprint(input),
  amount: quote.amount,
  currency: quote.currency,
}, process.env.JWT_SECRET, { expiresIn: "30m", issuer: "rihla-pricing" });

export const verifyQuoteConfirmation = (token, input, quote) => {
  try {
    const confirmation = jwt.verify(token, process.env.JWT_SECRET, { issuer: "rihla-pricing" });
    return confirmation.fingerprint === quoteFingerprint(input)
      && Number(confirmation.amount) === Number(quote.amount)
      && confirmation.currency === quote.currency;
  } catch {
    return false;
  }
};

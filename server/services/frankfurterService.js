import SystemConfig from "../models/SystemConfig.js";

const supportedCurrencies = () => String(
  process.env.FRANKFURTER_SUPPORTED_CURRENCIES || "USD,EUR,GBP,CAD,AUD,INR,SGD"
)
  .split(",")
  .map((currency) => currency.trim().toUpperCase())
  .filter(Boolean);

const baseUrl = () => process.env.FRANKFURTER_BASE_URL || "https://api.frankfurter.dev/v1";
let snapshot = null;
let refreshPromise = null;

const configValue = async () => {
  const doc = await SystemConfig.findOne({ key: "fx-aed-usd" }).lean();
  return doc?.value || null;
};

export async function getAedUsdConfig() {
  const value = await configValue();
  const aedPerUsd = Number(value?.aedPerUsd);
  if (!Number.isFinite(aedPerUsd) || aedPerUsd <= 0) return null;
  return {
    ...value,
    aedPerUsd,
  };
}

export async function refreshFrankfurterRates() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const currencies = supportedCurrencies().filter((currency) => currency !== "USD");
    const params = new URLSearchParams({ from: "USD" });
    if (currencies.length) params.set("to", currencies.join(","));
    const response = await fetch(`${baseUrl()}/latest?${params}`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.date || !data.rates || typeof data.rates !== "object") {
      const error = new Error("Frankfurter did not return a valid exchange-rate snapshot.");
      error.status = 502;
      throw error;
    }
    snapshot = {
      base: "USD",
      providerDate: data.date,
      retrievedAt: new Date().toISOString(),
      rates: {
        USD: 1,
        ...Object.fromEntries(
          Object.entries(data.rates).filter(([, rate]) => Number.isFinite(Number(rate)) && Number(rate) > 0)
        ),
      },
    };
    return snapshot;
  })().finally(() => { refreshPromise = null; });
  return refreshPromise;
}

export function getFrankfurterSnapshot() {
  return snapshot;
}

export function isFrankfurterSnapshotFresh(value = snapshot) {
  if (!value?.retrievedAt) return false;
  const maximumAgeMinutes = Number(process.env.FX_MAX_CACHE_AGE_MINUTES || 2880);
  return Date.now() - new Date(value.retrievedAt).getTime() <= maximumAgeMinutes * 60 * 1000;
}

export async function getFreshFrankfurterSnapshot() {
  if (isFrankfurterSnapshotFresh()) return snapshot;
  try {
    return await refreshFrankfurterRates();
  } catch (error) {
    if (isFrankfurterSnapshotFresh()) return snapshot;
    throw error;
  }
}

export async function getAvailablePricingCurrencies(context = null) {
  const anchor = context?.anchor || await getAedUsdConfig();
  const current = context?.frankfurter || (isFrankfurterSnapshotFresh() ? snapshot : null);
  const currencies = [{ currency: "AED", multiplier: 1, available: true, source: "RIHLA tariff" }];
  if (!anchor || !current) return {
    baseCurrency: "AED",
    currencies,
    anchor: anchor ? {
      aedPerUsd: anchor.aedPerUsd,
      updatedAt: anchor.updatedAt,
      sourceNote: anchor.sourceNote,
    } : null,
    rates: current,
  };

  for (const currency of supportedCurrencies()) {
    const rate = Number(current.rates[currency]);
    if (rate <= 0 || !Number.isFinite(rate)) continue;
    currencies.push({
      currency,
      multiplier: rate / anchor.aedPerUsd,
      available: true,
      source: "Frankfurter",
    });
  }
  return {
    baseCurrency: "AED",
    currencies: currencies.sort((left, right) => left.currency.localeCompare(right.currency)),
    anchor: {
      aedPerUsd: anchor.aedPerUsd,
      updatedAt: anchor.updatedAt,
      sourceNote: anchor.sourceNote,
    },
    rates: current,
  };
}

export function startFrankfurterRefreshSchedule() {
  const intervalMinutes = Number(process.env.FX_REFRESH_INTERVAL_MINUTES || 720);
  refreshFrankfurterRates().catch((error) => {
    console.error("Initial Frankfurter refresh failed:", error.message);
  });
  const timer = setInterval(() => {
    refreshFrankfurterRates().catch((error) => {
      console.error("Scheduled Frankfurter refresh failed:", error.message);
    });
  }, intervalMinutes * 60 * 1000);
  timer.unref?.();
  return timer;
}

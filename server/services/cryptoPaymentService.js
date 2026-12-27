const ASSETS = {
  BTC: {
    network: "Bitcoin mainnet",
    decimals: 8,
    addressEnv: "CRYPTO_ADDRESS_BTC",
    validAddress: /^(bc1[ac-hj-np-z02-9]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/i,
  },
  ETH: {
    network: "Ethereum mainnet",
    decimals: 18,
    addressEnv: "CRYPTO_ADDRESS_ETH",
    validAddress: /^0x[a-fA-F0-9]{40}$/,
  },
  USDC: {
    network: "USDC ERC-20 on Ethereum mainnet",
    decimals: 6,
    addressEnv: "CRYPTO_ADDRESS_USDC_ERC20",
    validAddress: /^0x[a-fA-F0-9]{40}$/,
    tokenAddress: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  },
  USDT: {
    network: "USDT TRC-20 on Tron mainnet",
    decimals: 6,
    addressEnv: "CRYPTO_ADDRESS_USDT_TRC20",
    validAddress: /^T[a-km-zA-HJ-NP-Z1-9]{33}$/,
  },
};

const parseDecimal = (value, label) => {
  const text = String(value);
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(text)) {
    throw new Error(`${label} must be a positive decimal without exponent notation.`);
  }
  const [whole, fraction = ""] = text.split(".");
  return {
    numerator: BigInt(`${whole}${fraction}`),
    scale: 10n ** BigInt(fraction.length),
  };
};

const toAssetUnits = (quoteAmount, assetRate, decimals) => {
  const quote = parseDecimal(Number(quoteAmount).toFixed(2), "Quote amount");
  const rate = parseDecimal(assetRate, "Configured crypto rate");
  const numerator = quote.numerator * rate.numerator * (10n ** BigInt(decimals));
  const denominator = quote.scale * rate.scale;
  const units = (numerator + denominator - 1n) / denominator;
  if (units <= 0n) throw new Error("The configured crypto amount rounds to zero.");
  return units;
};

const formatUnits = (units, decimals) => {
  const base = 10n ** BigInt(decimals);
  const whole = units / base;
  const fraction = String(units % base).padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
};

const unitsAsInteger = (amount, decimals) => {
  const parsed = parseDecimal(amount, "Crypto amount");
  if (parsed.scale === 10n ** BigInt(decimals)) return String(parsed.numerator);
  if (parsed.scale < 10n ** BigInt(decimals)) {
    return String(parsed.numerator * (10n ** BigInt(decimals) / parsed.scale));
  }
  throw new Error("Crypto amount has unsupported precision.");
};

export const cryptoAssets = Object.keys(ASSETS);

export function makeCryptoWalletUri(asset, address, amount) {
  const key = String(asset || "").toUpperCase();
  const definition = ASSETS[key];
  if (!definition || typeof address !== "string" || !definition.validAddress.test(address)) return "";
  let integerAmount;
  try {
    integerAmount = unitsAsInteger(amount, definition.decimals);
  } catch {
    return "";
  }
  if (key === "BTC") return `bitcoin:${address}?amount=${encodeURIComponent(amount)}`;
  if (key === "ETH") return `ethereum:${address}@1?value=${integerAmount}`;
  if (key === "USDC") {
    return `ethereum:${definition.tokenAddress}@1/transfer?address=${address}&uint256=${integerAmount}`;
  }
  return "";
}

export function getCryptoPaymentDetails(quote, asset) {
  const key = String(asset || "").toUpperCase();
  const definition = ASSETS[key];
  if (!definition) throw new Error("Select BTC, ETH, USDC, or USDT.");
  if (!quote || !Number.isFinite(Number(quote.amount)) || Number(quote.amount) <= 0) {
    throw new Error("A valid approved booking quote is required.");
  }

  const address = process.env[definition.addressEnv] || "";
  if (!definition.validAddress.test(address)) {
    throw new Error(`The RIHLA receiving address for ${key} is not configured correctly.`);
  }
  const updatedAt = process.env.CRYPTO_RATES_UPDATED_AT || "";
  if (!updatedAt || !Number.isFinite(Date.parse(updatedAt))) {
    throw new Error("Approved crypto conversion rates and a valid update timestamp are not configured.");
  }

  let rates;
  try {
    rates = JSON.parse(process.env.CRYPTO_RATES_JSON || "{}");
  } catch {
    throw new Error("CRYPTO_RATES_JSON must be valid JSON.");
  }
  const currency = String(quote.currency || "").toUpperCase();
  const rate = rates?.[currency]?.[key];
  if (rate === undefined || rate === null || rate === "") {
    throw new Error(`No approved ${key} conversion rate is configured for ${currency}. Crypto payment is unavailable for this quote.`);
  }
  const amount = formatUnits(toAssetUnits(quote.amount, rate, definition.decimals), definition.decimals);
  return {
    asset: key,
    network: definition.network,
    address,
    amount,
    quoteAmount: Number(quote.amount),
    quoteCurrency: currency,
    rateUpdatedAt: updatedAt,
    walletUri: makeCryptoWalletUri(key, address, amount),
  };
}

export function isValidCryptoTransactionHash(value) {
  return typeof value === "string" && /^(?:0x)?[a-fA-F0-9]{64}$/.test(value);
}

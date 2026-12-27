import test from "node:test";
import assert from "node:assert/strict";
import {
  getCryptoPaymentDetails,
  isValidCryptoTransactionHash,
} from "./cryptoPaymentService.js";

const originalEnv = { ...process.env };

test.afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!Object.hasOwn(originalEnv, key)) delete process.env[key];
  }
  Object.assign(process.env, originalEnv);
});

test("crypto payment uses configured rates and fixed network-specific wallet details", () => {
  process.env.CRYPTO_ADDRESS_BTC = `bc1q${"a".repeat(38)}`;
  process.env.CRYPTO_RATES_JSON = '{"AED":{"BTC":"0.001"}}';
  process.env.CRYPTO_RATES_UPDATED_AT = "2026-12-01";

  const payment = getCryptoPaymentDetails({ amount: 20, currency: "AED" }, "BTC");
  assert.equal(payment.amount, "0.02");
  assert.equal(payment.network, "Bitcoin mainnet");
  assert.equal(payment.walletUri, `bitcoin:${process.env.CRYPTO_ADDRESS_BTC}?amount=0.02`);
  assert.equal(payment.quoteAmount, 20);
});

test("crypto conversion rounds up to the asset precision and provides no unsupported Tron URI", () => {
  process.env.CRYPTO_ADDRESS_USDT_TRC20 = `T${"1".repeat(33)}`;
  process.env.CRYPTO_RATES_JSON = '{"USD":{"USDT":"0.0000001"}}';
  process.env.CRYPTO_RATES_UPDATED_AT = "2026-12-01";

  const payment = getCryptoPaymentDetails({ amount: 1, currency: "USD" }, "USDT");
  assert.equal(payment.amount, "0.000001");
  assert.equal(payment.network, "USDT TRC-20 on Tron mainnet");
  assert.equal(payment.walletUri, "");
});

test("ETH and ERC-20 USDC wallet requests encode exact mainnet token units", () => {
  const merchant = `0x${"1".repeat(40)}`;
  process.env.CRYPTO_ADDRESS_ETH = merchant;
  process.env.CRYPTO_ADDRESS_USDC_ERC20 = merchant;
  process.env.CRYPTO_RATES_JSON = '{"AED":{"ETH":"0.0002","USDC":"1.000001"}}';
  process.env.CRYPTO_RATES_UPDATED_AT = "2026-12-01";

  const eth = getCryptoPaymentDetails({ amount: 1.5, currency: "AED" }, "ETH");
  assert.equal(eth.amount, "0.0003");
  assert.match(eth.walletUri, /@1\?value=300000000000000$/);
  const usdc = getCryptoPaymentDetails({ amount: 2, currency: "AED" }, "USDC");
  assert.equal(usdc.amount, "2.000002");
  assert.match(usdc.walletUri, /@1\/transfer\?address=.*&uint256=2000002$/);
  assert.equal(usdc.network, "USDC ERC-20 on Ethereum mainnet");
});

test("crypto payment is blocked if the approved rate or receiving address is absent", () => {
  process.env.CRYPTO_ADDRESS_ETH = `0x${"1".repeat(40)}`;
  process.env.CRYPTO_RATES_JSON = "{}";
  process.env.CRYPTO_RATES_UPDATED_AT = "2026-12-01";
  assert.throws(
    () => getCryptoPaymentDetails({ amount: 10, currency: "AED" }, "ETH"),
    /No approved ETH conversion rate/
  );

  delete process.env.CRYPTO_ADDRESS_ETH;
  process.env.CRYPTO_RATES_JSON = '{"AED":{"ETH":"0.0001"}}';
  assert.throws(
    () => getCryptoPaymentDetails({ amount: 10, currency: "AED" }, "ETH"),
    /receiving address/
  );
});

test("crypto transaction hashes require a 32-byte hexadecimal value", () => {
  assert.equal(isValidCryptoTransactionHash("a".repeat(64)), true);
  assert.equal(isValidCryptoTransactionHash(`0x${"A".repeat(64)}`), true);
  assert.equal(isValidCryptoTransactionHash("0x1234"), false);
  assert.equal(isValidCryptoTransactionHash(`${"a".repeat(64)}!`), false);
});

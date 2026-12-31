import assert from "node:assert/strict";
import test from "node:test";
import { generateTotpSecret, refreshCookieOptions, totpCode, verifyTotp } from "./accountSecurityService.js";

test("TOTP accepts current and adjacent 30-second codes", () => {
  const secret = generateTotpSecret();
  const timestamp = Date.now();
  assert.match(secret, /^[A-Z2-7]+$/);
  assert.equal(verifyTotp(secret, totpCode(secret, timestamp)), true);
  assert.equal(verifyTotp(secret, totpCode(secret, timestamp - 30000)), true);
  assert.equal(verifyTotp(secret, "not-a-code"), false);
});

test("TOTP rejects unrelated secrets", () => {
  const first = generateTotpSecret();
  const second = generateTotpSecret();
  const code = totpCode(first);
  assert.equal(verifyTotp(second, code), false);
});

test("refresh cookies are HttpOnly, SameSite and scoped to auth endpoints", () => {
  const options = refreshCookieOptions("customer");
  assert.equal(options.httpOnly, true);
  assert.equal(options.sameSite, "lax");
  assert.equal(options.path, "/api/auth");
  assert.equal(options.name, "rihla_customer_refresh");
  assert.equal(options.maxAge > 0, true);
});

test("operations use a separate refresh cookie", () => {
  assert.equal(refreshCookieOptions("admin").name, "rihla_operations_refresh");
});

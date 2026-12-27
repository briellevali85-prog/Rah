import assert from "node:assert/strict";
import test from "node:test";
import { generateTotpSecret, totpCode, verifyTotp } from "./accountSecurityService.js";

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

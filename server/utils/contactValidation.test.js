import assert from "node:assert/strict";
import test from "node:test";
import { isValidE164Phone, isValidEmail } from "./contactValidation.js";

test("validates email syntax and maximum length", () => {
  assert.equal(isValidEmail("  sender@example.com  "), true);
  assert.equal(isValidEmail("sender@example"), false);
  assert.equal(isValidEmail(`${"a".repeat(250)}@example.com`), false);
});

test("validates real E.164 phone numbers and rejects invalid country/format values", () => {
  assert.equal(isValidE164Phone("+971501234567"), true);
  assert.equal(isValidE164Phone("+919876543210"), true);
  assert.equal(isValidE164Phone("0501234567"), false);
  assert.equal(isValidE164Phone("+971123456789"), false);
  assert.equal(isValidE164Phone("+999123456789"), false);
  assert.equal(isValidE164Phone(`+${"1".repeat(16)}`), false);
});

import assert from "node:assert/strict";
import test from "node:test";
import { validateBulkQuoteInput, validateSupportTicketInput } from "./supportValidation.js";
import BulkQuoteRequest from "../models/BulkQuoteRequest.js";

const validBulkRequest = () => ({
  requestType: "quote",
  contactName: "Rahil Customer",
  email: " CUSTOMER@example.com ",
  phone: "+971 50 123 4567",
  organization: "Example Trading",
  sender: { contactName: "Sender", phone: "+971501234567", city: "Abu Dhabi", country: "United Arab Emirates" },
  recipient: { contactName: "Receiver", phone: "", city: "Dubai", country: "United Arab Emirates" },
  cargoCategories: ["pallets", "commercial_inventory"],
  cargoDescription: "Retail stock in cartons and pallets.",
  packages: [
    { packageType: "Pallet", quantity: 2, weightKg: 80, lengthCm: 120, widthCm: 100, heightCm: 140, stackable: false },
    { packageType: "Carton", quantity: 4, weightKg: 12.5, lengthCm: 60, widthCm: 40, heightCm: 35, stackable: true },
  ],
  preferredService: "no_preference",
  preferredTiming: "",
  specialHandling: "",
});

test("normalizes support ticket contact details and validates category and message", () => {
  const result = validateSupportTicketInput({
    category: "damage_loss_claim",
    contactName: "A Customer",
    email: " PERSON@example.com ",
    phone: "+971 50 123 4567",
    subject: "Damaged parcel",
    description: "The parcel arrived with visible damage.",
    shipmentReference: "RIH-123",
  });
  assert.equal(result.error, undefined);
  assert.equal(result.value.email, "person@example.com");
  assert.equal(result.value.phone, "+971501234567");
  assert.equal(validateSupportTicketInput({ category: "invalid" }).error, "Enter your name (2–100 characters).");
  assert.match(validateSupportTicketInput({
    category: "invalid", contactName: "Customer", email: "a@example.com",
    subject: "Help", description: "Need help with this shipment",
  }).error, /category/);
});

test("validates bulk package measurements and computes total piece weight", () => {
  const result = validateBulkQuoteInput(validBulkRequest());
  assert.equal(result.error, undefined);
  assert.equal(result.value.email, "customer@example.com");
  assert.equal(result.value.phone, "+971501234567");
  assert.equal(result.value.totalWeightKg, 210);
  assert.equal(result.value.packages[1].quantity, 4);
  const document = new BulkQuoteRequest({
    ...result.value,
    requestNumber: "BULK-20261204-AB12CD34",
    supportTicketNumber: "SUP-20261204-DC34AB12",
  });
  assert.equal(document.validateSync(), undefined);
  const invalid = validBulkRequest();
  delete invalid.packages[0].heightCm;
  assert.match(validateBulkQuoteInput(invalid).error, /all dimensions/);
});

test("rejects malformed, empty and oversized quote request content", () => {
  const noCategories = validBulkRequest();
  noCategories.cargoCategories = [];
  assert.match(validateBulkQuoteInput(noCategories).error, /category/);
  const badEmail = validBulkRequest();
  badEmail.email = "not-an-email";
  assert.match(validateBulkQuoteInput(badEmail).error, /email/);
  const tooManyRows = validBulkRequest();
  tooManyRows.packages = Array.from({ length: 101 }, () => validBulkRequest().packages[0]);
  assert.match(validateBulkQuoteInput(tooManyRows).error, /package or cargo-unit row/);
});

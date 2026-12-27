import assert from "node:assert/strict";
import test from "node:test";
import { reminderFor } from "./supportReminderService.js";

test("hold reminder selects an administrator reminder for an unanswered customer message", () => {
  const reminder = reminderFor({
    ticketNumber: "SUP-1",
    contactName: "Customer",
    status: "open",
    shipmentReference: "RIH-1",
    holdContext: { location: "Dubai Hub", requiredAction: "Send documents." },
    messages: [{ senderRole: "customer" }],
  });
  assert.equal(reminder.scenario, "admin_response_due");
  assert.equal(reminder.recipient, "admin");
});

test("hold reminder selects a customer reminder after an administrator reply", () => {
  const reminder = reminderFor({
    ticketNumber: "SUP-2",
    contactName: "Customer",
    status: "awaiting_customer",
    shipmentReference: "RIH-2",
    holdContext: {},
    messages: [{ senderRole: "admin" }],
  });
  assert.equal(reminder.scenario, "awaiting_customer");
  assert.equal(reminder.recipient, "customer");
});

test("customer action reminders require a visible requirement", () => {
  assert.equal(reminderFor({
    status: "in_progress",
    holdContext: { responsibleParty: "customer", requiredAction: "" },
    messages: [],
  }), null);
});

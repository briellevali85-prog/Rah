import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import SupportTicket from "../models/SupportTicket.js";
import { getSupportConversationMessages, lookupSupportTicket } from "./supportController.js";

const mockResponse = () => ({
  statusCode: 200,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});

test("ticket lookup requires a valid reference and hashed email token before returning status", async (t) => {
  const token = "b".repeat(64);
  let receivedQuery;
  const ticket = {
    ticketNumber: "SUP-20261204-AB12CD34",
    category: "business_bulk",
    status: "in_progress",
    contactName: "Customer",
    subject: "Bulk Goods",
    description: "Shipment assessment update",
    shipmentReference: "",
    createdAt: new Date("2026-12-01T10:00:00Z"),
    updatedAt: new Date("2026-12-04T10:00:00Z"),
    bulkQuoteRequest: { requestNumber: "BULK-20261204-FF00FF00", requestType: "quote", status: "in_review" },
  };
  t.mock.method(SupportTicket, "findOne", (query) => {
    receivedQuery = query;
    return { populate: async () => ticket };
  });

  const response = mockResponse();
  await lookupSupportTicket({
    body: { ticketNumber: ticket.ticketNumber, accessToken: token },
  }, response, (error) => { throw error; });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.ticket.status, "in_progress");
  assert.equal(response.body.ticket.relatedBulkRequest.status, "in_review");
  assert.equal(receivedQuery.accessTokenHash, crypto.createHash("sha256").update(token).digest("hex"));
  assert.ok(receivedQuery.accessTokenExpiresAt.$gt instanceof Date);
});

test("ticket lookup does not query records for malformed credentials", async (t) => {
  t.mock.method(SupportTicket, "findOne", () => {
    assert.fail("Malformed credentials should not reach the ticket query.");
  });
  const response = mockResponse();
  await lookupSupportTicket({
    body: { ticketNumber: "SUP-20261204-AB12CD34", accessToken: "wrong" },
  }, response, (error) => { throw error; });

  assert.equal(response.statusCode, 404);
  assert.match(response.body.message, /invalid or expired/);
});

test("legacy ticket description becomes the first conversation message", () => {
  const createdAt = new Date("2026-12-01T10:00:00Z");
  const messages = getSupportConversationMessages({
    ticketNumber: "SUP-20261201-AB12CD34",
    contactName: "Legacy Customer",
    description: "My original support message.",
    messages: [],
    createdAt,
  });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].senderRole, "customer");
  assert.equal(messages[0].body, "My original support message.");
  assert.equal(messages[0].createdAt, createdAt);
});

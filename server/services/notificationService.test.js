import assert from "node:assert/strict";
import test from "node:test";
import { getAutomaticNotificationTypes, sendAutomaticNotification } from "./notificationService.js";

test("automatic notifications always include in-app history", () => {
  assert.deepEqual(
    getAutomaticNotificationTypes({ notificationPreferences: {} }),
    ["in_app"]
  );
});

test("automatic notifications include only enabled external channels", () => {
  assert.deepEqual(
    getAutomaticNotificationTypes({
      notificationPreferences: {
        email: true,
        sms: false,
        whatsapp: true,
      },
    }),
    ["in_app", "email", "whatsapp"]
  );
});

test("automatic notifications respect disabled event categories", async () => {
  const result = await sendAutomaticNotification({
    _id: "507f1f77bcf86cd799439011",
    notificationPreferences: { customsAction: false },
  }, "Customs action", "Documents are required.", "customsAction");
  assert.deepEqual(result, []);
});

import assert from "node:assert/strict";
import test from "node:test";
import User from "../models/User.js";
import { publicUser } from "./authController.js";

test("customer accounts expose profile sections without credentials", () => {
  const user = new User({
    fullName: "Rihla Customer",
    email: "customer@example.com",
    password: "not-returned",
    role: "customer",
    savedAddresses: [{
      label: "Home",
      category: "home",
      contactName: "Rihla Customer",
      phone: "+971501234567",
      country: "United Arab Emirates",
      city: "Dubai",
      street: "Street 1",
    }],
  });
  const data = publicUser(user);
  assert.equal(data.fullName, "Rihla Customer");
  assert.equal(data.savedAddresses.length, 1);
  assert.equal(data.savedAddresses[0]._id.toString().length, 24);
  assert.equal("password" in data, false);
  assert.equal(data.regionalPreferences.currency, "AED");
  assert.equal(data.businessProfile.enabled, false);
});

test("customer account models preserve independent address and preference defaults", () => {
  const user = new User({
    fullName: "Business Customer",
    email: "business@example.com",
    password: "not-returned",
    role: "customer",
  });
  assert.equal(user.notificationPreferences.bookingReceived, true);
  assert.equal(user.deliveryPreferences.contactMethod, "email");
  assert.equal(user.accountClosure.status, "none");
  assert.equal(user.validateSync(), undefined);
});

import { isValidE164Phone, isValidEmail } from "../utils/contactValidation.js";
import { supportCategories } from "../models/SupportTicket.js";

const isRecord = (value) => value && typeof value === "object" && !Array.isArray(value);
const cleanString = (value, maxLength) =>
  typeof value === "string" && value.trim().length <= maxLength ? value.trim() : null;
const normalizePhone = (value) =>
  value === undefined || value === "" ? "" : cleanString(value, 30)?.replace(/[\s()-]/g, "") ?? null;

export function validateSupportTicketInput(body) {
  if (!isRecord(body)) return { error: "Enter the requested support details." };
  const contactName = cleanString(body.contactName, 100);
  const email = cleanString(body.email, 254)?.toLowerCase();
  const phone = normalizePhone(body.phone);
  const subject = cleanString(body.subject, 150);
  const description = cleanString(body.description, 5000);
  const shipmentReference = body.shipmentReference === undefined
    ? ""
    : cleanString(body.shipmentReference, 100);

  if (!contactName || contactName.length < 2) return { error: "Enter your name (2–100 characters)." };
  if (!email || !isValidEmail(email)) return { error: "Enter a valid email address." };
  if (phone === null || (phone && !isValidE164Phone(phone))) {
    return { error: "Enter a valid phone number with its country calling code." };
  }
  if (!supportCategories.includes(body.category)) return { error: "Select a valid support category." };
  if (!subject || subject.length < 3) return { error: "Enter a subject (3–150 characters)." };
  if (!description || description.length < 10) return { error: "Describe your request in at least 10 characters." };
  if (shipmentReference === null) return { error: "Shipment or booking reference must be 100 characters or fewer." };

  return {
    value: {
      category: body.category,
      contactName,
      email,
      phone,
      subject,
      description,
      shipmentReference,
    },
  };
}

const validCategories = [
  "cartons_boxes",
  "pallets",
  "crates",
  "commercial_inventory",
  "equipment_machinery",
  "heavy_large",
  "multi_package",
];
const validServices = ["no_preference", "domestic", "international", "express"];

function normalizeParty(value, label, withCollectionAddress = false) {
  if (!isRecord(value)) return { error: `Enter ${label} contact and location details.` };
  const party = {
    contactName: cleanString(value.contactName, 100),
    phone: normalizePhone(value.phone),
    city: cleanString(value.city, 100),
    country: cleanString(value.country, 100),
  };
  if (withCollectionAddress) {
    party.collectionAddress = value.collectionAddress === undefined
      ? ""
      : cleanString(value.collectionAddress, 500);
  }
  if (!party.contactName || party.contactName.length < 2 || !party.city || !party.country) {
    return { error: `Enter ${label} contact name, city and country.` };
  }
  if (party.phone === null || (party.phone && !isValidE164Phone(party.phone))) {
    return { error: `Enter a valid ${label.toLowerCase()} phone number with its country calling code.` };
  }
  if (party.collectionAddress === null) return { error: "Collection address must be 500 characters or fewer." };
  return { value: party };
}

export function validateBulkQuoteInput(body) {
  if (!isRecord(body)) return { error: "Enter the requested bulk shipment details." };
  const requestType = body.requestType || "quote";
  const contactName = cleanString(body.contactName, 100);
  const email = cleanString(body.email, 254)?.toLowerCase();
  const phone = normalizePhone(body.phone);
  const organization = body.organization === undefined ? "" : cleanString(body.organization, 150);
  const cargoDescription = cleanString(body.cargoDescription, 3000);
  const preferredTiming = body.preferredTiming === undefined ? "" : cleanString(body.preferredTiming, 200);
  const specialHandling = body.specialHandling === undefined ? "" : cleanString(body.specialHandling, 2000);

  if (!["quote", "booking_assessment"].includes(requestType)) return { error: "Select a valid request type." };
  if (!contactName || contactName.length < 2) return { error: "Enter your name (2–100 characters)." };
  if (!email || !isValidEmail(email)) return { error: "Enter a valid email address." };
  if (phone === null || (phone && !isValidE164Phone(phone))) return { error: "Enter a valid phone number with its country calling code." };
  if (organization === null) return { error: "Business name must be 150 characters or fewer." };
  if (!cargoDescription || cargoDescription.length < 10) return { error: "Describe the cargo in at least 10 characters." };
  if (preferredTiming === null || specialHandling === null) return { error: "Preferred timing or handling details are too long." };

  if (!Array.isArray(body.cargoCategories) || body.cargoCategories.length === 0
    || body.cargoCategories.some((category) => !validCategories.includes(category))) {
    return { error: "Select at least one valid cargo category." };
  }
  if (!Array.isArray(body.packages) || body.packages.length === 0 || body.packages.length > 100) {
    return { error: "Add at least one package or cargo-unit row." };
  }

  const sender = normalizeParty(body.sender, "sender", true);
  if (sender.error) return sender;
  const recipient = normalizeParty(body.recipient, "recipient");
  if (recipient.error) return recipient;
  if (!validServices.includes(body.preferredService || "no_preference")) {
    return { error: "Select a valid preferred service." };
  }

  const packages = [];
  let totalWeightKg = 0;
  for (const [index, item] of body.packages.entries()) {
    if (!isRecord(item)) return { error: `Check cargo row ${index + 1}.` };
    const packageType = cleanString(item.packageType, 80);
    const quantity = Number(item.quantity);
    const weightKg = Number(item.weightKg);
    const dimensions = [item.lengthCm, item.widthCm, item.heightCm].map(Number);
    if (!packageType || !Number.isSafeInteger(quantity) || quantity < 1
      || !Number.isFinite(weightKg) || weightKg <= 0
      || dimensions.some((value) => !Number.isFinite(value) || value <= 0)
      || typeof item.stackable !== "boolean") {
      return { error: `Enter a cargo type, piece count, positive weight and all dimensions for row ${index + 1}; select whether it is stackable.` };
    }
    packages.push({
      packageType,
      quantity,
      weightKg,
      lengthCm: dimensions[0],
      widthCm: dimensions[1],
      heightCm: dimensions[2],
      stackable: item.stackable,
    });
    totalWeightKg += quantity * weightKg;
    if (!Number.isFinite(totalWeightKg)) {
      return { error: "Cargo weights and piece counts must produce a valid total weight." };
    }
  }

  return {
    value: {
      requestType,
      contactName,
      email,
      phone,
      organization,
      sender: sender.value,
      recipient: recipient.value,
      cargoCategories: [...new Set(body.cargoCategories)],
      cargoDescription,
      packages,
      totalWeightKg,
      preferredService: body.preferredService || "no_preference",
      preferredTiming,
      specialHandling,
    },
  };
}


import crypto from "node:crypto";

const generateTrackingNumber = () => {
  const date = new Date().toISOString()
    .slice(0, 10)
    .replaceAll("-", "");

  const randomCode = crypto
    .randomBytes(4)
    .toString("hex")
    .toUpperCase();

  return `RIH-${date}-${randomCode}`;
};

export default generateTrackingNumber;

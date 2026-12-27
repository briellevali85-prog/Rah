import { parsePhoneNumberFromString } from "libphonenumber-js/max";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isValidEmail = (value) =>
  typeof value === "string" &&
  value.trim().length <= 254 &&
  emailPattern.test(value.trim());

export const isValidE164Phone = (value) => {
  if (typeof value !== "string" || !value.trim().startsWith("+")) return false;
  const phone = parsePhoneNumberFromString(value.trim());
  return Boolean(phone?.isValid() && phone.format("E.164") === value.trim());
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isValidEmail = (value, optional = false) => {
  if (typeof value !== "string") return false;
  const email = value.trim();
  if (!email) return optional;
  return email.length <= 254 && emailPattern.test(email);
};

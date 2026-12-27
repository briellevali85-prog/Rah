import { getCountries, getCountryCallingCode } from "libphonenumber-js";

const displayNames = new Intl.DisplayNames(["en"], { type: "region" });

export const countries = getCountries()
  .map((region) => ({
    region,
    name: displayNames.of(region),
    callingCode: getCountryCallingCode(region),
  }))
  .sort((left, right) => left.name.localeCompare(right.name));

export const findCountryByName = (name) => {
  const normalized = String(name || "").trim().toLowerCase();
  return countries.find((country) => country.name.toLowerCase() === normalized);
};

export const defaultCountry = countries.find((country) => country.region === "AE")
  || countries[0];

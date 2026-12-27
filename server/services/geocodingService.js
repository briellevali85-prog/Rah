import crypto from "node:crypto";
import jwt from "jsonwebtoken";

const addressFingerprint = (address) =>
  crypto.createHash("sha256")
    .update(["street", "district", "city", "state", "postalCode", "country"]
      .map((key) => String(address[key] || "").trim().toLowerCase())
      .join("|"))
    .digest("hex");

const geoapifyApiKey = () => process.env.GEOAPIFY_API_KEY;

const geoapifyGeocode = async (query, { permanent = false, types = "" } = {}) => {
  const apiKey = geoapifyApiKey();
  if (!apiKey) {
    const error = new Error("Address lookup is not configured. Contact support or enter the district manually.");
    error.status = 503;
    throw error;
  }

  const url = new URL("https://api.geoapify.com/v1/geocode/search");
  url.searchParams.set("text", query);
  url.searchParams.set("apiKey", apiKey);
  url.searchParams.set("limit", "1");
  if (types) url.searchParams.set("type", types);

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Geoapify Geocoding request failed with HTTP ${response.status}.`);
  }
  const data = await response.json();
  if (!Array.isArray(data.features) || data.features.length === 0) {
    const error = new Error("No matching address was found. Check the address or enter the district manually.");
    error.status = 422;
    throw error;
  }
  return data.features[0];
};

const districtFromFeature = (feature, fallback = "") => {
  const properties = feature.properties || {};
  // Geoapify returns district in various fields
  if (properties.district) return properties.district;
  if (properties.suburb) return properties.suburb;
  if (properties.neighbourhood) return properties.neighbourhood;
  if (properties.city) return properties.city;
  if (properties.county) return properties.county;
  return fallback;
};

const canonicalAddressFromFeature = (feature, input) => {
  const properties = feature.properties || {};
  const streetParts = [properties.housenumber, properties.street]
    .map((part) => String(part || "").trim())
    .filter(Boolean);
  return {
    street: streetParts.join(" ") || String(input.street || "").trim(),
    district: districtFromFeature(feature, input.district || ""),
    city: properties.city || properties.town || properties.village || input.city || "",
    state: properties.state || properties.county || input.state || "",
    postalCode: properties.postcode || input.postalCode || "",
    country: properties.country || input.country || "",
    countryCode: String(properties.country_code || "").toUpperCase(),
  };
};

export async function geocodeAddress(address) {
  const query = [
    address.street,
    address.district,
    address.city,
    address.state,
    address.postalCode,
    address.country,
  ].filter(Boolean).join(", ");

  const feature = await geoapifyGeocode(query);
  const [lng, lat] = feature.geometry?.coordinates || [];
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error("Geoapify Geocoding returned an invalid location.");
  }
  const canonicalAddress = canonicalAddressFromFeature(feature, address);
  if (!canonicalAddress.country || !canonicalAddress.city) {
    const error = new Error("Geoapify did not return a complete city and country for this address.");
    error.status = 422;
    throw error;
  }
  if (canonicalAddress.country.trim().toLowerCase() !== String(address.country || "").trim().toLowerCase()) {
    const error = new Error("The located address is in a different country. Check the country and address fields.");
    error.status = 422;
    throw error;
  }
  return {
    formattedAddress: feature.properties.formatted || feature.properties.address_line1 || "",
    district: canonicalAddress.district,
    address: canonicalAddress,
    coordinates: { lat, lng },
    placeId: feature.properties.place_id || "",
    resultType: feature.properties.result_type || "",
  };
}

export async function geocodeSafeDistrict(location) {
  if (!location?.district) return null;
  try {
    const query = [location.district, location.city, location.country].filter(Boolean).join(", ");
    const feature = await geoapifyGeocode(query);
    // Only district-level or city-level matches, never a street or building.
    const resultType = feature.properties?.result_type || feature.properties?.type;
    const isDistrictLevel = ["suburb", "district", "city", "county", "postcode"]
      .includes(resultType);
    const [lng, lat] = feature.geometry?.coordinates || [];
    if (!isDistrictLevel || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  } catch (error) {
    console.error("District geocoding failed:", error.message);
    return null;
  }
}

export function createGeocodeConfirmation(userId, address, result) {
  const canonicalAddress = result.address || address;
  return jwt.sign({
    userId,
    addressFingerprint: addressFingerprint(canonicalAddress),
    address: canonicalAddress,
    coordinates: result.coordinates,
    district: canonicalAddress.district,
  }, process.env.JWT_SECRET, { expiresIn: "30m", issuer: "rihla-geocoding" });
}

export function verifyGeocodeConfirmation(token, userId, address) {
  try {
    const confirmation = jwt.verify(token, process.env.JWT_SECRET, { issuer: "rihla-geocoding" });
    if (
      confirmation.userId !== userId ||
      confirmation.addressFingerprint !== addressFingerprint(address) ||
      !Number.isFinite(confirmation.coordinates?.lat) ||
      !Number.isFinite(confirmation.coordinates?.lng)
    ) return null;
    return {
      address: confirmation.address,
      coordinates: confirmation.coordinates,
      district: confirmation.district || "",
    };
  } catch {
    return null;
  }
}
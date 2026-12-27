import test from "node:test";
import assert from "node:assert/strict";
import {
  createGeocodeConfirmation,
  geocodeAddress,
  geocodeSafeDistrict,
  verifyGeocodeConfirmation,
} from "./geocodingService.js";

const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const key of Object.keys(process.env)) {
    if (!Object.hasOwn(originalEnv, key)) delete process.env[key];
  }
  Object.assign(process.env, originalEnv);
});

test("booking geocoding signs the confirmed location", async () => {
  process.env.GEOAPIFY_API_KEY = "test-api-key";
  process.env.JWT_SECRET = "test-jwt-secret";
  let requestUrl;
  globalThis.fetch = async (url) => {
    requestUrl = new URL(url);
    return {
      ok: true,
      json: async () => ({
        features: [{
          properties: {
            place_id: "address.test",
            formatted: "Building 4, District, City, Country",
            address_line1: "Building 4",
            district: "District",
            city: "City",
            country: "Country",
          },
          geometry: {
            coordinates: [55.2, 25.1],
          },
        }],
      }),
    };
  };
  const address = {
    street: "Building 4",
    district: "District",
    city: "City",
    state: "",
    postalCode: "",
    country: "Country",
  };
  const result = await geocodeAddress(address);
  assert.equal(requestUrl.searchParams.get("apiKey"), "test-api-key");
  assert.equal(result.coordinates.lng, 55.2);
  assert.equal(result.district, "District");
  assert.deepEqual(result.address, {
    street: "Building 4",
    district: "District",
    city: "City",
    state: "",
    postalCode: "",
    country: "Country",
    countryCode: "",
  });
  const token = createGeocodeConfirmation("user-1", result.address, result);
  assert.equal(verifyGeocodeConfirmation(token, "user-1", result.address).coordinates.lat, 25.1);
  assert.equal(verifyGeocodeConfirmation(token, "user-2", address), null);
});

test("rejects a geocoded address from a different country", async () => {
  process.env.GEOAPIFY_API_KEY = "test-api-key";
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      features: [{
        properties: {
          formatted: "123 Wrong Street, Other City, Wrong Country",
          city: "Other City",
          country: "Wrong Country",
        },
        geometry: { coordinates: [1, 2] },
      }],
    }),
  });
  await assert.rejects(
    geocodeAddress({ street: "123 Wrong Street", city: "City", country: "Country" }),
    /different country/
  );
});

test("tracking geocoding only returns district-level results", async () => {
  process.env.GEOAPIFY_API_KEY = "test-api-key";
  let requestUrl;
  globalThis.fetch = async (url) => {
    requestUrl = new URL(url);
    return {
      ok: true,
      json: async () => ({
        features: [{
          properties: {
            type: "address",
          },
          geometry: {
            coordinates: [55.2, 25.1],
          },
        }],
      }),
    };
  };
  assert.equal(
    await geocodeSafeDistrict({ district: "District", city: "City", country: "Country" }),
    null
  );
  assert.equal(requestUrl.searchParams.has("permanent"), false);
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      features: [{
        properties: {
          type: "district",
        },
        geometry: {
          coordinates: [55.3, 25.2],
        },
      }],
    }),
  });
  assert.deepEqual(
    await geocodeSafeDistrict({ district: "District", city: "City", country: "Country" }),
    { lat: 25.2, lng: 55.3 }
  );
});

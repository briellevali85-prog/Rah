import Hub from "../models/Hub.js";
import { verifiedHubs } from "./hubSeedData.js";

const asCoordinates = (coordinates) => ({
  lat: Number(coordinates?.lat),
  lng: Number(coordinates?.lng),
});

export async function syncVerifiedHubs(updatedBy = null) {
  const results = [];

  for (const location of verifiedHubs) {
    try {
      const coordinates = asCoordinates(location.coordinates);
      if (!Number.isFinite(coordinates.lat) || !Number.isFinite(coordinates.lng)) {
        throw new Error("Verified coordinates are missing.");
      }
      const result = await Hub.updateOne(
        { code: location.code },
        {
          $set: {
            ...location,
            coordinates,
            coordinateStatus: "facility_verified",
            operationalStatus: "active",
            updatedBy,
          },
          $setOnInsert: { createdBy: updatedBy },
        },
        { upsert: true, runValidators: true }
      );
      results.push({
        code: location.code,
        status: result.upsertedCount ? "created" : "updated",
        coordinates,
      });
    } catch (error) {
      results.push({
        code: location.code,
        status: "failed",
        error: error.message,
      });
    }
  }

  return {
    results,
    created: results.filter((result) => result.status === "created").length,
    updated: results.filter((result) => result.status === "updated").length,
    failed: results.filter((result) => result.status === "failed"),
    total: verifiedHubs.length,
  };
}

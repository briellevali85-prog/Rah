import Hub from "../models/Hub.js";
import { verifiedHubs } from "./hubSeedData.js";

export async function syncVerifiedHubs(updatedBy = null) {
  const results = [];

  for (const location of verifiedHubs) {
    try {
      if (!Number.isFinite(location.coordinates?.lat) || !Number.isFinite(location.coordinates?.lng)) {
        throw new Error("Verified coordinates are missing.");
      }
      const result = await Hub.updateOne(
        { code: location.code },
        {
          $set: {
            ...location,
            coordinates: location.coordinates,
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
        coordinates: location.coordinates,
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

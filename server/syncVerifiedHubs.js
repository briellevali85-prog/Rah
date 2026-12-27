import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "./config/database.js";
import { syncVerifiedHubs } from "./services/verifiedHubSync.js";

await connectDB();
const summary = await syncVerifiedHubs();
console.log(JSON.stringify({
  success: summary.failed.length === 0,
  created: summary.created,
  updated: summary.updated,
  failed: summary.failed,
  total: summary.total,
}, null, 2));
await mongoose.disconnect();
if (summary.failed.length) process.exitCode = 1;

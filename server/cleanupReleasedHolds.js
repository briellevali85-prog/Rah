import "dotenv/config";
import { connectDB } from "./config/database.js";
import { cleanupReleasedHolds } from "./services/cleanupReleasedHolds.js";

await connectDB();
const result = await cleanupReleasedHolds();
console.log("Released hold cleanup completed:", result);
process.exit(0);


import "dotenv/config";

import app from "./app.js";
import { connectDB } from "./config/database.js";
import RoutePlan from "./models/RoutePlan.js";
import SupportTicket from "./models/SupportTicket.js";
import UserSession from "./models/UserSession.js";
import { startFrankfurterRefreshSchedule } from "./services/frankfurterService.js";
import { startSupportReminderSchedule } from "./services/supportReminderService.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is required");
    }

    await connectDB();
    await RoutePlan.syncIndexes();
    await SupportTicket.syncIndexes();
    await UserSession.syncIndexes();
    startFrankfurterRefreshSchedule();
    startSupportReminderSchedule();

    app.listen(PORT, () => {
      console.log("--------------------------------");
      console.log("RIHLA GLOBAL API");
      console.log("--------------------------------");
      console.log(`Server: http://localhost:${PORT}`);
      console.log(`Health: http://localhost:${PORT}/api/health`);
      console.log("--------------------------------");
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();

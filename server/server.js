
import "dotenv/config";

import app from "./app.js";
import { connectDB } from "./config/database.js";
import RoutePlan from "./models/RoutePlan.js";
import SupportTicket from "./models/SupportTicket.js";
import UserSession from "./models/UserSession.js";
import User from "./models/User.js";
import Payment from "./models/Payment.js";
import BankAccount from "./models/BankAccount.js";
import CryptoPaymentConfig from "./models/CryptoPaymentConfig.js";
import QuickBankingMethod from "./models/QuickBankingMethod.js";
import AtmDepositConfig from "./models/AtmDepositConfig.js";
import PaymentAuditLog from "./models/PaymentAuditLog.js";
import NotificationTemplate from "./models/NotificationTemplate.js";
import NotificationDelivery from "./models/NotificationDelivery.js";
import { startFrankfurterRefreshSchedule } from "./services/frankfurterService.js";
import { startSupportReminderSchedule } from "./services/supportReminderService.js";
import { ensureNotificationTemplates, startNotificationOutbox } from "./services/notificationService.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is required");
    }

    await connectDB();
    await ensureNotificationTemplates();
    startFrankfurterRefreshSchedule();
    startSupportReminderSchedule();
    startNotificationOutbox();

    app.listen(PORT, "0.0.0.0", () => {
      console.log("--------------------------------");
      console.log("RIHLA GLOBAL API");
      console.log("--------------------------------");
      console.log(`Server: http://localhost:${PORT}`);
      console.log(`Health: http://localhost:${PORT}/api/health`);
      console.log("--------------------------------");
    });

    Promise.all([
      User.syncIndexes(),
      RoutePlan.syncIndexes(),
      SupportTicket.syncIndexes(),
      UserSession.syncIndexes(),
      Payment.syncIndexes(),
      BankAccount.syncIndexes(),
      CryptoPaymentConfig.syncIndexes(),
      QuickBankingMethod.syncIndexes(),
      AtmDepositConfig.syncIndexes(),
      PaymentAuditLog.syncIndexes(),
      NotificationTemplate.syncIndexes(),
      NotificationDelivery.syncIndexes(),
    ]).catch((error) => {
      console.error("Background index synchronization failed:", error.message);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();


import express from "express";
import mongoose from "mongoose";

const router = express.Router();

router.get("/", (req, res) => {
  const databaseStates = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting"
  };

  const databaseStatus =
    databaseStates[mongoose.connection.readyState] || "unknown";

  const healthy = databaseStatus === "connected";

  res.status(healthy ? 200 : 503).json({
    success: healthy,
    application: "RIHLA Global API",
    status: healthy ? "operational" : "database unavailable",
    database: databaseStatus,
    timestamp: new Date().toISOString()
  });
});

export default router;

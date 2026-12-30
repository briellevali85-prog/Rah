
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";

import healthRoutes from "./routes/healthRoutes.js";
import notFound from "./middleware/notFound.js";
import errorHandler from "./middleware/errorHandler.js";
import shipmentRoutes from "./routes/shipmentRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import pricingRoutes from "./routes/pricingRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import paymentConfigRoutes from "./routes/paymentConfigRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import mapsRoutes from "./routes/mapsRoutes.js";
import supportRoutes from "./routes/supportRoutes.js";
import systemRoutes from "./routes/systemRoutes.js";
import hubRoutes from "./routes/hubRoutes.js";
import connectionRoutes from "./routes/connectionRoutes.js";
import routePlanRoutes from "./routes/routePlanRoutes.js";
import movementRoutes from "./routes/movementRoutes.js";
import trackingRoutes from "./routes/trackingRoutes.js";
import customsRoutes from "./routes/customsRoutes.js";
import routeTemplateRoutes from "./routes/routeTemplateRoutes.js";
import customerAccountRoutes from "./routes/customerAccountRoutes.js";
import securityRoutes from "./routes/securityRoutes.js";

const app = express();

app.set("trust proxy", 1);

app.use(helmet());

const allowedClientOrigins = new Set(
  [
    process.env.CLIENT_URL || "http://localhost:5173",
    ...(process.env.CLIENT_ALLOWED_ORIGINS || "").split(","),
  ]
    .join(",")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedClientOrigins.has(origin)) return callback(null, true);
    return callback(Object.assign(new Error("Origin is not allowed."), { status: 403 }));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  credentials: true
}));

app.use(express.json({
  limit: "1mb",
  verify: (req, res, buffer) => {
    req.rawBody = Buffer.from(buffer);
  },
}));
app.use(express.urlencoded({ extended: true }));

if (process.env.NODE_ENV !== "production") {
  app.use(morgan("dev"));
}

app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please wait a moment and try again.",
  },
}));

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to RIHLA Global API",
    version: "1.0.0"
  });
});

app.get("/favicon.ico", (req, res) => res.status(204).end());

app.use("/api/health", healthRoutes);
app.use("/api/shipments", shipmentRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/pricing", pricingRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/payments", paymentConfigRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/maps", mapsRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/system", systemRoutes);
app.use("/api/hubs", hubRoutes);
app.use("/api/connections", connectionRoutes);
app.use("/api/route-plans", routePlanRoutes);
app.use("/api/movements", movementRoutes);
app.use("/api/tracking", trackingRoutes);
app.use("/api/customs", customsRoutes);
app.use("/api/route-templates", routeTemplateRoutes);
app.use("/api/account", customerAccountRoutes);
app.use("/api/security", securityRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;

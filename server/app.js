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

// Trust the reverse proxy used by Render.
app.set("trust proxy", 1);

// --------------------------------------------------
// SECURITY HEADERS
// --------------------------------------------------

app.use(helmet());

// --------------------------------------------------
// CORS CONFIGURATION
// --------------------------------------------------

const allowedClientOrigins = new Set(
  [
    // Production domains
    "https://rihlaworldwide.com",
    "https://www.rihlaworldwide.com",
    "https://support.rihlaworldwide.com",

    // Local development
    "http://localhost:5173",
    "http://127.0.0.1:5173",

    // Additional origins from environment variables
    process.env.CLIENT_URL || "",
    ...(process.env.CLIENT_ALLOWED_ORIGINS || "").split(","),
  ]
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean)
);

const corsOptions = {
  origin(origin, callback) {
    // Allow requests without an Origin header,
    // including server-to-server and health checks.
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = origin.trim().replace(/\/+$/, "");

    if (allowedClientOrigins.has(normalizedOrigin)) {
      return callback(null, true);
    }

    console.warn(`[CORS] Blocked origin: ${origin}`);

    return callback(
      Object.assign(new Error("Origin is not allowed."), {
        status: 403,
      })
    );
  },

  methods: [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
  ],

  allowedHeaders: [
    "Content-Type",
    "Authorization",
  ],

  credentials: true,

  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));

// --------------------------------------------------
// REQUEST BODY PARSING
// --------------------------------------------------

app.use(
  express.json({
    limit: "1mb",

    verify: (req, res, buffer) => {
      req.rawBody = Buffer.from(buffer);
    },
  })
);

app.use(express.urlencoded({ extended: true }));

// --------------------------------------------------
// REQUEST LOGGING
// --------------------------------------------------

if (process.env.NODE_ENV !== "production") {
  app.use(morgan("dev"));
}

// --------------------------------------------------
// API RATE LIMITING
// --------------------------------------------------

app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,

    message: {
      success: false,
      message: "Too many requests. Please wait a moment and try again.",
    },
  })
);

// --------------------------------------------------
// ROOT ENDPOINT
// --------------------------------------------------

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to RIHLA Global API",
    version: "1.0.0",
  });
});

// --------------------------------------------------
// FAVICON
// --------------------------------------------------

app.get("/favicon.ico", (req, res) => {
  res.status(204).end();
});

// --------------------------------------------------
// API ROUTES
// --------------------------------------------------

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

// --------------------------------------------------
// NOT FOUND HANDLER
// --------------------------------------------------

app.use(notFound);

// --------------------------------------------------
// GLOBAL ERROR HANDLER
// --------------------------------------------------

app.use(errorHandler);

// --------------------------------------------------
// EXPORT APPLICATION
// --------------------------------------------------

export default app;
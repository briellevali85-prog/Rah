import express from "express";
import rateLimit from "express-rate-limit";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import {
  beginTotpSetup,
  completeTotpSetup,
  confirmPhoneVerification,
  disableTwoFactor,
  enableSmsTwoFactor,
  listLoginActivity,
  listSessions,
  logoutCurrentSession,
  requestPhoneVerification,
  revokeOtherSessions,
  revokeSession,
} from "../controllers/securityController.js";

const router = express.Router();
const securityLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many security requests. Please try again later." },
});

router.use(authenticate, authorize("customer"));
router.post("/phone/request", securityLimit, requestPhoneVerification);
router.post("/phone/confirm", securityLimit, confirmPhoneVerification);
router.post("/two-factor/authenticator/begin", securityLimit, beginTotpSetup);
router.post("/two-factor/authenticator/confirm", securityLimit, completeTotpSetup);
router.post("/two-factor/sms", securityLimit, enableSmsTwoFactor);
router.post("/two-factor/disable", securityLimit, disableTwoFactor);
router.get("/sessions", listSessions);
router.post("/logout", logoutCurrentSession);
router.delete("/sessions/:sessionId", revokeSession);
router.post("/sessions/revoke-others", securityLimit, revokeOtherSessions);
router.get("/login-activity", listLoginActivity);

export default router;

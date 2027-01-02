import User from "../models/User.js";
import UserSession from "../models/UserSession.js";
import bcrypt from "bcryptjs";
import {
  createRecoveryCodes,
  clearRefreshCookie,
  generateTotpSecret,
  publicSession,
  verifyTotp,
} from "../services/accountSecurityService.js";

const accountAudit = (user, action, detail = "") => {
  user.accountAudit.push({ action, detail, timestamp: new Date() });
  user.accountAudit = user.accountAudit.slice(-100);
};

const verifyPassword = async (req, res) => {
  const user = await User.findById(req.user.id).select("+password");
  if (!user) {
    res.status(404).json({ success: false, message: "Account not found." });
    return null;
  }
  if (typeof req.body.password !== "string"
    || !(await bcrypt.compare(req.body.password, user.password))) {
    res.status(401).json({ success: false, message: "Your current password is incorrect." });
    return null;
  }
  return user;
};

export const beginTotpSetup = async (req, res, next) => {
  try {
    const user = await verifyPassword(req, res);
    if (!user) return;
    user.twoFactorPendingSecret = generateTotpSecret();
    await user.save();
    const account = encodeURIComponent(user.email);
    const issuer = encodeURIComponent(process.env.TOTP_ISSUER || "RIHLA Global");
    return res.json({
      success: true,
      secret: user.twoFactorPendingSecret,
      otpauthUrl: `otpauth://totp/${issuer}:${account}?secret=${user.twoFactorPendingSecret}&issuer=${issuer}&digits=6&period=30`,
    });
  } catch (error) {
    next(error);
  }
};

export const completeTotpSetup = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id)
      .select("+twoFactorPendingSecret +recoveryCodeHashes");
    if (!user?.twoFactorPendingSecret) return res.status(409).json({ success: false, message: "Start authenticator setup first." });
    if (!verifyTotp(user.twoFactorPendingSecret, String(req.body.code || ""))) {
      return res.status(401).json({ success: false, message: "Authenticator code is incorrect." });
    }
    user.totpSecret = user.twoFactorPendingSecret;
    user.twoFactorPendingSecret = "";
    user.twoFactorEnabled = true;
    user.twoFactorMethod = "authenticator";
    accountAudit(user, "two_factor_enabled", "Authenticator app enabled.");
    const recoveryCodes = await createRecoveryCodes(user);
    await user.save();
    return res.json({ success: true, message: "Two-factor authentication enabled.", recoveryCodes });
  } catch (error) {
    next(error);
  }
};

export const disableTwoFactor = async (req, res, next) => {
  try {
    const user = await verifyPassword(req, res);
    if (!user) return;
    user.twoFactorEnabled = false;
    user.totpSecret = "";
    user.twoFactorPendingSecret = "";
    user.recoveryCodeHashes = [];
    user.twoFactorMethod = "authenticator";
    accountAudit(user, "two_factor_disabled");
    await user.save();
    return res.json({ success: true, message: "Two-factor authentication disabled." });
  } catch (error) {
    next(error);
  }
};

export const listSessions = async (req, res, next) => {
  try {
    const sessions = await UserSession.find({
      user: req.user.id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).sort({ lastSeenAt: -1 });
    return res.json({ success: true, sessions: sessions.map((session) => publicSession(session, req.user.sessionId)) });
  } catch (error) {
    next(error);
  }
};

export const revokeSession = async (req, res, next) => {
  try {
    const result = await UserSession.updateOne(
      { user: req.user.id, sessionId: req.params.sessionId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    if (!result.matchedCount) return res.status(404).json({ success: false, message: "Session not found." });
    return res.json({ success: true, message: "Session revoked." });
  } catch (error) {
    next(error);
  }
};

export const revokeOtherSessions = async (req, res, next) => {
  try {
    const user = await verifyPassword(req, res);
    if (!user) return;
    const result = await UserSession.updateMany(
      { user: req.user.id, sessionId: { $ne: req.user.sessionId }, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    accountAudit(user, "sessions_revoked", `${result.modifiedCount} other sessions revoked.`);
    await user.save();
    return res.json({ success: true, message: `${result.modifiedCount} other sessions signed out.` });
  } catch (error) {
    next(error);
  }
};

export const logoutCurrentSession = async (req, res, next) => {
  try {
    await UserSession.updateOne(
      { sessionId: req.user.sessionId, user: req.user.id },
      { $set: { revokedAt: new Date() } }
    );
    clearRefreshCookie(res, req.user.role);
    return res.json({ success: true, message: "Signed out." });
  } catch (error) {
    next(error);
  }
};

export const listLoginActivity = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select("accountAudit");
    return res.json({
      success: true,
      activity: (user?.accountAudit || []).filter((item) =>
        ["login", "two_factor_enabled", "two_factor_disabled", "sessions_revoked", "password_changed"].includes(item.action)
      ).slice(-30).reverse(),
    });
  } catch (error) {
    next(error);
  }
};

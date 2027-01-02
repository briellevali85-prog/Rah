
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { sendOperationsAlert, sendTemplateNotification } from "../services/notificationService.js";
import User from "../models/User.js";
import UserSession from "../models/UserSession.js";
import { isValidE164Phone, isValidEmail } from "../utils/contactValidation.js";
import {
  consumeRecoveryCode,
  clearRefreshCookie,
  createSession,
  createTwoFactorChallenge,
  hashSecurityValue,
  verifyTwoFactorChallenge,
  verifyTotp,
  readCookie,
  refreshCookieName,
  rotateSession,
  setRefreshCookie,
} from "../services/accountSecurityService.js";


export const publicUser = (user) => ({
  id: user._id,
  fullName: user.fullName,
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
  phone: user.phone,
  secondaryPhone: user.secondaryPhone,
  profileImage: user.profileImage,
  countryOfResidence: user.countryOfResidence,
  preferredContactMethod: user.preferredContactMethod,
  role: user.role,
  emailVerified: user.emailVerified,
  phoneVerified: user.phoneVerified,
  twoFactorEnabled: user.twoFactorEnabled,
  twoFactorMethod: user.twoFactorMethod,
  notificationPreferences: user.notificationPreferences,
  notificationCapabilities: {
    email: Boolean(process.env.RESEND_API_KEY && (process.env.EMAIL_FROM || process.env.NOTIFICATION_FROM_EMAIL)) && process.env.EMAIL_ENABLED !== "false",
  },
  deliveryPreferences: user.deliveryPreferences,
  regionalPreferences: user.regionalPreferences,
  businessProfile: user.businessProfile,
  accountClosure: user.accountClosure,
  savedAddresses: user.savedAddresses,
  createdAt: user.createdAt,
});

const establishSession = async (res, user, req) => {
  const session = await createSession(user, req);
  setRefreshCookie(res, user.role, session.refreshToken);
  return session.token;
};

const acceptsCookieOrigin = (req) => {
  const origin = String(req.get("origin") || "").replace(/\/+$/, "");
  if (!origin) return true;
  const allowed = new Set([
    "https://rihlaworldwide.com",
    "https://www.rihlaworldwide.com",
    "https://support.rihlaworldwide.com",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    process.env.CLIENT_URL || "",
    ...(process.env.CLIENT_ALLOWED_ORIGINS || "").split(","),
  ].map((item) => item.trim().replace(/\/+$/, "")).filter(Boolean));
  return allowed.has(origin);
};

export const registerCustomer = async (req, res, next) => {
  try {
    const { fullName, email, phone, password } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Full name, email and password are required.",
      });
    }

    if (
      typeof fullName !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid registration details.",
      });
    }

    const normalizedName = fullName.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (normalizedName.length < 2 || normalizedName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Full name must be between 2 and 100 characters.",
      });
    }

    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }

    const normalizedPhone = typeof phone === "string" ? phone.trim() : "";
    if (
      (phone !== undefined && phone !== null && typeof phone !== "string") ||
      (normalizedPhone && !isValidE164Phone(normalizedPhone))
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid phone number with its country calling code.",
      });
    }

    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({
        success: false,
        message: "Password must be between 8 and 72 characters.",
      });
    }

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      fullName: normalizedName,
      email: normalizedEmail,
      phone: normalizedPhone,
      password: hashedPassword,
      role: "customer",
    });

    const token = await establishSession(res, user, req);
    user.accountAudit.push({
      action: "login",
      detail: `Signed in from ${req.ip || "unknown IP"}.`,
      timestamp: new Date(),
    });
    user.accountAudit = user.accountAudit.slice(-100);
    await user.save();
    const resetDelivery = await sendTemplateNotification({
      eventKey: "welcome",
      eventId: `welcome:${user._id}`,
      recipient: user.email,
      recipientUser: user._id,
      reference: user.email,
      category: "security",
      variables: {
        customerName: user.fullName,
        actionUrl: `${process.env.CLIENT_URL}/account`,
      },
    });
    await sendOperationsAlert({
      eventId: `customer-registered:${user._id}`,
      subject: "New RIHLA customer registration",
      message: `${user.fullName} created a customer account using ${user.email}.`,
      reference: user.email,
    });

    return res.status(201).json({
      success: true,
      message: "Customer account created successfully.",
      token,
      user: publicUser(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    next(error);
  }
};

export const loginCustomer = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatches || user.role !== "customer") {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    if (user.accountStatus !== "active") {
      return res.status(403).json({
        success: false,
        message: "Your account is currently unavailable.",
      });
    }

    if (user.twoFactorEnabled) {
      if (user.twoFactorMethod === "sms") {
        return res.status(409).json({
          success: false,
          code: "SMS_TWO_FACTOR_RETIRED",
          message: "SMS two-factor authentication has been retired. Reset your password, then enable an authenticator app.",
        });
      }
      const challengeToken = createTwoFactorChallenge(user);
      user.twoFactorChallengeHash = hashSecurityValue(challengeToken);
      user.twoFactorChallengeExpires = new Date(Date.now() + 5 * 60 * 1000);
      await user.save();
      return res.status(202).json({
        success: true,
        requiresTwoFactor: true,
        method: user.twoFactorMethod,
        challengeToken,
        message: "Enter the code from your authenticator app or a recovery code.",
      });
    }
    const token = await establishSession(res, user, req);
    user.accountAudit.push({
      action: "login",
      detail: `Signed in from ${req.ip || "unknown IP"}.`,
      timestamp: new Date(),
    });
    user.accountAudit = user.accountAudit.slice(-100);
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      token,
      user: publicUser(user),
    });
  } catch (error) {
    next(error);
  }
};

// Dedicated login for staff and administrators.
export const loginOperations = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    );

    if (
      !passwordMatches ||
      !["staff", "admin"].includes(user.role)
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    if (user.accountStatus !== "active") {
      return res.status(403).json({
        success: false,
        message: "Your operations account is unavailable.",
      });
    }

    const token = await establishSession(res, user, req);
    user.accountAudit.push({ action: "login", detail: `Operations sign-in from ${req.ip || "unknown IP"}.`, timestamp: new Date() });
    user.accountAudit = user.accountAudit.slice(-100);
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Operations login successful.",
      token,
      user: publicUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const getCurrentUser = async (req, res) => {
  const user = await User.findById(req.user.id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: "Account not found.",
    });
  }

  return res.status(200).json({
    success: true,
    user: publicUser(user),
  });
};

export const refreshSession = async (req, res, next) => {
  try {
    if (!acceptsCookieOrigin(req)) return res.status(403).json({ success: false, message: "Origin is not allowed." });
    const scope = String(req.query.scope || "customer");
    if (!["customer", "operations"].includes(scope)) {
      return res.status(400).json({ success: false, message: "Invalid session scope." });
    }
    const cookieRole = scope === "operations" ? "admin" : "customer";
    const refreshToken = readCookie(req, refreshCookieName(cookieRole));
    if (!refreshToken) return res.status(401).json({ success: false, code: "SESSION_REQUIRED", message: "Sign in to continue." });
    const rotated = await rotateSession(refreshToken, scope);
    if (!rotated) {
      clearRefreshCookie(res, cookieRole);
      return res.status(401).json({ success: false, code: "SESSION_EXPIRED", message: "Your session expired. Sign in again." });
    }
    setRefreshCookie(res, rotated.role, rotated.refreshToken);
    return res.json({ success: true, token: rotated.token, user: publicUser(rotated.user) });
  } catch (error) {
    next(error);
  }
};

export const logoutSession = async (req, res, next) => {
  try {
    if (!acceptsCookieOrigin(req)) return res.status(403).json({ success: false, message: "Origin is not allowed." });
    if (req.user) {
      await UserSession.updateOne(
        { sessionId: req.user.sessionId, user: req.user.id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    } else {
      const refreshTokens = [
        readCookie(req, refreshCookieName("customer")),
        readCookie(req, refreshCookieName("admin")),
      ].filter(Boolean);
      if (refreshTokens.length) {
        await UserSession.updateMany(
          { refreshTokenHash: { $in: refreshTokens.map(hashSecurityValue) }, revokedAt: null },
          { $set: { revokedAt: new Date() } }
        );
      }
    }
    clearRefreshCookie(res, "customer");
    clearRefreshCookie(res, "admin");
    return res.json({ success: true, message: "Signed out." });
  } catch (error) {
    next(error);
  }
};

export const completeTwoFactorLogin = async (req, res, next) => {
  try {
    const challengeToken = String(req.body.challengeToken || "");
    const code = String(req.body.code || "").trim();
    let decoded;
    try {
      decoded = verifyTwoFactorChallenge(challengeToken);
    } catch {
      return res.status(400).json({ success: false, message: "Two-factor challenge is invalid or expired." });
    }
    if (decoded.purpose !== "2fa") {
      return res.status(400).json({ success: false, message: "Invalid two-factor challenge." });
    }
    const user = await User.findById(decoded.userId)
      .select("+password +totpSecret +recoveryCodeHashes +twoFactorChallengeHash +twoFactorChallengeExpires");
    if (!user || !user.twoFactorEnabled || user.accountStatus !== "active") {
      return res.status(401).json({ success: false, message: "Unable to complete sign-in." });
    }
    if (user.twoFactorChallengeHash !== hashSecurityValue(challengeToken)
      || !user.twoFactorChallengeExpires
      || user.twoFactorChallengeExpires <= new Date()) {
      return res.status(401).json({ success: false, message: "Two-factor challenge has already been used or expired." });
    }
    let valid = false;
    valid = verifyTotp(user.totpSecret, code);
    if (!valid && code.includes("-")) valid = await consumeRecoveryCode(user, code);
    if (!valid) return res.status(401).json({ success: false, message: "Verification code is invalid or expired." });
    const token = await establishSession(res, user, req);
    user.twoFactorChallengeHash = null;
    user.twoFactorChallengeExpires = null;
    user.accountAudit.push({
      action: "login",
      detail: `Signed in with two-factor authentication from ${req.ip || "unknown IP"}.`,
      timestamp: new Date(),
    });
    user.accountAudit = user.accountAudit.slice(-100);
    await user.save();
    return res.json({ success: true, message: "Login successful.", token, user: publicUser(user) });
  } catch (error) {
    next(error);
  }
};

export const updateCustomerAccount = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });

    if (req.body.phone !== undefined || req.body.email !== undefined || req.body.savedAddresses !== undefined) {
      return res.status(400).json({
        success: false,
        message: "Use the customer profile or address-book endpoints for this change.",
      });
    }
    if (typeof req.body.fullName === "string") user.fullName = req.body.fullName.trim();

    await user.save();
    return res.json({ success: true, message: "Account updated.", user: publicUser(user) });
  } catch (error) { next(error); }
};

export const requestPasswordReset = async (req, res, next) => {
  try {
    const rawEmail = req.body.email;
    if (!isValidEmail(rawEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }
    const email = rawEmail.trim().toLowerCase();
    if (
      process.env.NODE_ENV === "production" &&
      (!process.env.RESEND_API_KEY || !(process.env.EMAIL_SECURITY_FROM || process.env.EMAIL_FROM || process.env.NOTIFICATION_FROM_EMAIL)
        || process.env.EMAIL_ENABLED === "false")
    ) {
      return res.status(503).json({
        success: false,
        message: "Password reset email is not configured. Contact support.",
      });
    }
    const user = await User.findOne({ email }).select("+passwordResetTokenHash +passwordResetExpires");

    if (!user) {
      return res.status(404).json({
        success: false,
        code: "ACCOUNT_NOT_FOUND",
        message: "No RIHLA account exists for this email. Create an account to continue.",
      });
    }

    {
      const rawToken = crypto.randomBytes(32).toString("hex");
      user.passwordResetTokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();
      if (process.env.NODE_ENV === "production") {
        try {
          const resetUrl = `${process.env.CLIENT_URL || "http://localhost:5173"}/account/reset-password?token=${encodeURIComponent(rawToken)}`;
          await sendTemplateNotification({
            eventKey: "password_reset",
            eventId: `password-reset:${user._id}:${user.passwordResetExpires.toISOString()}`,
            recipient: user.email,
            recipientUser: user._id,
            reference: user.email,
            category: "security",
            variables: { actionUrl: resetUrl },
            essential: true,
          });
          if (resetDelivery?.status === "failed") {
            throw Object.assign(new Error("Password reset email could not be queued."), { status: 502 });
          }
        } catch (error) {
          user.passwordResetTokenHash = null;
          user.passwordResetExpires = null;
          await user.save();
          return res.status(error.status || 502).json({
            success: false,
            message: error.message || "Password reset email could not be sent.",
          });
        }
      }
      return res.json({
        success: true,
        message: "Password reset instructions have been sent to your email.",
        developmentResetToken: process.env.NODE_ENV === "production" ? undefined : rawToken
      });
    }
  } catch (error) { next(error); }
};

export const resetPassword = async (req, res, next) => {
  try {
    const tokenHash = crypto.createHash("sha256").update(String(req.body.token || "")).digest("hex");
    const password = String(req.body.password || "");
    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({ success: false, message: "Password must be between 8 and 72 characters." });
    }

    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpires: { $gt: new Date() }
    }).select("+passwordResetTokenHash +passwordResetExpires");

    if (!user) return res.status(400).json({ success: false, message: "Reset link is invalid or expired." });
    user.password = await bcrypt.hash(password, 12);
    user.passwordResetTokenHash = null;
    user.passwordResetExpires = null;
    user.twoFactorEnabled = false;
    user.twoFactorMethod = "authenticator";
    user.totpSecret = "";
    user.twoFactorPendingSecret = "";
    user.recoveryCodeHashes = [];
    await user.save();
    await UserSession.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    await sendTemplateNotification({
      eventKey: "password_changed",
      eventId: `password-reset:${user._id}:${Date.now()}`,
      recipient: user.email,
      recipientUser: user._id,
      reference: user.email,
      category: "security",
      variables: { customerName: user.fullName, eventDate: new Date().toLocaleString() },
      essential: true,
    });

    return res.json({ success: true, message: "Password reset successfully." });
  } catch (error) { next(error); }
};

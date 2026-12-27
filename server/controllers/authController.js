
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { sendEmail } from "../services/notificationService.js";
import User from "../models/User.js";
import { isValidE164Phone, isValidEmail } from "../utils/contactValidation.js";
import {
  consumeRecoveryCode,
  createSession,
  createTwoFactorChallenge,
  hashSecurityValue,
  sendPhoneOtp,
  verifyTwoFactorChallenge,
  verifyTotp,
  verifyPhoneOtp,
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
    email: Boolean(process.env.RESEND_API_KEY && process.env.NOTIFICATION_FROM_EMAIL),
    sms: Boolean(process.env.BIRD_API_TOKEN && process.env.BIRD_SMS_FROM),
    whatsapp: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_TEMPLATE_NAME),
  },
  deliveryPreferences: user.deliveryPreferences,
  regionalPreferences: user.regionalPreferences,
  businessProfile: user.businessProfile,
  accountClosure: user.accountClosure,
  savedAddresses: user.savedAddresses,
  createdAt: user.createdAt,
});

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

    const token = await createSession(user, req);
    user.accountAudit.push({
      action: "login",
      detail: `Signed in from ${req.ip || "unknown IP"}.`,
      timestamp: new Date(),
    });
    user.accountAudit = user.accountAudit.slice(-100);
    await user.save();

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
        await sendPhoneOtp(user, "login");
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
        message: user.twoFactorMethod === "sms"
          ? "A verification code was sent by SMS."
          : "Enter the code from your authenticator app or a recovery code.",
      });
    }
    const token = await createSession(user, req);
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

    const token = await createSession(user, req);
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
      .select("+password +totpSecret +recoveryCodeHashes +twoFactorSmsHash +twoFactorSmsExpires +twoFactorSmsAttempts +twoFactorChallengeHash +twoFactorChallengeExpires");
    if (!user || !user.twoFactorEnabled || user.accountStatus !== "active") {
      return res.status(401).json({ success: false, message: "Unable to complete sign-in." });
    }
    if (user.twoFactorChallengeHash !== hashSecurityValue(challengeToken)
      || !user.twoFactorChallengeExpires
      || user.twoFactorChallengeExpires <= new Date()) {
      return res.status(401).json({ success: false, message: "Two-factor challenge has already been used or expired." });
    }
    let valid = false;
    if (user.twoFactorMethod === "sms") {
      valid = await verifyPhoneOtp(user, code, "login");
      if (!valid && code.includes("-")) valid = await consumeRecoveryCode(user, code);
    } else {
      valid = verifyTotp(user.totpSecret, code);
      if (!valid && code.includes("-")) valid = await consumeRecoveryCode(user, code);
    }
    if (!valid) return res.status(401).json({ success: false, message: "Verification code is invalid or expired." });
    const token = await createSession(user, req);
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
      (!process.env.RESEND_API_KEY || !process.env.NOTIFICATION_FROM_EMAIL)
    ) {
      return res.status(503).json({
        success: false,
        message: "Password reset email is not configured. Contact support.",
      });
    }
    const user = await User.findOne({ email }).select("+passwordResetTokenHash +passwordResetExpires");

    if (user) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      user.passwordResetTokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();
      if (process.env.NODE_ENV === "production") {
        try {
          const resetUrl = `${process.env.CLIENT_URL || "http://localhost:5173"}/account/reset-password?token=${encodeURIComponent(rawToken)}`;
          await sendEmail(
            user.email,
            "Reset your RIHLA Global password",
            `Use this one-time link within 60 minutes to reset your password:\n\n${resetUrl}`
          );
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
        message: "If the account exists, password reset instructions have been queued.",
        developmentResetToken: process.env.NODE_ENV === "production" ? undefined : rawToken
      });
    }

    return res.json({ success: true, message: "If the account exists, password reset instructions have been queued." });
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
    await user.save();

    return res.json({ success: true, message: "Password reset successfully." });
  } catch (error) { next(error); }
};

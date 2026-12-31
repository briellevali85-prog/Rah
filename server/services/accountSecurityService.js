import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import UserSession from "../models/UserSession.js";
import User from "../models/User.js";
import { sendNotification } from "./notificationService.js";

const base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const hash = (value) => crypto.createHash("sha256").update(String(value)).digest("hex");
const decodeBase32 = (value) => {
  let bits = "";
  for (const char of value.replace(/=+$/, "").toUpperCase()) {
    const index = base32Alphabet.indexOf(char);
    if (index < 0) continue;
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) {
    bytes.push(Number.parseInt(bits.slice(index, index + 8), 2));
  }
  return Buffer.from(bytes);
};
const encodeBase32 = (buffer) => {
  let bits = "";
  for (const byte of buffer) bits += byte.toString(2).padStart(8, "0");
  let output = "";
  for (let index = 0; index < bits.length; index += 5) {
    output += base32Alphabet[Number.parseInt(bits.slice(index, index + 5).padEnd(5, "0"), 2)];
  }
  return output;
};

export const generateOtp = () => String(crypto.randomInt(100000, 1000000));
export const generateTotpSecret = () => encodeBase32(crypto.randomBytes(20));
export const totpCode = (secret, timestamp = Date.now(), offset = 0) => {
  const counter = Math.floor(timestamp / 30000) + offset;
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac("sha1", decodeBase32(secret)).update(buffer).digest();
  const start = hmac[hmac.length - 1] & 15;
  const number = hmac.readUInt32BE(start) & 0x7fffffff;
  return String(number % 1000000).padStart(6, "0");
};
export const verifyTotp = (secret, code) =>
  /^\d{6}$/.test(String(code || "")) && [-2, -1, 0, 1, 2].some((offset) =>
    crypto.timingSafeEqual(Buffer.from(totpCode(secret, Date.now(), offset)), Buffer.from(String(code)))
  );

export const createTwoFactorChallenge = (user) => jwt.sign(
  { userId: String(user._id), purpose: "2fa" },
  process.env.JWT_SECRET,
  { expiresIn: "5m" }
);
export const verifyTwoFactorChallenge = (token) => jwt.verify(token, process.env.JWT_SECRET);
export const hashSecurityValue = hash;

const accessTokenMinutes = () => Math.min(60, Math.max(5, Number(process.env.ACCESS_TOKEN_MINUTES || 15)));
const sessionLifetimeDays = () => Math.min(365, Math.max(1, Number(process.env.JWT_SESSION_DAYS || 30)));
const accessTokenFor = (user, sessionId) => jwt.sign(
  { userId: String(user._id), sessionId, purpose: "access" },
  process.env.JWT_SECRET,
  { expiresIn: `${accessTokenMinutes()}m`, issuer: "rihla-auth", audience: "rihla-api" }
);

export const refreshCookieName = (role) =>
  ["staff", "admin"].includes(role) ? "rihla_operations_refresh" : "rihla_customer_refresh";

export const refreshCookieOptions = (role) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api/auth",
  maxAge: sessionLifetimeDays() * 24 * 60 * 60 * 1000,
  ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
  name: refreshCookieName(role),
});

export function setRefreshCookie(res, role, token) {
  const options = refreshCookieOptions(role);
  const { name, ...cookieOptions } = options;
  res.cookie(name, token, cookieOptions);
}

export function clearRefreshCookie(res, role) {
  const options = refreshCookieOptions(role);
  const { name, maxAge: _maxAge, ...cookieOptions } = options;
  res.clearCookie(name, cookieOptions);
}

export function readCookie(req, name) {
  return String(req.headers.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1) || "";
}

export async function createSession(user, req) {
  const sessionId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + sessionLifetimeDays() * 24 * 60 * 60 * 1000);
  const token = accessTokenFor(user, sessionId);
  const refreshToken = crypto.randomBytes(48).toString("base64url");
  await UserSession.create({
    user: user._id,
    sessionId,
    tokenHash: hash(token),
    refreshTokenHash: hash(refreshToken),
    role: user.role,
    ipAddress: req.ip || "",
    userAgent: String(req.headers["user-agent"] || "").slice(0, 500),
    expiresAt,
  });
  return { token, refreshToken };
}

export async function rotateSession(refreshToken, role) {
  const refreshHash = hash(refreshToken);
  const session = await UserSession.findOne({
    refreshTokenHash: refreshHash,
    role: { $in: role === "operations" ? ["staff", "admin"] : ["customer"] },
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });
  if (!session) return null;
  const user = await User.findById(session.user);
  if (!user || user.accountStatus !== "active") return null;
  const nextAccessToken = accessTokenFor(user, session.sessionId);
  const nextRefreshToken = crypto.randomBytes(48).toString("base64url");
  const rotated = await UserSession.findOneAndUpdate(
    { _id: session._id, refreshTokenHash: refreshHash, revokedAt: null },
    {
      $set: {
        tokenHash: hash(nextAccessToken),
        refreshTokenHash: hash(nextRefreshToken),
        lastSeenAt: new Date(),
      },
    },
    { new: true }
  );
  if (!rotated) return null;
  return { user, role: rotated.role, token: nextAccessToken, refreshToken: nextRefreshToken };
}

export async function validateSession(token, decoded) {
  if (!decoded.sessionId) return null;
  return UserSession.findOneAndUpdate(
    {
      sessionId: decoded.sessionId,
      tokenHash: hash(token),
      user: decoded.userId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { $set: { lastSeenAt: new Date() } },
    { new: true }
  );
}

export async function sendPhoneOtp(user, purpose) {
  const code = generateOtp();
  const field = purpose === "verification" ? "phoneVerification" : "twoFactorSms";
  user[`${field}Hash`] = hash(code);
  user[`${field}Expires`] = new Date(Date.now() + 10 * 60 * 1000);
  user[`${field}Attempts`] = 0;
  await user.save();
  await sendNotification(
    user,
    "sms",
    "RIHLA verification",
    `Your RIHLA ${purpose === "verification" ? "phone verification" : "sign-in"} code is ${code}. It expires in 10 minutes.`
  );
}

export async function verifyPhoneOtp(user, code, purpose) {
  const field = purpose === "verification" ? "phoneVerification" : "twoFactorSms";
  if (!user[`${field}Hash`] || !user[`${field}Expires`] || user[`${field}Expires`] <= new Date()) return false;
  if (user[`${field}Attempts`] >= 5) return false;
  user[`${field}Attempts`] += 1;
  const valid = crypto.timingSafeEqual(
    Buffer.from(user[`${field}Hash`]),
    Buffer.from(hash(code))
  );
  if (valid) {
    user[`${field}Hash`] = null;
    user[`${field}Expires`] = null;
    user[`${field}Attempts`] = 0;
  }
  await user.save();
  return valid;
}

export async function createRecoveryCodes(user) {
  const plain = Array.from({ length: 10 }, () =>
    crypto.randomBytes(5).toString("hex").toUpperCase().match(/.{1,4}/g).join("-")
  );
  user.recoveryCodeHashes = await Promise.all(plain.map((code) => bcrypt.hash(code, 10)));
  await user.save();
  return plain;
}

export async function consumeRecoveryCode(user, code) {
  for (let index = 0; index < user.recoveryCodeHashes.length; index += 1) {
    if (await bcrypt.compare(String(code), user.recoveryCodeHashes[index])) {
      user.recoveryCodeHashes.splice(index, 1);
      await user.save();
      return true;
    }
  }
  return false;
}

export const publicSession = (session, currentSessionId) => ({
  id: session.sessionId,
  current: session.sessionId === currentSessionId,
  ipAddress: session.ipAddress,
  userAgent: session.userAgent,
  createdAt: session.createdAt,
  lastSeenAt: session.lastSeenAt,
  expiresAt: session.expiresAt,
});

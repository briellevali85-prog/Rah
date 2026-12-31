
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { validateSession } from "../services/accountSecurityService.js";

export const authenticate = async (req, res, next) => {
  try {
    const authorization = req.headers.authorization;

    if (!authorization || !authorization.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const token = authorization.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token.",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      issuer: "rihla-auth",
      audience: "rihla-api",
    });
    if (decoded.purpose !== "access") return res.status(401).json({ success: false, message: "Invalid authentication token." });
    const session = await validateSession(token, decoded);
    if (!session) {
      return res.status(401).json({ success: false, message: "Session expired or was revoked." });
    }

    const user = await User.findById(decoded.userId);

    if (!user || user.accountStatus !== "active") {
      return res.status(401).json({
        success: false,
        message: "Your account is unavailable.",
      });
    }

    req.user = {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      sessionId: session.sessionId,
    };

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token.",
    });
  }
};

export const optionalAuthenticate = async (req, res, next) => {
  const authorization = req.headers.authorization;
  if (!authorization || !authorization.startsWith("Bearer ")) return next();

  try {
    const token = authorization.split(" ")[1];
    if (!token) return next();
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      issuer: "rihla-auth",
      audience: "rihla-api",
    });
    if (decoded.purpose !== "access") return next();
    const session = await validateSession(token, decoded);
    if (!session) return next();
    const user = await User.findById(decoded.userId);
    if (user?.accountStatus === "active") {
      req.user = {
        id: user._id.toString(),
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        sessionId: session.sessionId,
      };
    }
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return next();
    return next(error);
  }
};

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource.",
      });
    }

    next();
  };
};

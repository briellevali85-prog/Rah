import mongoose from "mongoose";

const userSessionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  sessionId: { type: String, required: true, unique: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  refreshTokenHash: { type: String, index: true, unique: true, sparse: true },
  role: { type: String, enum: ["customer", "staff", "admin"], required: true },
  ipAddress: { type: String, trim: true, maxlength: 200, default: "" },
  userAgent: { type: String, trim: true, maxlength: 500, default: "" },
  createdAt: { type: Date, default: Date.now },
  lastSeenAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
}, { timestamps: false });

userSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("UserSession", userSessionSchema);

import mongoose from "mongoose";

const notificationTemplateSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, trim: true, lowercase: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  category: {
    type: String,
    required: true,
    enum: ["security", "booking", "shipment", "payment", "support", "operations"],
  },
  sender: {
    type: String,
    required: true,
    enum: ["general", "security", "billing", "support", "operations"],
    default: "general",
  },
  subject: { type: String, required: true, trim: true, maxlength: 200 },
  text: { type: String, required: true, maxlength: 20000 },
  enabled: { type: Boolean, default: true, index: true },
  essential: { type: Boolean, default: false },
  variables: { type: [String], default: [] },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
}, { timestamps: true });

export default mongoose.model("NotificationTemplate", notificationTemplateSchema);

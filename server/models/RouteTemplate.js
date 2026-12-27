import mongoose from "mongoose";

const routeTemplateSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 1000, default: "" },
  originHub: { type: String, required: true, uppercase: true, trim: true },
  destinationHub: { type: String, required: true, uppercase: true, trim: true },
  stops: { type: Array, required: true, default: [] },
  active: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
}, { timestamps: true });

export default mongoose.model("RouteTemplate", routeTemplateSchema);

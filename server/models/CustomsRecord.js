import mongoose from "mongoose";

const customsRecordSchema = new mongoose.Schema({
  shipment: { type: mongoose.Schema.Types.ObjectId, ref: "Shipment", required: true, index: true },
  routePlan: { type: mongoose.Schema.Types.ObjectId, ref: "RoutePlan", required: true, index: true },
  location: { type: mongoose.Schema.Types.ObjectId, ref: "Hub", required: true },
  stopSequence: { type: Number, required: true, min: 1 },
  processType: { type: String, enum: ["export", "import", "transit"], required: true },
  status: {
    type: String,
    enum: ["pending", "documents_required", "processing", "inspection", "released", "held", "rejected"],
    default: "pending",
    index: true
  },
  documents: [{ type: String, trim: true, maxlength: 200 }],
  notes: { type: String, trim: true, maxlength: 3000, default: "" },
  history: [{
    status: { type: String, required: true },
    notes: { type: String, trim: true, maxlength: 2000, default: "" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    timestamp: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

customsRecordSchema.index({ shipment: 1, routePlan: 1, stopSequence: 1 }, { unique: true });

export default mongoose.model("CustomsRecord", customsRecordSchema);

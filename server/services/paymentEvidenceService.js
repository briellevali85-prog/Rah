import mongoose from "mongoose";

const allowedTypes = new Set(["image/jpeg", "image/png", "application/pdf"]);
export const MAX_PAYMENT_EVIDENCE_BYTES = 8 * 1024 * 1024;

export function validatePaymentEvidence(file) {
  if (!file) return "Choose a payment receipt to upload.";
  if (!allowedTypes.has(file.mimetype)) return "Use a JPG, PNG, or PDF receipt.";
  if (!file.buffer?.length || file.buffer.length > MAX_PAYMENT_EVIDENCE_BYTES) {
    return "The receipt must be smaller than 8 MB.";
  }
  return null;
}

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
  bucketName: "paymentEvidence",
});

export async function storePaymentEvidence(file, metadata) {
  const error = validatePaymentEvidence(file);
  if (error) throw Object.assign(new Error(error), { status: 400 });
  const filename = String(file.originalname || "payment-receipt")
    .replace(/[^\w.\- ()]/g, "_")
    .slice(0, 255);
  const upload = bucket().openUploadStream(filename, {
    contentType: file.mimetype,
    metadata,
  });
  upload.end(file.buffer);
  await new Promise((resolve, reject) => {
    upload.on("finish", resolve);
    upload.on("error", reject);
  });
  return {
    fileName: filename,
    fileSize: file.size,
    mimeType: file.mimetype,
    gridFsId: upload.id,
  };
}

export async function findPaymentEvidence(fileId) {
  const files = await bucket().find({ _id: new mongoose.Types.ObjectId(fileId) }).toArray();
  return files[0] || null;
}

export function openPaymentEvidence(fileId) {
  return bucket().openDownloadStream(new mongoose.Types.ObjectId(fileId));
}

import mongoose from "mongoose";

const allowedTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

export const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;

export function validateSupportAttachment(file) {
  if (!file) return "Choose a file to upload.";
  if (!allowedTypes.has(file.mimetype)) return "Use a JPG, PNG, WEBP, PDF, TXT, DOCX or XLSX file.";
  if (!file.buffer?.length || file.buffer.length > MAX_ATTACHMENT_BYTES) {
    return "Each attachment must be between 1 byte and 8 MB.";
  }
  return null;
}

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
  bucketName: "supportAttachments",
});

export async function storeSupportAttachment(file, metadata) {
  const validationError = validateSupportAttachment(file);
  if (validationError) throw Object.assign(new Error(validationError), { status: 400 });
  const safeName = String(file.originalname || "attachment")
    .replace(/[^\w.\- ()]/g, "_")
    .slice(0, 255);
  const upload = bucket().openUploadStream(safeName, {
    contentType: file.mimetype,
    metadata,
  });
  upload.end(file.buffer);
  await new Promise((resolve, reject) => {
    upload.on("finish", resolve);
    upload.on("error", reject);
  });
  return {
    fileId: upload.id,
    filename: safeName,
    contentType: file.mimetype,
    size: file.size,
  };
}

export function openSupportAttachment(fileId) {
  return bucket().openDownloadStream(new mongoose.Types.ObjectId(fileId));
}

export async function findSupportAttachment(fileId) {
  const files = await bucket().find({ _id: new mongoose.Types.ObjectId(fileId) }).toArray();
  return files[0] || null;
}

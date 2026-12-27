import express from "express";
import rateLimit from "express-rate-limit";
import multer from "multer";
import {
  createBulkQuoteRequest,
  createSupportTicket,
  getMySupportTickets,
  listBulkQuoteRequests,
  listSupportTickets,
  lookupSupportTicket,
  updateBulkQuoteRequest,
  updateSupportTicketStatus,
  getSupportConversation,
  sendSupportMessage,
  addSupportInternalNote,
  getSupportOverview,
  downloadSupportAttachment,
  getHoldSupportDraft,
  createHoldSupportTicket,
} from "../controllers/supportController.js";
import { authenticate, authorize, optionalAuthenticate } from "../middleware/authMiddleware.js";

const router = express.Router();
const ticketLookupLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many verification attempts. Please try again later." },
});
const submissionLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many submissions. Please try again later." },
});
const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
});

router.post("/tickets", submissionLimit, optionalAuthenticate, attachmentUpload.single("attachment"), createSupportTicket);
router.post("/tickets/lookup", ticketLookupLimit, lookupSupportTicket);
router.get("/tickets/mine", authenticate, authorize("customer"), getMySupportTickets);
router.get("/shipments/:trackingNumber/hold-draft", authenticate, authorize("customer"), getHoldSupportDraft);
router.post("/shipments/:trackingNumber/hold-ticket", authenticate, authorize("customer"), createHoldSupportTicket);
router.get("/tickets", authenticate, authorize("staff", "admin"), listSupportTickets);
router.patch("/tickets/:ticketNumber/status", authenticate, authorize("staff", "admin"), updateSupportTicketStatus);
router.get("/overview", authenticate, authorize("staff", "admin"), getSupportOverview);
router.get("/tickets/:ticketNumber/conversation", optionalAuthenticate, getSupportConversation);
router.post("/tickets/:ticketNumber/messages", optionalAuthenticate, attachmentUpload.single("attachment"), sendSupportMessage);
router.post("/tickets/:ticketNumber/internal-notes", authenticate, authorize("staff", "admin"), addSupportInternalNote);
router.get("/tickets/:ticketNumber/attachments/:fileId", optionalAuthenticate, downloadSupportAttachment);

router.post("/bulk-quote-requests", submissionLimit, optionalAuthenticate, createBulkQuoteRequest);
router.get("/bulk-quote-requests", authenticate, authorize("staff", "admin"), listBulkQuoteRequests);
router.patch("/bulk-quote-requests/:requestNumber", authenticate, authorize("staff", "admin"), updateBulkQuoteRequest);

export default router;

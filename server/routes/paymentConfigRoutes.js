import express from "express";
import multer from "multer";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import {
  // Bank accounts
  getBankAccounts,
  getBankAccountById,
  createBankAccount,
  updateBankAccount,
  deleteBankAccount,
  // Crypto configs
  getCryptoConfigs,
  getCryptoConfigById,
  createCryptoConfig,
  updateCryptoConfig,
  deleteCryptoConfig,
  // Quick banking methods
  getQuickBankingMethods,
  getQuickBankingMethodById,
  createQuickBankingMethod,
  updateQuickBankingMethod,
  deleteQuickBankingMethod,
  // ATM deposit configs
  getAtmDepositConfigs,
  getAtmDepositConfigById,
  createAtmDepositConfig,
  updateAtmDepositConfig,
  deleteAtmDepositConfig,
  // Customer-facing
  getAvailablePaymentMethods,
  createPayment,
  getPaymentById,
  getCustomerPayments,
  submitPaymentEvidence,
  downloadPaymentEvidence,
  // Admin payment management
  getAllPayments,
  getPendingPayments,
  verifyPayment,
  rejectPayment,
  getPaymentAuditLog,
  generateReceipt,
  downloadReceipt,
  refundPayment,
} from "../controllers/paymentConfigController.js";

const router = express.Router();
const evidenceUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } });

// All routes require authentication
router.use(authenticate);

// ============ CUSTOMER-FACING ROUTES ============

// Get available payment methods for customer's country/currency
router.get("/methods", getAvailablePaymentMethods);

// Create a new payment
router.post("/", createPayment);

// Get customer's payment history
router.get("/my", getCustomerPayments);

// Get specific payment
router.get("/:id", getPaymentById);
router.get("/records/:id/receipt", downloadReceipt);

// Submit payment evidence (transaction reference, receipt upload)
router.post("/:id/evidence", evidenceUpload.single("receipt"), submitPaymentEvidence);
router.get("/:id/evidence/:fileId", downloadPaymentEvidence);

// ============ ADMIN CONFIGURATION ROUTES ============

// Bank Accounts
router.get("/config/bank-accounts", authorize("staff", "admin"), getBankAccounts);
router.get("/config/bank-accounts/:id", authorize("staff", "admin"), getBankAccountById);
router.post("/config/bank-accounts", authorize("staff", "admin"), createBankAccount);
router.put("/config/bank-accounts/:id", authorize("staff", "admin"), updateBankAccount);
router.delete("/config/bank-accounts/:id", authorize("staff", "admin"), deleteBankAccount);

// Crypto Payment Configs
router.get("/config/crypto", authorize("staff", "admin"), getCryptoConfigs);
router.get("/config/crypto/:id", authorize("staff", "admin"), getCryptoConfigById);
router.post("/config/crypto", authorize("staff", "admin"), createCryptoConfig);
router.put("/config/crypto/:id", authorize("staff", "admin"), updateCryptoConfig);
router.delete("/config/crypto/:id", authorize("staff", "admin"), deleteCryptoConfig);

// Quick Banking Methods
router.get("/config/quick-banking", authorize("staff", "admin"), getQuickBankingMethods);
router.get("/config/quick-banking/:id", authorize("staff", "admin"), getQuickBankingMethodById);
router.post("/config/quick-banking", authorize("staff", "admin"), createQuickBankingMethod);
router.put("/config/quick-banking/:id", authorize("staff", "admin"), updateQuickBankingMethod);
router.delete("/config/quick-banking/:id", authorize("staff", "admin"), deleteQuickBankingMethod);

// ATM Deposit Configs
router.get("/config/atm-deposit", authorize("staff", "admin"), getAtmDepositConfigs);
router.get("/config/atm-deposit/:id", authorize("staff", "admin"), getAtmDepositConfigById);
router.post("/config/atm-deposit", authorize("staff", "admin"), createAtmDepositConfig);
router.put("/config/atm-deposit/:id", authorize("staff", "admin"), updateAtmDepositConfig);
router.delete("/config/atm-deposit/:id", authorize("staff", "admin"), deleteAtmDepositConfig);

// ============ ADMIN PAYMENT MANAGEMENT ============

// Get all payments (with filters)
router.get("/admin/all", authorize("staff", "admin"), getAllPayments);

// Get pending payments for verification
router.get("/admin/pending", authorize("staff", "admin"), getPendingPayments);

// Verify a payment
router.post("/admin/:id/verify", authorize("staff", "admin"), verifyPayment);

// Reject a payment
router.post("/admin/:id/reject", authorize("staff", "admin"), rejectPayment);

// Get payment audit log
router.get("/admin/:id/audit", authorize("staff", "admin"), getPaymentAuditLog);

// Generate receipt
router.post("/admin/:id/receipt", authorize("staff", "admin"), generateReceipt);
router.post("/admin/:id/refund", authorize("staff", "admin"), refundPayment);

export default router;
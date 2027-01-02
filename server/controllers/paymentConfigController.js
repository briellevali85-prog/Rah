import BankAccount from "../models/BankAccount.js";
import CryptoPaymentConfig from "../models/CryptoPaymentConfig.js";
import QuickBankingMethod from "../models/QuickBankingMethod.js";
import AtmDepositConfig from "../models/AtmDepositConfig.js";
import Payment from "../models/Payment.js";
import PaymentAuditLog from "../models/PaymentAuditLog.js";
import Shipment from "../models/Shipment.js";
import { storePaymentEvidence, findPaymentEvidence, openPaymentEvidence } from "../services/paymentEvidenceService.js";
import { sendOperationsAlert, sendTemplateNotification } from "../services/notificationService.js";

const generatePaymentReference = () => {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `RIHLA-${timestamp}-${random}`;
};

const logAudit = async (paymentId, action, performedBy, performedByRole, previousStatus, newStatus, details = {}) => {
  try {
    await PaymentAuditLog.create({
      payment: paymentId,
      action,
      performedBy,
      performedByRole,
      previousStatus,
      newStatus,
      details,
    });
  } catch (error) {
    console.error("Failed to log payment audit:", error);
  }
};

// ============ BANK ACCOUNTS ============

export const getBankAccounts = async (req, res, next) => {
  try {
    const { status, country, currency } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (country) filter.availableCountries = country.toUpperCase();
    if (currency) filter.supportedCurrency = currency.toUpperCase();

    const accounts = await BankAccount.find(filter)
      .sort({ displayOrder: 1, createdAt: -1 })
      .lean();

    return res.json({ success: true, accounts });
  } catch (error) {
    return next(error);
  }
};

export const getBankAccountById = async (req, res, next) => {
  try {
    const account = await BankAccount.findById(req.params.id).lean();
    if (!account) return res.status(404).json({ success: false, message: "Bank account not found." });
    return res.json({ success: true, account });
  } catch (error) {
    return next(error);
  }
};

export const createBankAccount = async (req, res, next) => {
  try {
    const {
      bankName,
      accountHolderName,
      accountNumber,
      iban,
      swiftBic,
      bankCountry,
      supportedCurrency,
      paymentInstructions,
      status,
      availableCountries,
      minAmount,
      maxAmount,
      displayOrder,
    } = req.body;

    if (!bankName || !accountHolderName || !accountNumber || !bankCountry || !supportedCurrency) {
      return res.status(400).json({ success: false, message: "Required fields: bankName, accountHolderName, accountNumber, bankCountry, supportedCurrency" });
    }

    const account = await BankAccount.create({
      bankName,
      accountHolderName,
      accountNumber,
      iban: iban || "",
      swiftBic: swiftBic || "",
      bankCountry: bankCountry.toUpperCase(),
      supportedCurrency: supportedCurrency.toUpperCase(),
      paymentInstructions: paymentInstructions || "",
      status: status || "active",
      availableCountries: availableCountries || [],
      minAmount: minAmount || 0,
      maxAmount: maxAmount || null,
      displayOrder: displayOrder || 0,
      createdBy: req.user.id,
      updatedBy: req.user.id,
    });

    return res.status(201).json({ success: true, account });
  } catch (error) {
    return next(error);
  }
};

export const updateBankAccount = async (req, res, next) => {
  try {
    const updates = { ...req.body, updatedBy: req.user.id };
    delete updates.createdBy;
    delete updates.createdAt;
    delete updates.updatedAt;

    const account = await BankAccount.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!account) return res.status(404).json({ success: false, message: "Bank account not found." });

    return res.json({ success: true, account });
  } catch (error) {
    return next(error);
  }
};

export const deleteBankAccount = async (req, res, next) => {
  try {
    const account = await BankAccount.findByIdAndDelete(req.params.id);
    if (!account) return res.status(404).json({ success: false, message: "Bank account not found." });
    return res.json({ success: true, message: "Bank account deleted." });
  } catch (error) {
    return next(error);
  }
};

// ============ CRYPTO PAYMENT CONFIGS ============

export const getCryptoConfigs = async (req, res, next) => {
  try {
    const { status, currency, country } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (currency) filter.supportedCurrency = currency.toUpperCase();
    if (country) filter.availableCountries = country.toUpperCase();

    const configs = await CryptoPaymentConfig.find(filter)
      .sort({ displayOrder: 1, createdAt: -1 })
      .lean();

    return res.json({ success: true, configs });
  } catch (error) {
    return next(error);
  }
};

export const getCryptoConfigById = async (req, res, next) => {
  try {
    const config = await CryptoPaymentConfig.findById(req.params.id).lean();
    if (!config) return res.status(404).json({ success: false, message: "Crypto config not found." });
    return res.json({ success: true, config });
  } catch (error) {
    return next(error);
  }
};

export const createCryptoConfig = async (req, res, next) => {
  try {
    const {
      asset,
      network,
      receivingAddress,
      conversionRate,
      qrCodeUrl,
      supportedCurrency,
      minAmount,
      maxAmount,
      requiredConfirmations,
      paymentExpiryMinutes,
      status,
      availableCountries,
      customerInstructions,
      displayOrder,
    } = req.body;

    if (!asset || !network || !receivingAddress || !supportedCurrency) {
      return res.status(400).json({ success: false, message: "Required fields: asset, network, receivingAddress, supportedCurrency" });
    }

    const config = await CryptoPaymentConfig.create({
      asset: asset.toUpperCase(),
      network,
      receivingAddress,
      conversionRate: conversionRate ? Number(conversionRate) : null,
      qrCodeUrl: qrCodeUrl || "",
      supportedCurrency: supportedCurrency.toUpperCase(),
      minAmount: minAmount || 0,
      maxAmount: maxAmount || null,
      requiredConfirmations: requiredConfirmations || 1,
      paymentExpiryMinutes: paymentExpiryMinutes || 60,
      status: status || "active",
      availableCountries: availableCountries || [],
      customerInstructions: customerInstructions || "",
      displayOrder: displayOrder || 0,
      createdBy: req.user.id,
      updatedBy: req.user.id,
    });

    return res.status(201).json({ success: true, config });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "This asset/network combination already exists." });
    }
    return next(error);
  }
};

export const updateCryptoConfig = async (req, res, next) => {
  try {
    const updates = { ...req.body, updatedBy: req.user.id };
    delete updates.createdBy;
    delete updates.createdAt;
    delete updates.updatedAt;

    const config = await CryptoPaymentConfig.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!config) return res.status(404).json({ success: false, message: "Crypto config not found." });

    return res.json({ success: true, config });
  } catch (error) {
    return next(error);
  }
};

export const deleteCryptoConfig = async (req, res, next) => {
  try {
    const config = await CryptoPaymentConfig.findByIdAndDelete(req.params.id);
    if (!config) return res.status(404).json({ success: false, message: "Crypto config not found." });
    return res.json({ success: true, message: "Crypto config deleted." });
  } catch (error) {
    return next(error);
  }
};

// ============ QUICK BANKING METHODS ============

export const getQuickBankingMethods = async (req, res, next) => {
  try {
    const { status, country, currency } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (country) filter.countryAvailability = country.toUpperCase();
    if (currency) filter.supportedCurrencies = currency.toUpperCase();

    const methods = await QuickBankingMethod.find(filter)
      .sort({ displayOrder: 1, createdAt: -1 })
      .lean();

    return res.json({ success: true, methods });
  } catch (error) {
    return next(error);
  }
};

export const getQuickBankingMethodById = async (req, res, next) => {
  try {
    const method = await QuickBankingMethod.findById(req.params.id).lean();
    if (!method) return res.status(404).json({ success: false, message: "Quick banking method not found." });
    return res.json({ success: true, method });
  } catch (error) {
    return next(error);
  }
};

export const createQuickBankingMethod = async (req, res, next) => {
  try {
    const {
      serviceName,
      countryAvailability,
      supportedCurrencies,
      accountDetails,
      customerInstructions,
      minAmount,
      maxAmount,
      evidenceRequired,
      status,
      displayOrder,
    } = req.body;

    if (!serviceName) {
      return res.status(400).json({ success: false, message: "Required field: serviceName" });
    }

    const method = await QuickBankingMethod.create({
      serviceName,
      countryAvailability: countryAvailability || [],
      supportedCurrencies: supportedCurrencies || [],
      accountDetails: accountDetails || "",
      customerInstructions: customerInstructions || "",
      minAmount: minAmount || 0,
      maxAmount: maxAmount || null,
      evidenceRequired: evidenceRequired !== false,
      status: status || "active",
      displayOrder: displayOrder || 0,
      createdBy: req.user.id,
      updatedBy: req.user.id,
    });

    return res.status(201).json({ success: true, method });
  } catch (error) {
    return next(error);
  }
};

export const updateQuickBankingMethod = async (req, res, next) => {
  try {
    const updates = { ...req.body, updatedBy: req.user.id };
    delete updates.createdBy;
    delete updates.createdAt;
    delete updates.updatedAt;

    const method = await QuickBankingMethod.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!method) return res.status(404).json({ success: false, message: "Quick banking method not found." });

    return res.json({ success: true, method });
  } catch (error) {
    return next(error);
  }
};

export const deleteQuickBankingMethod = async (req, res, next) => {
  try {
    const method = await QuickBankingMethod.findByIdAndDelete(req.params.id);
    if (!method) return res.status(404).json({ success: false, message: "Quick banking method not found." });
    return res.json({ success: true, message: "Quick banking method deleted." });
  } catch (error) {
    return next(error);
  }
};

// ============ ATM DEPOSIT CONFIGS ============

export const getAtmDepositConfigs = async (req, res, next) => {
  try {
    const { status, country, currency } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (country) filter.availableCountries = country.toUpperCase();
    if (currency) filter.supportedCurrency = currency.toUpperCase();

    const configs = await AtmDepositConfig.find(filter)
      .sort({ displayOrder: 1, createdAt: -1 })
      .lean();

    return res.json({ success: true, configs });
  } catch (error) {
    return next(error);
  }
};

export const getAtmDepositConfigById = async (req, res, next) => {
  try {
    const config = await AtmDepositConfig.findById(req.params.id).lean();
    if (!config) return res.status(404).json({ success: false, message: "ATM deposit config not found." });
    return res.json({ success: true, config });
  } catch (error) {
    return next(error);
  }
};

export const createAtmDepositConfig = async (req, res, next) => {
  try {
    const {
      bankName,
      accountHolderName,
      accountNumber,
      bankCountry,
      supportedCurrency,
      depositInstructions,
      supportedAtmNetworks,
      minAmount,
      maxAmount,
      status,
      availableCountries,
      displayOrder,
    } = req.body;

    if (!bankName || !accountHolderName || !accountNumber || !bankCountry || !supportedCurrency) {
      return res.status(400).json({ success: false, message: "Required fields: bankName, accountHolderName, accountNumber, bankCountry, supportedCurrency" });
    }

    const config = await AtmDepositConfig.create({
      bankName,
      accountHolderName,
      accountNumber,
      bankCountry: bankCountry.toUpperCase(),
      supportedCurrency: supportedCurrency.toUpperCase(),
      depositInstructions: depositInstructions || "",
      supportedAtmNetworks: supportedAtmNetworks || [],
      minAmount: minAmount || 0,
      maxAmount: maxAmount || null,
      status: status || "active",
      availableCountries: availableCountries || [],
      displayOrder: displayOrder || 0,
      createdBy: req.user.id,
      updatedBy: req.user.id,
    });

    return res.status(201).json({ success: true, config });
  } catch (error) {
    return next(error);
  }
};

export const updateAtmDepositConfig = async (req, res, next) => {
  try {
    const updates = { ...req.body, updatedBy: req.user.id };
    delete updates.createdBy;
    delete updates.createdAt;
    delete updates.updatedAt;

    const config = await AtmDepositConfig.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!config) return res.status(404).json({ success: false, message: "ATM deposit config not found." });

    return res.json({ success: true, config });
  } catch (error) {
    return next(error);
  }
};

export const deleteAtmDepositConfig = async (req, res, next) => {
  try {
    const config = await AtmDepositConfig.findByIdAndDelete(req.params.id);
    if (!config) return res.status(404).json({ success: false, message: "ATM deposit config not found." });
    return res.json({ success: true, message: "ATM deposit config deleted." });
  } catch (error) {
    return next(error);
  }
};

// ============ CUSTOMER-FACING: GET AVAILABLE PAYMENT METHODS ============

export const getAvailablePaymentMethods = async (req, res, next) => {
  try {
    const { country, currency, purpose, amount } = req.query;
    const userCountry = (country || req.user?.country || "").toUpperCase();
    const userCurrency = (currency || "AED").toUpperCase();
    const paymentAmount = Number(amount) || 0;

    const countryFilter = userCountry ? { availableCountries: userCountry } : {};
    const currencyFilter = userCurrency ? { supportedCurrency: userCurrency } : {};

    const [bankAccounts, cryptoConfigs, quickMethods, atmConfigs] = await Promise.all([
      BankAccount.find({ status: "active", ...countryFilter, ...currencyFilter, minAmount: { $lte: paymentAmount } }).sort({ displayOrder: 1 }).lean(),
      CryptoPaymentConfig.find({ status: "active", ...countryFilter, ...currencyFilter, minAmount: { $lte: paymentAmount } }).sort({ displayOrder: 1 }).lean(),
      QuickBankingMethod.find({ status: "active", ...(userCountry ? { countryAvailability: userCountry } : {}), ...(userCurrency ? { supportedCurrencies: userCurrency } : {}), minAmount: { $lte: paymentAmount } }).sort({ displayOrder: 1 }).lean(),
      AtmDepositConfig.find({ status: "active", ...countryFilter, ...currencyFilter, minAmount: { $lte: paymentAmount } }).sort({ displayOrder: 1 }).lean(),
    ]);

    return res.json({
      success: true,
      methods: {
        bank_transfer: bankAccounts,
        crypto: cryptoConfigs,
        quick_banking: quickMethods,
        atm_deposit: atmConfigs,
      },
    });
  } catch (error) {
    return next(error);
  }
};

// ============ CUSTOMER PAYMENT CREATION ============

export const createPayment = async (req, res, next) => {
  try {
    const {
      shipmentId,
      invoiceId,
      bookingId,
      purpose,
      method,
      currency,
      methodConfig,
    } = req.body;

    if (!shipmentId || !method || !currency) {
      return res.status(400).json({ success: false, message: "Shipment, payment method and currency are required." });
    }

    if (!["bank_transfer", "crypto", "quick_banking", "atm_deposit", "stripe", "manual"].includes(method)) {
      return res.status(400).json({ success: false, message: "Invalid payment method." });
    }

    // Verify ownership of linked entity
    const linkedEntity = await Shipment.findOne({ _id: shipmentId, customer: req.user.id });
    if (!linkedEntity) return res.status(404).json({ success: false, message: "Shipment not found." });
    if (!Number.isFinite(Number(linkedEntity.quote?.amount)) || Number(linkedEntity.quote.amount) <= 0 || linkedEntity.quote?.indicative) {
      return res.status(409).json({ success: false, message: "An approved shipment quote is required." });
    }
    if (currency.toUpperCase() !== String(linkedEntity.quote.currency || "AED").toUpperCase()) {
      return res.status(409).json({ success: false, message: "The selected currency does not match the approved quote." });
    }
    if (linkedEntity.payment?.status === "paid") {
      return res.status(409).json({ success: false, message: "This shipment is already fully paid." });
    }
    const paidSoFar = await Payment.aggregate([
      { $match: { shipment: linkedEntity._id, status: { $in: ["confirmed", "partially_paid"] } } },
      { $group: { _id: null, amount: { $sum: { $ifNull: ["$submittedAmount", "$amount"] } } } },
    ]);
    const amount = Number(linkedEntity.quote.amount) - Number(paidSoFar[0]?.amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(409).json({ success: false, message: "No payment balance remains for this shipment." });
    }
    const country = String(linkedEntity.sender?.country || "").toUpperCase();
    const configModel = {
      bank_transfer: BankAccount,
      crypto: CryptoPaymentConfig,
      quick_banking: QuickBankingMethod,
      atm_deposit: AtmDepositConfig,
    }[method];
    const configId = methodConfig?.configId;
    if (configModel) {
      const config = await configModel.findOne({ _id: configId, status: "active" }).lean();
      const countries = config?.availableCountries || config?.countryAvailability || [];
      const currencies = config?.supportedCurrencies || [config?.supportedCurrency].filter(Boolean);
      if (!config || (countries.length && !countries.includes(country)) || !currencies.includes(currency.toUpperCase()) ||
        amount < Number(config.minAmount || 0) || (config.maxAmount != null && amount > Number(config.maxAmount))) {
        return res.status(409).json({ success: false, message: "The selected payment configuration is not available for this shipment." });
      }
      const existing = await Payment.findOne({
        customer: req.user.id,
        shipment: shipmentId,
        status: { $in: ["initiated", "awaiting_payment", "submitted", "under_verification"] },
      });
      if (existing) return res.status(409).json({ success: false, message: "This shipment already has an active payment submission.", payment: existing });
    }

    const paymentReference = generatePaymentReference();

    const payment = await Payment.create({
      paymentReference,
      customer: req.user.id,
      shipment: shipmentId || null,
      invoice: invoiceId || null,
      booking: bookingId || null,
      purpose: purpose || "shipment_booking",
      method,
      methodConfig: methodConfig || {},
      amount,
      currency: currency.toUpperCase(),
      status: "initiated",
      initiatedAt: new Date(),
    });

    await logAudit(payment._id, "created", req.user.id, "customer", "", "initiated", { method, amount, currency });
    const customer = await payment.populate("customer", "fullName email");
    if (customer.customer?.email) {
      await sendTemplateNotification({
        eventKey: "payment_instructions",
        eventId: `payment-instructions:${payment._id}`,
        recipient: customer.customer.email,
        recipientUser: customer.customer._id,
        shipment: payment.shipment,
        payment: payment._id,
        reference: payment.paymentReference,
        category: "payment",
        variables: {
          customerName: customer.customer.fullName,
          currency: payment.currency,
          amount: payment.amount,
          paymentReference: payment.paymentReference,
          actionUrl: `${process.env.CLIENT_URL}/account/pay/${encodeURIComponent(linkedEntity.trackingNumber)}`,
        },
      });
    }

    return res.status(201).json({ success: true, payment });
  } catch (error) {
    return next(error);
  }
};

export const getPaymentById = async (req, res, next) => {
  try {
    const payment = await Payment.findOne({ _id: req.params.id, customer: req.user.id }).lean();
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found." });
    return res.json({ success: true, payment });
  } catch (error) {
    return next(error);
  }
};

export const getCustomerPayments = async (req, res, next) => {
  try {
    const { status, method, page = 1, limit = 20 } = req.query;
    const filter = { customer: req.user.id };
    if (status) filter.status = status;
    if (method) filter.method = method;

    const payments = await Payment.find(filter)
      .populate("shipment", "trackingNumber")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .lean();

    const total = await Payment.countDocuments(filter);

    return res.json({
      success: true,
      payments,
      pagination: { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

export const submitPaymentEvidence = async (req, res, next) => {
  try {
    const { transactionReference, submittedAmount, submittedCurrency } = req.body;
    const payment = await Payment.findOne({ _id: req.params.id, customer: req.user.id });
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found." });

    if (!["initiated", "awaiting_payment"].includes(payment.status)) {
      return res.status(409).json({ success: false, message: "Payment cannot be updated in its current state." });
    }
    if (!transactionReference?.trim()) {
      return res.status(400).json({ success: false, message: "Enter the transaction or deposit reference." });
    }
    if (Number(submittedAmount) <= 0 || String(submittedCurrency || "").toUpperCase() !== payment.currency) {
      return res.status(400).json({ success: false, message: "Enter a positive amount in the payment currency." });
    }
    if (Number(submittedAmount) > Number(payment.amount)) {
      return res.status(400).json({ success: false, message: "The submitted amount cannot exceed the amount due for this payment." });
    }

    const previousStatus = payment.status;
    payment.transactionReference = transactionReference || "";
    payment.submittedAmount = submittedAmount || null;
    payment.submittedCurrency = (submittedCurrency || "").toUpperCase();
    if (!payment.evidence.length && !req.file) {
      return res.status(400).json({ success: false, message: "Upload payment evidence." });
    }
    if (req.file) {
      const stored = await storePaymentEvidence(req.file, {
        paymentId: payment._id,
        customerId: req.user.id,
        paymentReference: payment.paymentReference,
      });
      payment.evidence.push({ ...stored, uploadedBy: req.user.id });
    }
    payment.status = "submitted";
    payment.submittedAt = new Date();
    payment.statusHistory.push({
      status: "submitted",
      changedBy: req.user.id,
      changedAt: new Date(),
    });

    await payment.save();
    await logAudit(payment._id, "evidence_uploaded", req.user.id, "customer", previousStatus, "submitted", { transactionReference });
    try {
      await payment.populate("customer", "email fullName");
      if (payment.customer?.email) await sendTemplateNotification({
        eventKey: "payment_evidence_received",
        eventId: `payment-evidence:${payment._id}:${payment.submittedAt?.toISOString() || Date.now()}`,
        recipient: payment.customer.email,
        recipientUser: payment.customer._id,
        shipment: payment.shipment,
        payment: payment._id,
        reference: payment.paymentReference,
        category: "payment",
        variables: {
          customerName: payment.customer.fullName,
          paymentReference: payment.paymentReference,
          actionUrl: `${process.env.CLIENT_URL}/account/payments`,
        },
      });
      await sendOperationsAlert({
        eventId: `payment-review:${payment._id}`,
        payment: payment._id,
        reference: payment.paymentReference,
        subject: "New RIHLA payment awaiting verification",
        message: `Payment ${payment.paymentReference} for ${payment.currency} ${payment.amount} was submitted by ${payment.customer?.fullName || "a customer"}.`,
        actionUrl: `${process.env.CLIENT_URL}/operations`,
      });
    } catch (notificationError) {
      console.error("Payment submission email failed:", notificationError.message);
    }

    return res.json({ success: true, payment });
  } catch (error) {
    return next(error);
  }
};

export const downloadPaymentEvidence = async (req, res, next) => {
  try {
    const payment = await Payment.findById(req.params.id).lean();
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found." });
    const isOwner = String(payment.customer) === String(req.user.id);
    const isStaff = ["staff", "admin"].includes(req.user.role);
    if (!isOwner && !isStaff) return res.status(403).json({ success: false, message: "Not authorized." });
    const evidence = payment.evidence.find((item) => String(item.gridFsId) === String(req.params.fileId));
    if (!evidence) return res.status(404).json({ success: false, message: "Evidence not found." });
    const file = await findPaymentEvidence(evidence.gridFsId);
    if (!file) return res.status(404).json({ success: false, message: "Evidence file not found." });
    res.setHeader("Content-Type", evidence.mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${evidence.fileName.replaceAll('"', "")}"`);
    const stream = openPaymentEvidence(evidence.gridFsId);
    stream.on("error", next);
    return stream.pipe(res);
  } catch (error) {
    return next(error);
  }
};

// ============ ADMIN PAYMENT MANAGEMENT ============

export const getAllPayments = async (req, res, next) => {
  try {
    const { status, method, customerId, shipmentId, page = 1, limit = 50 } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (method) filter.method = method;
    if (customerId) filter.customer = customerId;
    if (shipmentId) filter.shipment = shipmentId;

    const payments = await Payment.find(filter)
      .populate("customer", "fullName email")
      .populate("shipment", "trackingNumber service")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .lean();

    const total = await Payment.countDocuments(filter);

    return res.json({
      success: true,
      payments,
      pagination: { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

export const getPendingPayments = async (req, res, next) => {
  try {
    const payments = await Payment.find({
      status: { $in: ["submitted", "under_verification"] },
    })
      .populate("customer", "fullName email")
      .populate("shipment", "trackingNumber service")
      .sort({ submittedAt: 1 })
      .limit(200)
      .lean();

    return res.json({ success: true, payments });
  } catch (error) {
    return next(error);
  }
};

export const verifyPayment = async (req, res, next) => {
  try {
    const { verificationNotes } = req.body;
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found." });

    if (!["submitted", "under_verification"].includes(payment.status)) {
      return res.status(409).json({ success: false, message: "Payment is not awaiting verification." });
    }

    if (!verificationNotes || verificationNotes.length < 10 || verificationNotes.length > 1000) {
      return res.status(400).json({ success: false, message: "Verification notes (10-1000 characters) are required." });
    }

    const previousStatus = payment.status;
    const fullyPaid = Number(payment.submittedAmount || 0) >= Number(payment.amount);
    const verifiedStatus = fullyPaid ? "confirmed" : "partially_paid";
    payment.status = verifiedStatus;
    payment.verifiedBy = req.user.id;
    payment.verifiedAt = new Date();
    payment.confirmedAt = new Date();
    payment.receiptNumber = `RCP-${payment.paymentReference}`;
    payment.receiptGeneratedAt = new Date();
    payment.statusHistory.push({
      status: verifiedStatus,
      changedBy: req.user.id,
      changedAt: new Date(),
      notes: verificationNotes,
    });

    // Method-specific confirmation fields
    if (payment.method === "crypto") {
      payment.cryptoConfirmedBy = req.user.id;
      payment.cryptoConfirmedAt = new Date();
      payment.cryptoConfirmationNotes = verificationNotes;
    } else if (payment.method === "stripe") {
      payment.stripeConfirmedBy = req.user.id;
      payment.stripeConfirmedAt = new Date();
      payment.stripeConfirmationNotes = verificationNotes;
    } else {
      payment.manualConfirmedBy = req.user.id;
      payment.manualConfirmedAt = new Date();
      payment.manualConfirmationNotes = verificationNotes;
    }

    await payment.save();
    await logAudit(payment._id, "verified", req.user.id, "staff", previousStatus, verifiedStatus, { verificationNotes });
    try {
      await payment.populate("customer", "email");
      if (payment.customer?.email) await sendTemplateNotification({
        eventKey: fullyPaid ? "payment_confirmed" : "payment_issue",
        eventId: `${fullyPaid ? "payment-confirmed" : "payment-partial"}:${payment._id}`,
        recipient: payment.customer.email,
        recipientUser: payment.customer._id,
        shipment: payment.shipment,
        payment: payment._id,
        reference: payment.paymentReference,
        category: "payment",
        variables: {
          customerName: payment.customer.fullName,
          paymentReference: payment.paymentReference,
          currency: payment.currency,
          amount: payment.submittedAmount || payment.amount,
          message: "A partial payment was verified. The remaining balance is still due.",
          actionUrl: `${process.env.CLIENT_URL}/account/payments`,
        },
      });
    } catch (notificationError) {
      console.error("Payment confirmation email failed:", notificationError.message);
    }

    // If linked to shipment, update shipment payment status
    if (payment.shipment) {
      if (fullyPaid) {
        await Shipment.findByIdAndUpdate(payment.shipment, {
          "payment.status": "paid",
          "payment.paidAt": new Date(),
          "payment.provider": payment.method,
          "payment.amount": payment.amount,
          "payment.currency": payment.currency,
        });
      }
    }

    return res.json({ success: true, payment });
  } catch (error) {
    return next(error);
  }
};

export const rejectPayment = async (req, res, next) => {
  try {
    const { rejectionReason } = req.body;
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found." });

    if (!["submitted", "under_verification"].includes(payment.status)) {
      return res.status(409).json({ success: false, message: "Payment cannot be rejected in its current state." });
    }

    if (!rejectionReason || rejectionReason.length < 10 || rejectionReason.length > 1000) {
      return res.status(400).json({ success: false, message: "Rejection reason (10-1000 characters) is required." });
    }

    const previousStatus = payment.status;
    payment.status = "rejected";
    payment.rejectionReason = rejectionReason;
    payment.verifiedBy = req.user.id;
    payment.verifiedAt = new Date();
    payment.statusHistory.push({
      status: "rejected",
      changedBy: req.user.id,
      changedAt: new Date(),
      reason: rejectionReason,
    });

    await payment.save();
    await logAudit(payment._id, "rejected", req.user.id, "staff", previousStatus, "rejected", { rejectionReason });
    try {
      await payment.populate("customer", "email");
      if (payment.customer?.email) await sendTemplateNotification({
        eventKey: "payment_issue",
        eventId: `payment-rejected:${payment._id}`,
        recipient: payment.customer.email,
        recipientUser: payment.customer._id,
        shipment: payment.shipment,
        payment: payment._id,
        reference: payment.paymentReference,
        category: "payment",
        variables: {
          customerName: payment.customer.fullName,
          paymentReference: payment.paymentReference,
          message: rejectionReason,
          actionUrl: `${process.env.CLIENT_URL}/account/payments`,
        },
      });
    } catch (notificationError) {
      console.error("Payment rejection email failed:", notificationError.message);
    }

    return res.json({ success: true, payment });
  } catch (error) {
    return next(error);
  }
};

export const getPaymentAuditLog = async (req, res, next) => {
  try {
    const logs = await PaymentAuditLog.find({ payment: req.params.id })
      .populate("performedBy", "fullName email role")
      .sort({ createdAt: -1 })
      .lean();

    return res.json({ success: true, logs });
  } catch (error) {
    return next(error);
  }
};

export const generateReceipt = async (req, res, next) => {
  try {
    const payment = await Payment.findById(req.params.id)
      .populate("customer", "fullName email")
      .populate("shipment", "trackingNumber service")
      .lean();

    if (!payment) return res.status(404).json({ success: false, message: "Payment not found." });
    if (payment.status !== "confirmed") return res.status(409).json({ success: false, message: "Receipt only available for confirmed payments." });

    if (!payment.receiptNumber) {
      const receiptNumber = `RCP-${payment.paymentReference}-${Date.now().toString(36).toUpperCase()}`;
      await Payment.findByIdAndUpdate(payment._id, {
        receiptNumber,
        receiptGeneratedAt: new Date(),
      });
      payment.receiptNumber = receiptNumber;
      payment.receiptGeneratedAt = new Date();
    }

    return res.json({ success: true, receipt: payment });
  } catch (error) {
    return next(error);
  }
};

export const downloadReceipt = async (req, res, next) => {
  try {
    const payment = await Payment.findById(req.params.id)
      .populate("customer", "fullName email")
      .populate("shipment", "trackingNumber service")
      .lean();
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found." });
    const authorized = String(payment.customer?._id) === String(req.user.id) || ["staff", "admin"].includes(req.user.role);
    if (!authorized) return res.status(403).json({ success: false, message: "Not authorized." });
    if (payment.status !== "confirmed") return res.status(409).json({ success: false, message: "Only a confirmed payment has a receipt." });
    const receiptNumber = payment.receiptNumber || `RCP-${payment.paymentReference}`;
    const clean = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>RIHLA payment receipt</title><style>body{font:15px Arial,sans-serif;max-width:760px;margin:48px auto;color:#1e2a3a}header{border-bottom:3px solid #c9a24a;padding-bottom:20px}h1{margin:0;font-size:32px;letter-spacing:2px}.chevron{color:#c9a24a}.descriptor{margin:7px 0 0;color:#657080;font-size:11px;font-weight:700;letter-spacing:3px}.receipt-label{margin:14px 0 0}table{width:100%;border-collapse:collapse;margin:30px 0}td{padding:12px;border-bottom:1px solid #ddd}.label{color:#667085;width:35%}.total{font-size:22px;font-weight:700;text-align:right}</style></head><body><header><h1>RIHLA <span class="chevron">»</span></h1><p class="descriptor">GLOBAL LOGISTICS</p><p class="receipt-label">Official payment receipt</p></header><table><tr><td class="label">Receipt</td><td>${clean(receiptNumber)}</td></tr><tr><td class="label">Payment reference</td><td>${clean(payment.paymentReference)}</td></tr><tr><td class="label">Customer</td><td>${clean(payment.customer?.fullName)}</td></tr><tr><td class="label">Shipment</td><td>${clean(payment.shipment?.trackingNumber || "—")}</td></tr><tr><td class="label">Method</td><td>${clean(formatStatus(payment.method))}</td></tr><tr><td class="label">Transaction reference</td><td>${clean(payment.transactionReference || "—")}</td></tr><tr><td class="label">Confirmed</td><td>${clean(new Date(payment.confirmedAt).toLocaleString())}</td></tr></table><p class="total">Total received: ${clean(payment.currency)} ${Number(payment.amount).toFixed(2)}</p><small>This receipt records a verified payment and does not change shipment movement or customs status.</small></body></html>`;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Content-Disposition", `inline; filename="${receiptNumber}.html"`);
    return res.send(html);
  } catch (error) {
    return next(error);
  }
};

export const refundPayment = async (req, res, next) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found." });
    if (payment.status !== "confirmed") return res.status(409).json({ success: false, message: "Only confirmed payments can be refunded." });
    const amount = Number(req.body.amount);
    const reference = String(req.body.refundReference || "").trim();
    const notes = String(req.body.notes || "").trim();
    if (!amount || amount <= 0 || amount > payment.amount || !reference || notes.length < 10) {
      return res.status(400).json({ success: false, message: "Valid refund amount, reference and notes of at least 10 characters are required." });
    }
    const previousStatus = payment.status;
    payment.status = "refunded";
    payment.refundAmount = amount;
    payment.refundMethod = String(req.body.refundMethod || payment.method);
    payment.refundReference = reference;
    payment.refundNotes = notes;
    payment.refundedAt = new Date();
    payment.statusHistory.push({ status: "refunded", changedBy: req.user.id, changedAt: new Date(), notes });
    await payment.save();
    await logAudit(payment._id, "refunded", req.user.id, "staff", previousStatus, "refunded", { amount, reference, notes });
    await payment.populate("customer", "fullName email");
    if (payment.customer?.email) {
      await sendTemplateNotification({
        eventKey: "refund_confirmed",
        eventId: `refund:${payment._id}:${reference}`,
        recipient: payment.customer.email,
        recipientUser: payment.customer._id,
        shipment: payment.shipment,
        payment: payment._id,
        reference: payment.paymentReference,
        category: "payment",
        variables: {
          customerName: payment.customer.fullName,
          currency: payment.currency,
          amount,
          paymentReference: payment.paymentReference,
          refundReference: reference,
        },
      });
    }
    return res.json({ success: true, payment });
  } catch (error) {
    return next(error);
  }
};

function formatStatus(value = "") {
  return String(value).replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
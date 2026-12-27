import crypto from "node:crypto";
import express from "express";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import Shipment from "../models/Shipment.js";
import {
  cryptoAssets,
  getCryptoPaymentDetails,
  isValidCryptoTransactionHash,
  makeCryptoWalletUri,
} from "../services/cryptoPaymentService.js";

const router = express.Router();

const stripeConfigured = () =>
  process.env.PAYMENT_PROVIDER === "stripe" &&
  Boolean(process.env.STRIPE_SECRET_KEY) &&
  Boolean(process.env.STRIPE_WEBHOOK_SECRET);

const toStripeMinorUnits = (amount, currency) => {
  // Stripe expects UGX as a two-decimal value ending in 00.
  if (currency === "ugx") return String(Math.round(amount) * 100);
  const zeroDecimalCurrencies = new Set([
    "bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga", "pyg",
    "rwf", "ugx", "vnd", "vuv", "xaf", "xof", "xpf",
  ]);
  const threeDecimalCurrencies = new Set(["bhd", "jod", "kwd", "omr", "tnd"]);
  const exponent = zeroDecimalCurrencies.has(currency)
    ? 0
    : threeDecimalCurrencies.has(currency) ? 3 : 2;
  return String(Math.round(amount * (10 ** exponent)));
};

const stripeRequest = async (path, params, idempotencyKey) => {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: new URLSearchParams(params),
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error?.message || `Stripe request failed with HTTP ${response.status}.`);
    error.status = 502;
    throw error;
  }
  return data;
};

const stripeGet = async (path) => {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` },
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error?.message || `Stripe request failed with HTTP ${response.status}.`);
    error.status = 502;
    throw error;
  }
  return data;
};

const verifyStripeSignature = (header, rawBody, secret) => {
  if (!header || !Buffer.isBuffer(rawBody)) return false;
  const values = header.split(",").reduce((result, part) => {
    const separator = part.indexOf("=");
    if (separator > 0) {
      const key = part.slice(0, separator);
      result[key] = [...(result[key] || []), part.slice(separator + 1)];
    }
    return result;
  }, {});
  const timestamp = Number(values.t?.[0]);
  if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > 300 || !values.v1?.length) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody.toString("utf8")}`)
    .digest();
  return values.v1.some((signature) => {
    if (!/^[\da-f]{64}$/i.test(signature)) return false;
    const supplied = Buffer.from(signature, "hex");
    return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
  });
};

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[character]));

router.get("/history", authenticate, async (req, res, next) => {
  try {
    const shipments = await Shipment.find({ customer: req.user.id })
      .select("trackingNumber service quote payment createdAt")
      .sort({ createdAt: -1 })
      .lean();
    return res.json({
      success: true,
      payments: shipments.map((shipment) => ({
        trackingNumber: shipment.trackingNumber,
        service: shipment.service,
        amount: shipment.payment?.amount ?? shipment.quote?.amount ?? null,
        currency: (shipment.payment?.amount != null ? shipment.payment.currency : shipment.quote?.currency) || "AED",
        status: shipment.payment?.status || "pending",
        quoteIndicative: Boolean(shipment.quote?.indicative),
        quoteExpiresAt: shipment.quote?.expiresAt || null,
        asset: shipment.payment?.cryptoAsset || "",
        network: shipment.payment?.cryptoNetwork || "",
        providerReference: shipment.payment?.providerReference || "",
        createdAt: shipment.createdAt,
      })),
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/:trackingNumber/receipt", authenticate, async (req, res, next) => {
  try {
    const trackingNumber = req.params.trackingNumber.trim().toUpperCase();
    const shipment = await Shipment.findOne({ trackingNumber, customer: req.user.id }).lean();
    if (!shipment) return res.status(404).json({ success: false, message: "Shipment not found." });
    if (shipment.payment?.status !== "paid") {
      return res.status(409).json({ success: false, message: "A receipt is available after payment is confirmed." });
    }

    const invoiceNumber = escapeHtml(shipment.payment.providerReference || shipment.trackingNumber);
    const company = escapeHtml(process.env.COMPANY_LEGAL_NAME || "RIHLA Global (legal entity details to be configured)");
    const address = escapeHtml(process.env.COMPANY_ADDRESS || "Company address to be configured");
    const taxId = escapeHtml(process.env.COMPANY_TAX_ID || "Tax registration to be configured, if applicable");
    const date = new Date(shipment.payment.paidAt || shipment.createdAt).toISOString().slice(0, 10);
    const currency = escapeHtml(shipment.payment.currency);
    const amount = Number(shipment.payment.amount || 0).toFixed(2);
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>RIHLA payment receipt</title>
      <style>body{font:16px Arial,sans-serif;max-width:760px;margin:48px auto;color:#183047}h1{margin-bottom:4px}small{color:#697987}table{width:100%;border-collapse:collapse;margin:28px 0}td,th{padding:12px;border-bottom:1px solid #ddd;text-align:left}.total{text-align:right;font-size:20px;font-weight:bold}</style>
      <h1>${company}</h1><p>${address}<br>${taxId}</p><h2>Payment receipt</h2>
      <p>Receipt: ${invoiceNumber}<br>Date paid: ${escapeHtml(date)}<br>Tracking number: ${escapeHtml(shipment.trackingNumber)}</p>
      <table><thead><tr><th>Service</th><th>Payment status</th><th>Amount</th></tr></thead>
      <tbody><tr><td>${escapeHtml(shipment.service)}</td><td>Paid</td><td>${currency} ${amount}</td></tr></tbody></table>
      <p class="total">Total paid: ${currency} ${amount}</p>
      <small>This payment receipt is not a tax invoice. Configure verified company and tax details before issuing tax invoices.</small></html>`;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="rihla-receipt-${trackingNumber}.html"`);
    return res.send(html);
  } catch (error) {
    return next(error);
  }
});

router.post("/checkout/:trackingNumber", authenticate, async (req, res, next) => {
  try {
    if (!stripeConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Online payment and verified webhook processing are not configured. Contact support to arrange payment.",
      });
    }

    const trackingNumber = req.params.trackingNumber.trim().toUpperCase();
    const shipment = await Shipment.findOne({ trackingNumber, customer: req.user.id });
    if (!shipment) return res.status(404).json({ success: false, message: "Shipment not found." });
    if (["pending_review", "rejected"].includes(shipment.bookingStatus) || shipment.status === "cancelled") {
      return res.status(409).json({
        success: false,
        message: "Payment is available only after the shipment booking is approved.",
      });
    }
    if (process.env.PRICING_CONFIGURED !== "true" || shipment.quote?.indicative) {
      return res.status(409).json({
        success: false,
        message: "The shipment price is an illustrative estimate. RIHLA must configure and approve its tariff before taking payment.",
      });
    }
    if (!Number.isFinite(shipment.quote?.amount) || shipment.quote.amount <= 0) {
      return res.status(400).json({ success: false, message: "A valid quotation is required." });
    }
    if (shipment.quote.expiresAt && shipment.quote.expiresAt < new Date()) {
      return res.status(400).json({ success: false, message: "This quotation has expired. Request a new quote." });
    }
    if (shipment.payment.status === "paid" || shipment.payment.status === "refunded") {
      return res.status(409).json({ success: false, message: "This shipment already has a completed payment." });
    }
    if (shipment.payment.provider === "crypto" && ["pending", "manual_review"].includes(shipment.payment.status)) {
      return res.status(409).json({ success: false, message: "A crypto payment is already awaiting transfer or staff review." });
    }
    if (shipment.payment.checkoutUrl && shipment.payment.status === "pending") {
      return res.json({
        success: true,
        checkout: {
          providerReference: shipment.payment.providerReference,
          checkoutUrl: shipment.payment.checkoutUrl,
          amount: shipment.payment.amount,
          currency: shipment.payment.currency,
          status: shipment.payment.status,
        },
      });
    }

    const currency = (shipment.quote.currency || process.env.PAYMENT_CURRENCY || "AED").toLowerCase();
    if (!/^[a-z]{3}$/.test(currency)) {
      return res.status(400).json({ success: false, message: "The shipment quote has an invalid currency." });
    }
    const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
    const session = await stripeRequest("checkout/sessions", {
      mode: "payment",
      success_url: `${clientUrl}/account?payment=success`,
      cancel_url: `${clientUrl}/account?payment=cancelled`,
      client_reference_id: trackingNumber,
      "metadata[trackingNumber]": trackingNumber,
      "payment_intent_data[metadata][trackingNumber]": trackingNumber,
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": currency,
      "line_items[0][price_data][unit_amount]": toStripeMinorUnits(shipment.quote.amount, currency),
      "line_items[0][price_data][product_data][name]": `RIHLA shipment ${trackingNumber}`,
      ...(req.user.email ? { customer_email: req.user.email } : {}),
    }, `rihla-checkout-${shipment._id}-${shipment.updatedAt?.getTime() || "current"}`);

    shipment.payment = {
      ...shipment.payment.toObject(),
      status: "pending",
      provider: "stripe",
      providerReference: session.id,
      checkoutUrl: session.url,
      amount: shipment.quote.amount,
      currency: currency.toUpperCase(),
      paidAt: null,
    };
    await shipment.save();

    return res.status(201).json({
      success: true,
      checkout: {
        providerReference: session.id,
        checkoutUrl: session.url,
        amount: shipment.payment.amount,
        currency: shipment.payment.currency,
        status: "pending",
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/crypto/:trackingNumber", authenticate, async (req, res, next) => {
  try {
    const trackingNumber = req.params.trackingNumber.trim().toUpperCase();
    const shipment = await Shipment.findOne({ trackingNumber, customer: req.user.id });
    if (!shipment) return res.status(404).json({ success: false, message: "Shipment not found." });
    if (["pending_review", "rejected"].includes(shipment.bookingStatus) || shipment.status === "cancelled") {
      return res.status(409).json({ success: false, message: "Payment is available only after the shipment booking is approved." });
    }
    if (process.env.PRICING_CONFIGURED !== "true" || shipment.quote?.indicative) {
      return res.status(409).json({ success: false, message: "Crypto payment is unavailable until RIHLA approves its tariff." });
    }
    if (!Number.isFinite(shipment.quote?.amount) || shipment.quote.amount <= 0 ||
      (shipment.quote.expiresAt && shipment.quote.expiresAt < new Date())) {
      return res.status(409).json({ success: false, message: "A current, approved booking quote is required for payment." });
    }
    if (["paid", "refunded"].includes(shipment.payment.status)) {
      return res.status(409).json({ success: false, message: "This shipment already has a completed payment." });
    }
    if (shipment.payment.provider && shipment.payment.provider !== "crypto" &&
      ["pending", "manual_review"].includes(shipment.payment.status)) {
      return res.status(409).json({ success: false, message: "Another payment method is already awaiting confirmation." });
    }
    const requestedAsset = String(req.body?.asset || "").toUpperCase();
    if (!cryptoAssets.includes(requestedAsset)) {
      return res.status(400).json({ success: false, message: "Select BTC, ETH, USDC, or USDT." });
    }
    if (shipment.payment.provider === "crypto" && shipment.payment.cryptoAsset !== requestedAsset) {
      return res.status(409).json({ success: false, message: "An invoice already exists for a different crypto asset. Contact RIHLA to change it." });
    }
    let details;
    if (shipment.payment.provider === "crypto") {
      details = {
        asset: shipment.payment.cryptoAsset,
        network: shipment.payment.cryptoNetwork,
        address: shipment.payment.cryptoAddress,
        amount: shipment.payment.cryptoAmount,
        quoteAmount: shipment.payment.amount,
        quoteCurrency: shipment.payment.currency,
        rateUpdatedAt: shipment.payment.cryptoRateUpdatedAt,
        walletUri: makeCryptoWalletUri(
          shipment.payment.cryptoAsset,
          shipment.payment.cryptoAddress,
          shipment.payment.cryptoAmount
        ),
      };
    } else {
      try {
        details = getCryptoPaymentDetails(shipment.quote, requestedAsset);
      } catch (error) {
        return res.status(503).json({ success: false, message: error.message });
      }
    }
    if (shipment.payment.provider !== "crypto") {
      shipment.payment = {
        ...shipment.payment.toObject(),
        status: "pending",
        provider: "crypto",
        providerReference: `crypto-${shipment.trackingNumber}-${details.asset}`,
        checkoutUrl: "",
        cryptoAsset: details.asset,
        cryptoNetwork: details.network,
        cryptoAddress: details.address,
        cryptoAmount: details.amount,
        cryptoRateUpdatedAt: details.rateUpdatedAt,
        cryptoTransactionHash: "",
        amount: shipment.quote.amount,
        currency: shipment.quote.currency,
        paidAt: null,
      };
      await shipment.save();
    }
    return res.status(201).json({
      success: true,
      payment: {
        status: shipment.payment.status,
        asset: details.asset,
        network: details.network,
        address: details.address,
        amount: details.amount,
        quoteAmount: details.quoteAmount,
        quoteCurrency: details.quoteCurrency,
        rateUpdatedAt: details.rateUpdatedAt,
        walletUri: details.walletUri,
        transactionHash: shipment.payment.cryptoTransactionHash || "",
        message: "Transfer only on the network shown. A submitted transaction hash is not proof of payment; RIHLA staff must verify the transfer before marking it paid.",
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.get(
  "/crypto/pending-review",
  authenticate,
  authorize("staff", "admin"),
  async (req, res, next) => {
    try {
      const shipments = await Shipment.find({
        "payment.provider": "crypto",
        "payment.status": "manual_review",
      })
        .select(
          "trackingNumber service quote.amount quote.currency payment.cryptoAsset payment.cryptoNetwork payment.cryptoAddress payment.cryptoAmount payment.cryptoTransactionHash payment.cryptoRateUpdatedAt payment.cryptoSubmittedAt"
        )
        .sort({ "payment.cryptoSubmittedAt": 1 })
        .limit(100)
        .lean();
      return res.json({
        success: true,
        payments: shipments.map((shipment) => ({
          trackingNumber: shipment.trackingNumber,
          service: shipment.service,
          quoteAmount: shipment.quote?.amount,
          quoteCurrency: shipment.quote?.currency,
          asset: shipment.payment?.cryptoAsset,
          network: shipment.payment?.cryptoNetwork,
          receivingAddress: shipment.payment?.cryptoAddress,
          amount: shipment.payment?.cryptoAmount,
          transactionHash: shipment.payment?.cryptoTransactionHash,
          rateUpdatedAt: shipment.payment?.cryptoRateUpdatedAt,
          submittedAt: shipment.payment?.cryptoSubmittedAt,
        })),
      });
    } catch (error) {
      return next(error);
    }
  }
);

router.post("/crypto/:trackingNumber/transaction", authenticate, async (req, res, next) => {
  try {
    const trackingNumber = req.params.trackingNumber.trim().toUpperCase();
    const rawTxHash = typeof req.body?.txHash === "string" ? req.body.txHash.trim() : "";
    if (!isValidCryptoTransactionHash(rawTxHash)) {
      return res.status(400).json({ success: false, message: "Enter a valid 32-byte transaction hash." });
    }
    const txHash = rawTxHash.replace(/^0x/i, "").toLowerCase();
    const shipment = await Shipment.findOne({ trackingNumber, customer: req.user.id });
    if (!shipment) return res.status(404).json({ success: false, message: "Shipment not found." });
    if (shipment.payment?.provider !== "crypto") {
      return res.status(409).json({ success: false, message: "There is no crypto transfer awaiting a transaction hash." });
    }
    if (
      shipment.payment.status === "manual_review" &&
      shipment.payment.cryptoTransactionHash === txHash
    ) {
      return res.json({
        success: true,
        status: "manual_review",
        duplicate: true,
        message: "This transaction hash is already awaiting RIHLA staff verification.",
      });
    }
    if (shipment.payment.status !== "pending") {
      return res.status(409).json({ success: false, message: "This crypto payment is not awaiting a transaction hash." });
    }
    const hashAlreadyUsed = await Shipment.exists({
      trackingNumber: { $ne: trackingNumber },
      "payment.cryptoTransactionHash": txHash,
    });
    if (hashAlreadyUsed) {
      return res.status(409).json({ success: false, message: "This transaction hash has already been submitted for another shipment." });
    }
    shipment.payment.cryptoTransactionHash = txHash;
    shipment.payment.status = "manual_review";
    shipment.payment.cryptoSubmittedAt = new Date();
    await shipment.save();
    return res.json({
      success: true,
      status: "manual_review",
      message: "Transaction details received. Payment remains pending until RIHLA staff independently verifies the asset, network, receiving address, amount and confirmations.",
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "This transaction hash has already been submitted for another shipment." });
    }
    return next(error);
  }
});

router.post(
  "/crypto/:trackingNumber/confirm",
  authenticate,
  authorize("staff", "admin"),
  async (req, res, next) => {
    try {
      const trackingNumber = req.params.trackingNumber.trim().toUpperCase();
      const rawTxHash = typeof req.body?.txHash === "string" ? req.body.txHash.trim() : "";
      const notes = typeof req.body?.verificationNotes === "string"
        ? req.body.verificationNotes.trim()
        : "";
      if (req.body?.confirm !== true || !isValidCryptoTransactionHash(rawTxHash) || notes.length < 10 || notes.length > 1000) {
        return res.status(400).json({
          success: false,
          message: "Explicit confirmation, the matching transaction hash, and 10–1000 characters of verification notes are required.",
        });
      }
      const txHash = rawTxHash.replace(/^0x/i, "").toLowerCase();
      const shipment = await Shipment.findOne({ trackingNumber });
      if (!shipment) return res.status(404).json({ success: false, message: "Shipment not found." });
      if (shipment.payment?.provider !== "crypto" ||
        shipment.payment.status !== "manual_review" ||
        shipment.payment.cryptoTransactionHash !== txHash) {
        return res.status(409).json({ success: false, message: "This crypto transfer is not awaiting review or the hash does not match." });
      }
      if (["pending_review", "rejected"].includes(shipment.bookingStatus) || shipment.status === "cancelled") {
        return res.status(409).json({ success: false, message: "Only an approved, active shipment can be marked paid." });
      }
      shipment.payment.status = "paid";
      shipment.payment.paidAt = new Date();
      shipment.payment.cryptoConfirmedBy = req.user.id;
      shipment.payment.cryptoConfirmedAt = new Date();
      shipment.payment.cryptoConfirmationNotes = notes;
      await shipment.save();
      return res.json({ success: true, status: "paid", trackingNumber });
    } catch (error) {
      return next(error);
    }
  }
);

// Unified pending payments endpoint - returns all shipments with pending payments (any method)
router.get(
  "/pending",
  authenticate,
  authorize("staff", "admin"),
  async (req, res, next) => {
    try {
      const shipments = await Shipment.find({
        $or: [
          { "payment.status": "pending" },
          { "payment.status": "manual_review" },
        ],
      })
        .select(
          "trackingNumber service status route quote.amount quote.currency payment.status payment.provider payment.providerReference payment.cryptoAsset payment.cryptoNetwork payment.cryptoAddress payment.cryptoAmount payment.cryptoTransactionHash payment.cryptoRateUpdatedAt payment.cryptoSubmittedAt payment.checkoutUrl payment.paidAt"
        )
        .sort({ "payment.cryptoSubmittedAt": 1, "payment.checkoutUrl": 1 })
        .limit(200)
        .lean();
      return res.json({
        success: true,
        payments: shipments.map((shipment) => ({
          trackingNumber: shipment.trackingNumber,
          service: shipment.service,
          status: shipment.status,
          route: shipment.route,
          quoteAmount: shipment.quote?.amount,
          quoteCurrency: shipment.quote?.currency,
          paymentStatus: shipment.payment?.status,
          paymentProvider: shipment.payment?.provider,
          providerReference: shipment.payment?.providerReference,
          checkoutUrl: shipment.payment?.checkoutUrl,
          cryptoAsset: shipment.payment?.cryptoAsset,
          cryptoNetwork: shipment.payment?.cryptoNetwork,
          cryptoAddress: shipment.payment?.cryptoAddress,
          cryptoAmount: shipment.payment?.cryptoAmount,
          cryptoTransactionHash: shipment.payment?.cryptoTransactionHash,
          cryptoRateUpdatedAt: shipment.payment?.cryptoRateUpdatedAt,
          cryptoSubmittedAt: shipment.payment?.cryptoSubmittedAt,
          paidAt: shipment.payment?.paidAt,
        })),
      });
    } catch (error) {
      return next(error);
    }
  }
);

// Unified payment confirmation endpoint - works for any payment method
router.post(
  "/:trackingNumber/confirm",
  authenticate,
  authorize("staff", "admin"),
  async (req, res, next) => {
    try {
      const trackingNumber = req.params.trackingNumber.trim().toUpperCase();
      const notes = typeof req.body?.verificationNotes === "string"
        ? req.body.verificationNotes.trim()
        : "";
      const rawTxHash = typeof req.body?.txHash === "string" ? req.body.txHash.trim() : "";

      if (req.body?.confirm !== true || notes.length < 10 || notes.length > 1000) {
        return res.status(400).json({
          success: false,
          message: "Explicit confirmation and 10–1000 characters of verification notes are required.",
        });
      }

      const shipment = await Shipment.findOne({ trackingNumber });
      if (!shipment) return res.status(404).json({ success: false, message: "Shipment not found." });

      const provider = shipment.payment?.provider || "manual";
      const status = shipment.payment?.status;

      // Validate based on payment provider
      if (["paid", "refunded"].includes(status)) {
        return res.status(409).json({ success: false, message: "This shipment already has a completed payment." });
      }
      let paymentIntentId;
      if (provider === "crypto") {
        if (status !== "manual_review") {
          return res.status(409).json({ success: false, message: "This crypto payment is not awaiting review." });
        }
        if (!isValidCryptoTransactionHash(rawTxHash)) {
          return res.status(400).json({ success: false, message: "Valid transaction hash required for crypto payments." });
        }
        if (shipment.payment.cryptoTransactionHash !== rawTxHash.replace(/^0x/i, "").toLowerCase()) {
          return res.status(409).json({ success: false, message: "Transaction hash does not match the pending payment." });
        }
      } else if (provider === "stripe") {
        if (status !== "pending" || !stripeConfigured()) {
          return res.status(409).json({ success: false, message: "This Stripe payment cannot be confirmed." });
        }
        const session = await stripeGet(`checkout/sessions/${encodeURIComponent(shipment.payment.providerReference)}`);
        if (session.payment_status !== "paid") {
          return res.status(409).json({ success: false, message: "Stripe has not received this payment." });
        }
        paymentIntentId = session.payment_intent;
      } else if (provider !== "manual") {
        return res.status(409).json({ success: false, message: `Unsupported payment provider: ${provider}` });
      } else if (!Number.isFinite(shipment.quote?.amount) || shipment.quote.amount <= 0) {
        return res.status(409).json({ success: false, message: "A valid quotation is required." });
      }

      if (["pending_review", "rejected"].includes(shipment.bookingStatus) || shipment.status === "cancelled") {
        return res.status(409).json({ success: false, message: "Only an approved, active shipment can be marked paid." });
      }

      shipment.payment.status = "paid";
      shipment.payment.paidAt = new Date();
      if (provider === "crypto") {
        shipment.payment.cryptoConfirmedBy = req.user.id;
        shipment.payment.cryptoConfirmedAt = new Date();
        shipment.payment.cryptoConfirmationNotes = notes;
      } else if (provider === "stripe") {
        shipment.payment.stripeConfirmedBy = req.user.id;
        shipment.payment.stripeConfirmedAt = new Date();
        shipment.payment.stripeConfirmationNotes = notes;
        if (paymentIntentId) shipment.payment.paymentIntentId = paymentIntentId;
      } else {
        shipment.payment.provider = "manual";
        shipment.payment.amount = shipment.quote.amount;
        shipment.payment.currency = shipment.quote.currency || "AED";
        shipment.payment.manualConfirmedBy = req.user.id;
        shipment.payment.manualConfirmedAt = new Date();
        shipment.payment.manualConfirmationNotes = notes;
      }
      await shipment.save();
      return res.json({ success: true, status: "paid", trackingNumber });
    } catch (error) {
      return next(error);
    }
  }
);

router.post("/webhook/stripe", async (req, res, next) => {
  try {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) {
      return res.status(503).json({ success: false, message: "Stripe webhook processing is not configured." });
    }
    if (!verifyStripeSignature(req.headers["stripe-signature"], req.rawBody, secret)) {
      return res.status(400).json({ success: false, message: "Invalid Stripe webhook signature." });
    }

    const event = JSON.parse(req.rawBody.toString("utf8"));
    const object = event.data?.object;
    let status;
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      if (object.payment_status !== "paid") return res.json({ success: true, received: true });
      status = "paid";
    } else if (
      event.type === "checkout.session.expired" ||
      event.type === "checkout.session.async_payment_failed"
    ) {
      status = "failed";
    } else if (event.type === "charge.refunded" && object.refunded) {
      status = "refunded";
    } else {
      return res.json({ success: true, received: true });
    }

    const trackingNumber =
      object.metadata?.trackingNumber ||
      object.payment_intent_data?.metadata?.trackingNumber ||
      object.client_reference_id;
    const isCheckoutEvent = event.type.startsWith("checkout.session.");
    const query = isCheckoutEvent && trackingNumber
      ? {
          trackingNumber,
          "payment.provider": "stripe",
        }
      : { "payment.paymentIntentId": object.payment_intent || object.id, "payment.provider": "stripe" };
    if (isCheckoutEvent) query["payment.providerReference"] = object.id;
    if (status === "paid") {
      const expectedPayment = await Shipment.findOne(query)
        .select("payment.amount payment.currency quote.amount quote.currency")
        .lean();
      const expectedAmount = expectedPayment?.payment?.amount ?? expectedPayment?.quote?.amount;
      const expectedCurrency = String(
        expectedPayment?.payment?.currency || expectedPayment?.quote?.currency || ""
      ).toLowerCase();
      if (
        !expectedPayment ||
        !Number.isFinite(Number(expectedAmount)) ||
        String(object.amount_total) !== toStripeMinorUnits(Number(expectedAmount), expectedCurrency) ||
        String(object.currency || "").toLowerCase() !== expectedCurrency
      ) {
        return res.json({ success: true, received: true, ignored: true });
      }
    }
    const allowedPaymentStatuses = status === "failed"
      ? ["pending"]
      : status === "paid"
        ? ["pending", "failed", "paid"]
        : ["paid", "refunded"];
    const shipment = await Shipment.findOneAndUpdate(
      {
        ...query,
        "payment.status": { $in: allowedPaymentStatuses },
        "payment.webhookEvents": { $ne: event.id },
      },
      {
        $set: {
          "payment.status": status,
          ...(status === "paid" ? { "payment.paidAt": new Date() } : {}),
          ...(status === "failed" ? { "payment.checkoutUrl": "" } : {}),
          ...(object.payment_intent ? { "payment.paymentIntentId": object.payment_intent } : {}),
          ...(status === "refunded" ? { "payment.refundReference": object.id } : {}),
        },
        $addToSet: { "payment.webhookEvents": event.id },
      },
      { new: true }
    );
    if (!shipment) {
      const eventAlreadyRecorded = await Shipment.exists({ "payment.webhookEvents": event.id });
      if (eventAlreadyRecorded) return res.json({ success: true, received: true, duplicate: true });

      const matchingShipment = await Shipment.findOne(query)
        .select("payment.status payment.webhookEvents")
        .lean();
      if (matchingShipment?.payment?.webhookEvents?.includes(event.id)) {
        return res.json({ success: true, received: true, duplicate: true });
      }
      if (matchingShipment) {
        return res.json({ success: true, received: true, ignored: true });
      }
      if (
        isCheckoutEvent &&
        trackingNumber &&
        await Shipment.exists({ trackingNumber, "payment.provider": "stripe" })
      ) {
        return res.json({ success: true, received: true, ignored: true });
      }
      return res.status(404).json({ success: false, message: "Payment transaction not found." });
    }

    return res.json({ success: true, received: true, status });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return res.status(400).json({ success: false, message: "Invalid Stripe event payload." });
    }
    return next(error);
  }
});

router.post(
  "/refund/:trackingNumber",
  authenticate,
  authorize("staff", "admin"),
  async (req, res, next) => {
    try {
      if (!stripeConfigured()) {
        return res.status(503).json({ success: false, message: "Online refunds are not configured." });
      }
      const shipment = await Shipment.findOne({
        trackingNumber: req.params.trackingNumber.trim().toUpperCase(),
      });
      if (!shipment) return res.status(404).json({ success: false, message: "Shipment not found." });
      if (shipment.payment.provider !== "stripe" || shipment.payment.status !== "paid" ||
        !shipment.payment.paymentIntentId) {
        return res.status(409).json({ success: false, message: "Only paid shipments can be refunded." });
      }

      const refund = await stripeRequest("refunds", {
        payment_intent: shipment.payment.paymentIntentId,
        "metadata[trackingNumber]": shipment.trackingNumber,
      }, `rihla-refund-${shipment._id}`);
      shipment.payment.refundReference = refund.id;
      if (refund.status === "succeeded") {
        shipment.payment.status = "refunded";
      }
      await shipment.save();
      return res.json({ success: true, refund: { id: refund.id, status: refund.status } });
    } catch (error) {
      return next(error);
    }
  }
);

export default router;
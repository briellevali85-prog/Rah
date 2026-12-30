import { useEffect, useState } from "react";

const formatStatus = (value = "") => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

async function paymentRequest(token, url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "The payment request could not be completed.");
  return data;
}

function MethodCard({ selected, label, title, subtitle, onClick }) {
  return (
    <button type="button" className={`account-payment-method${selected ? " is-selected" : ""}`} onClick={onClick}>
      <span>{label}</span><strong>{title}</strong><small>{subtitle}</small>
    </button>
  );
}

export function PaymentsPage({ token }) {
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    paymentRequest(token, "/api/payments/my")
      .then((data) => setPayments(data.payments || []))
      .catch((loadError) => setError(loadError.message));
  }, [token]);
  const downloadReceipt = async (payment) => {
    try {
      const response = await fetch(`/api/payments/records/${payment._id}/receipt`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || "Unable to download receipt.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${payment.receiptNumber || payment.paymentReference}.html`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (downloadError) {
      setError(downloadError.message);
    }
  };
  return (
    <>
      <section className="account-page-heading">
        <div><span className="account-kicker">PAYMENTS</span><h1>Payments and receipts</h1><p>Follow submissions, verification decisions, and confirmed receipts.</p></div>
      </section>
      {error && <div className="account-feedback is-error" role="alert">{error}</div>}
      {payments.length === 0 ? <div className="account-empty account-panel"><h2>No payments yet</h2><p>Payment records created for your approved shipments will appear here.</p></div> :
        <div className="account-table-list">{payments.map((payment) => (
          <article className="account-financial-row" key={payment._id}>
            <div><span className="account-kicker">{payment.paymentReference}</span><strong>{payment.currency} {Number(payment.amount).toFixed(2)}</strong><small>{formatStatus(payment.method)}</small></div>
            <div><span className={`account-status-pill is-${payment.status}`}>{formatStatus(payment.status)}</span><small>{new Date(payment.createdAt).toLocaleDateString()}</small></div>
            <div className="account-financial-action">
              {payment.status === "confirmed" ? <button type="button" onClick={() => downloadReceipt(payment)}>Download receipt</button> :
                ["initiated", "awaiting_payment", "rejected", "partially_paid"].includes(payment.status) && payment.shipment?.trackingNumber ? <a href={`/account/pay/${payment.shipment.trackingNumber}`}>Continue / retry</a> : null}
            </div>
            {payment.rejectionReason && <p className="account-field-full account-feedback is-error">{payment.rejectionReason}</p>}
          </article>
        ))}</div>}
    </>
  );
}

export function CustomerPaymentPage({ token }) {
  const trackingNumber = decodeURIComponent(window.location.pathname.split("/account/pay/")[1] || "");
  const [shipment, setShipment] = useState(null);
  const [methods, setMethods] = useState(null);
  const [category, setCategory] = useState("");
  const [config, setConfig] = useState(null);
  const [payment, setPayment] = useState(null);
  const [reference, setReference] = useState("");
  const [submittedAmount, setSubmittedAmount] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const result = await paymentRequest(token, `/api/account/shipments/${encodeURIComponent(trackingNumber)}`);
        if (!active) return;
        setShipment(result.shipment);
        const country = result.shipment.sender?.country || "";
        const currency = result.shipment.quote?.currency || "AED";
        const available = await paymentRequest(token, `/api/payments/methods?${new URLSearchParams({ country, currency, amount: String(result.shipment.quote?.amount || 0) })}`);
        const history = await paymentRequest(token, "/api/payments/my?limit=100");
        const activePayment = (history.payments || []).find((item) => item.shipment?.trackingNumber === trackingNumber && !["confirmed", "cancelled", "expired", "refunded", "partially_paid", "rejected"].includes(item.status));
        if (active) {
          setMethods(available.methods);
          if (activePayment) setPayment(activePayment);
        }
      } catch (loadError) {
        if (active) setError(loadError.message);
      }
    };
    load();
    return () => { active = false; };
  }, [token, trackingNumber]);

  const selectConfig = (nextCategory, nextConfig) => {
    setCategory(nextCategory);
    setConfig(nextConfig);
    setPayment(null);
    setError("");
    setSuccess("");
  };

  const createPayment = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await paymentRequest(token, "/api/payments", {
        method: "POST",
        body: JSON.stringify({
          shipmentId: shipment._id,
          purpose: "shipment_booking",
          method: category,
          currency: shipment.quote.currency,
          methodConfig: { configId: config._id },
        }),
      });
      setPayment(result.payment);
    } catch (paymentError) {
      setError(paymentError.message);
    } finally {
      setBusy(false);
    }
  };

  const submitEvidence = async (event) => {
    event.preventDefault();
    if (!receipt) return setError("Attach the receipt or screenshot for this payment.");
    const form = new FormData();
    form.append("receipt", receipt);
    form.append("transactionReference", reference);
    form.append("submittedAmount", submittedAmount);
    form.append("submittedCurrency", shipment.quote.currency);
    setBusy(true);
    setError("");
    try {
      const result = await paymentRequest(token, `/api/payments/${payment._id}/evidence`, { method: "POST", body: form });
      setPayment(result.payment);
      setSuccess("Payment submitted for RIHLA verification. Submission is not confirmation of payment.");
    } catch (paymentError) {
      setError(paymentError.message);
    } finally {
      setBusy(false);
    }
  };

  if (!trackingNumber) return <div className="account-feedback is-error">Select an approved shipment before paying.</div>;
  if (error && !shipment) return <div className="account-feedback is-error">{error}</div>;
  if (!shipment || !methods) return <div className="account-page-loading">Preparing secure payment options...</div>;
  const cryptoAmount = category === "crypto" && config?.conversionRate
    ? (Number(shipment.quote.amount) / Number(config.conversionRate)).toFixed(8).replace(/0+$/, "").replace(/\.$/, "")
    : "";

  return (
    <>
      <section className="account-page-heading"><div><a className="account-back-link" href="/account/quotes">← Quotes & invoices</a><span className="account-kicker">PAYMENT</span><h1>Pay for {shipment.trackingNumber}</h1><p>Instructions are configured and maintained by RIHLA Operations. Every manual payment remains pending until staff verification.</p></div></section>
      {error && <div className="account-feedback is-error" role="alert">{error}</div>}
      {success && <div className="account-feedback">{success}</div>}
      <section className="account-payment-summary account-panel">
        <div><span className="account-kicker">AMOUNT DUE</span><strong>{shipment.quote.currency} {Number(payment?.amount ?? shipment.quote.amount).toFixed(2)}</strong></div>
        <div><span className="account-kicker">PAYMENT STATUS</span><strong>{formatStatus(payment?.status || shipment.payment?.status || "pending")}</strong></div>
        <div><span className="account-kicker">REFERENCE</span><strong>{payment?.paymentReference || "Generated on selection"}</strong></div>
      </section>
      {!payment && <section className="account-payment-methods account-panel">
        <div className="account-section-title"><div><span className="account-kicker">PAYMENT METHOD</span><h2>Choose how to pay</h2></div></div>
        <div className="account-method-grid">
          {(methods.bank_transfer || []).map((item) => <MethodCard key={item._id} selected={config?._id === item._id} label="Bank transfer" title={item.bankName} subtitle={`${item.supportedCurrency} · ${item.bankCountry}`} onClick={() => selectConfig("bank_transfer", item)} />)}
          {(methods.crypto || []).map((item) => <MethodCard key={item._id} selected={config?._id === item._id} label="Cryptocurrency" title={`${item.asset} · ${item.network}`} subtitle={`${item.requiredConfirmations || 0} confirmations`} onClick={() => selectConfig("crypto", item)} />)}
          {(methods.quick_banking || []).map((item) => <MethodCard key={item._id} selected={config?._id === item._id} label="Quick banking" title={item.serviceName} subtitle={(item.supportedCurrencies || []).join(", ")} onClick={() => selectConfig("quick_banking", item)} />)}
          {(methods.atm_deposit || []).map((item) => <MethodCard key={item._id} selected={config?._id === item._id} label="ATM deposit" title={item.bankName} subtitle={`${item.supportedCurrency} · ${item.bankCountry}`} onClick={() => selectConfig("atm_deposit", item)} />)}
        </div>
        {!Object.values(methods || {}).some((items) => items.length) && <p className="account-muted">No payment methods are configured for this country and currency. Contact RIHLA support.</p>}
        {config && <div className="account-payment-method-detail">
          <div className="account-crypto-details">
            <div><span>Payment category</span><strong>{formatStatus(category)}</strong></div>
            {category === "bank_transfer" || category === "atm_deposit" ? <>
              <div><span>Bank</span><strong>{config.bankName}</strong></div><div><span>Account name</span><strong>{config.accountHolderName}</strong></div>
              <div className="account-field-full"><span>Account number</span><code>{config.accountNumber}</code></div>
              {config.iban && <div className="account-field-full"><span>IBAN</span><code>{config.iban}</code></div>}
            </> : category === "crypto" ? <>
              <div><span>Asset / network</span><strong>{config.asset} · {config.network}</strong></div>
              <div className="account-field-full"><span>Wallet address</span><code>{config.receivingAddress}</code></div>
              {cryptoAmount && <div><span>Exact amount</span><strong>{cryptoAmount} {config.asset}</strong></div>}
            </> : <div className="account-field-full"><span>Receiving details</span><code>{config.accountDetails}</code></div>}
          </div>
          <p className="account-muted">{config.paymentInstructions || config.customerInstructions || config.depositInstructions}</p>
          <button type="button" className="account-primary-action" onClick={createPayment} disabled={busy}>Use these instructions</button>
        </div>}
      </section>}
      {payment && ["initiated", "awaiting_payment", "rejected"].includes(payment.status) && <form className="account-panel account-form account-payment-submit" onSubmit={submitEvidence}>
        <span className="account-kicker">PAYMENT PROOF</span><h2>Submit payment for verification</h2>
        <p className="account-muted">Use payment reference <strong>{payment.paymentReference}</strong> in the transfer description when possible. Do not reuse an old receipt.</p>
        <div className="account-form-grid">
          <label>Transaction / deposit reference<input required value={reference} onChange={(event) => setReference(event.target.value)} maxLength={255} /></label>
          <label>Amount sent<input required type="number" min="0.01" max={payment.amount} step="0.01" value={submittedAmount} onChange={(event) => setSubmittedAmount(event.target.value)} inputMode="decimal" /></label>
          <label className="account-field-full">Receipt or screenshot<input required type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" onChange={(event) => setReceipt(event.target.files?.[0] || null)} /></label>
        </div>
        <button type="submit" className="account-primary-action" disabled={busy}>{busy ? "Submitting..." : "Submit for verification"}</button>
      </form>}
    </>
  );
}

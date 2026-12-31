import { useCallback, useEffect, useState } from "react";
import { authFetch } from "../utils/authClient.js";

const operationsFetch = (url, options = {}) => authFetch(url, options, "operations");

const formatStatus = (value = "") => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function PaymentVerificationPanel({ authHeaders }) {
  const [payments, setPayments] = useState([]);
  const [allPayments, setAllPayments] = useState([]);
  const [selected, setSelected] = useState(null);
  const [audit, setAudit] = useState([]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [pendingResponse, allResponse] = await Promise.all([
      operationsFetch("/api/payments/admin/pending", { headers: authHeaders() }),
      operationsFetch("/api/payments/admin/all?limit=200", { headers: authHeaders() }),
    ]);
    const pendingData = await pendingResponse.json();
    const allData = await allResponse.json();
    if (!pendingResponse.ok || !allResponse.ok) throw new Error(pendingData.message || allData.message || "Unable to load payments.");
    setPayments(pendingData.payments || []);
    setAllPayments(allData.payments || []);
  }, [authHeaders]);
  useEffect(() => {
    let active = true;
    Promise.all([
      operationsFetch("/api/payments/admin/pending", { headers: authHeaders() }),
      operationsFetch("/api/payments/admin/all?limit=200", { headers: authHeaders() }),
    ]).then(async ([pendingResponse, allResponse]) => {
      const pendingData = await pendingResponse.json();
      const allData = await allResponse.json();
      if (!pendingResponse.ok || !allResponse.ok) throw new Error(pendingData.message || allData.message || "Unable to load payments.");
      if (active) {
        setPayments(pendingData.payments || []);
        setAllPayments(allData.payments || []);
      }
    }).catch((loadError) => {
      if (active) setError(loadError.message);
    });
    return () => { active = false; };
  }, [authHeaders]);

  const open = async (payment) => {
    setSelected(payment);
    setNotes("");
    setError("");
    try {
      const response = await operationsFetch(`/api/payments/admin/${payment._id}/audit`, { headers: authHeaders() });
      const data = await response.json();
      setAudit(data.logs || []);
    } catch {
      setAudit([]);
    }
  };

  const decide = async (verified) => {
    setBusy(true);
    setError("");
    try {
      const response = await operationsFetch(`/api/payments/admin/${selected._id}/${verified ? "verify" : "reject"}`, {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(verified ? { verificationNotes: notes } : { rejectionReason: notes }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "The payment decision could not be saved.");
      await load();
      setSelected(null);
    } catch (decisionError) {
      setError(decisionError.message);
    } finally {
      setBusy(false);
    }
  };

  const viewEvidence = async (file) => {
    try {
      const response = await operationsFetch(`/api/payments/${selected._id}/evidence/${file.gridFsId}`, { headers: authHeaders() });
      if (!response.ok) throw new Error("Unable to open the payment evidence.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (fileError) {
      setError(fileError.message);
    }
  };

  const refund = async (payment) => {
    const amount = window.prompt(`Verified refund amount in ${payment.currency}`, String(payment.amount));
    if (amount === null) return;
    const refundReference = window.prompt("Enter the actual refund reference");
    if (!refundReference) return;
    const refundNotes = window.prompt("Record how the refund was completed (at least 10 characters)");
    if (!refundNotes || refundNotes.trim().length < 10) return;
    setBusy(true);
    try {
      const response = await operationsFetch(`/api/payments/admin/${payment._id}/refund`, {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ amount: Number(amount), refundReference, notes: refundNotes, refundMethod: payment.method }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to record the refund.");
      await load();
    } catch (refundError) {
      setError(refundError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="ops-panel">
      <div className="ops-panel-heading"><div><div className="ops-eyebrow">PAYMENTS</div><h2>Verification inbox</h2><p>Review customer payment evidence. Submission never confirms a payment.</p></div><button className="ops-refresh-button" onClick={() => load().catch((loadError) => setError(loadError.message))}>↻ Refresh</button></div>
      <div className="ops-stat-grid" style={{ padding: "0 22px" }}>
        <article className="ops-stat-card"><span>Pending verification</span><strong>{allPayments.filter((item) => ["submitted", "under_verification"].includes(item.status)).length}</strong></article>
        <article className="ops-stat-card"><span>Confirmed</span><strong>{allPayments.filter((item) => item.status === "confirmed").length}</strong></article>
        <article className="ops-stat-card"><span>Rejected</span><strong>{allPayments.filter((item) => item.status === "rejected").length}</strong></article>
        <article className="ops-stat-card"><span>Refunded</span><strong>{allPayments.filter((item) => item.status === "refunded").length}</strong></article>
      </div>
      <div className="ops-payment-currency-totals">
        {Object.entries(allPayments.filter((item) => item.status === "confirmed").reduce((totals, item) => ({ ...totals, [item.currency]: (totals[item.currency] || 0) + Number(item.amount) }), {})).map(([currency, amount]) => <span key={currency}><b>{currency}</b> {amount.toFixed(2)} confirmed</span>)}
      </div>
      {error && <div className="ops-error"><strong>Error</strong><span>{error}</span></div>}
      {payments.length === 0 ? <div className="ops-table-message">No payments are awaiting verification.</div> :
        <div className="ops-table-wrap"><table className="ops-table"><thead><tr><th>REFERENCE</th><th>CUSTOMER</th><th>SHIPMENT</th><th>METHOD</th><th>AMOUNT</th><th>SUBMITTED</th><th>STATUS</th><th></th></tr></thead><tbody>
          {payments.map((payment) => <tr key={payment._id}>
            <td><strong className="ops-tracking-number">{payment.paymentReference}</strong></td><td>{payment.customer?.fullName || "—"}</td><td>{payment.shipment?.trackingNumber || "—"}</td><td>{formatStatus(payment.method)}</td><td>{payment.currency} {Number(payment.amount).toFixed(2)}</td><td>{payment.submittedAt ? new Date(payment.submittedAt).toLocaleString() : "—"}</td><td><span className="ops-status">{formatStatus(payment.status)}</span></td><td><button className="ops-view-button" onClick={() => open(payment)}>Review →</button></td>
          </tr>)}
        </tbody></table></div>}
      {selected && <div className="ops-modal-backdrop" onClick={() => setSelected(null)}><section className="ops-detail-panel" onClick={(event) => event.stopPropagation()}>
        <div className="ops-detail-header"><div><div className="ops-eyebrow">PAYMENT REVIEW</div><h2>{selected.paymentReference}</h2></div><button className="ops-close-button" onClick={() => setSelected(null)} aria-label="Close payment review">×</button></div>
        <div className="ops-detail-body">
          <dl className="fx-settings__details">
            <div><dt>Customer</dt><dd>{selected.customer?.fullName} · {selected.customer?.email}</dd></div><div><dt>Shipment</dt><dd>{selected.shipment?.trackingNumber || "—"}</dd></div><div><dt>Expected</dt><dd>{selected.currency} {Number(selected.amount).toFixed(2)}</dd></div><div><dt>Submitted</dt><dd>{selected.submittedCurrency || selected.currency} {selected.submittedAmount ?? "—"}</dd></div><div><dt>Transaction reference</dt><dd>{selected.transactionReference || "—"}</dd></div><div><dt>Method</dt><dd>{formatStatus(selected.method)}</dd></div>
          </dl>
          <section className="ops-detail-section"><h3>Payment evidence</h3>{selected.evidence?.length ? <ul className="account-document-list">{selected.evidence.map((file) => <li key={file.gridFsId}><div><strong>{file.fileName}</strong><span>{file.mimeType} · {(file.fileSize / 1024).toFixed(0)} KB</span></div><button type="button" onClick={() => viewEvidence(file)}>View evidence</button></li>)}</ul> : <p className="ops-no-transitions">No evidence file is attached.</p>}</section>
          <form className="ops-update-form" onSubmit={(event) => { event.preventDefault(); decide(true); }}>
            <label>Verification notes<textarea required minLength={10} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Record what was checked and independently verified." /></label>
            <div className="ops-booking-actions"><button className="ops-submit-button" disabled={busy}>Confirm payment</button><button className="ops-reject-button" type="button" disabled={busy} onClick={() => decide(false)}>Reject payment</button></div>
          </form>
          <section className="ops-detail-section"><h3>Audit history</h3>{audit.length ? <ul className="support-inbox__notes">{audit.map((item) => <li key={item._id}><p><strong>{formatStatus(item.action)}</strong><small>{item.previousStatus ? `${item.previousStatus} → ${item.newStatus}` : item.newStatus} · {new Date(item.createdAt).toLocaleString()}</small></p></li>)}</ul> : <p className="ops-no-transitions">No audit events.</p>}</section>
        </div>
      </section></div>}
      {allPayments.some((payment) => ["confirmed", "refunded"].includes(payment.status)) && <section className="ops-detail-section" style={{ padding: "22px" }}>
        <h3>Completed payment records</h3>
        <div className="ops-table-wrap"><table className="ops-table"><thead><tr><th>REFERENCE</th><th>CUSTOMER</th><th>METHOD</th><th>AMOUNT</th><th>STATUS</th><th></th></tr></thead><tbody>{allPayments.filter((payment) => ["confirmed", "refunded"].includes(payment.status)).map((payment) => <tr key={payment._id}><td>{payment.paymentReference}</td><td>{payment.customer?.fullName || "—"}</td><td>{formatStatus(payment.method)}</td><td>{payment.currency} {Number(payment.amount).toFixed(2)}</td><td>{formatStatus(payment.status)}</td><td>{payment.status === "confirmed" && <button className="ops-view-button" disabled={busy} onClick={() => refund(payment)}>Record refund</button>}</td></tr>)}</tbody></table></div>
      </section>}
    </section>
  );
}

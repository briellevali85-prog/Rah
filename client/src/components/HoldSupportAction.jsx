import { useState } from "react";
import { createPortal } from "react-dom";
import SupportConversation from "./SupportConversation.jsx";

export default function HoldSupportAction({ trackingNumber, activeHold }) {
  const [holdSupport, setHoldSupport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (!activeHold) return null;

  const open = async () => {
    const token = sessionStorage.getItem("rihla_customer_token");
    if (!token) {
      window.location.assign(`/account?holdSupport=${encodeURIComponent(trackingNumber)}`);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/support/shipments/${encodeURIComponent(trackingNumber)}/hold-draft`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Unable to prepare the support conversation.");
      setHoldSupport(data);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button type="button" className="account-primary-action" onClick={open} disabled={loading}>
        {loading ? "Preparing..." : holdSupport?.ticket ? "Continue Support Conversation" : "Contact Support About This Hold"}
      </button>
      {error && <div className="account-feedback is-error" role="alert">{error}</div>}
      {holdSupport && createPortal(
        <div className="account-support-drawer" role="dialog" aria-modal="true" aria-label="Shipment hold support">
          <button type="button" className="account-support-drawer-backdrop" aria-label="Close support conversation" onClick={() => setHoldSupport(null)} />
          <div className="account-support-drawer-panel">
            <SupportConversation
              ticketNumber={holdSupport.ticket?.ticketNumber || ""}
              initialDraft={holdSupport.ticket ? "" : holdSupport.draft}
              draftEndpoint={`/api/support/shipments/${encodeURIComponent(trackingNumber)}/hold-ticket`}
              onClose={() => setHoldSupport(null)}
              onTicketCreated={(ticket) => setHoldSupport((current) => ({ ...current, ticket }))}
            />
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

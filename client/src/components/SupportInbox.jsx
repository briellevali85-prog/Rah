import { useCallback, useEffect, useState } from "react";
import SupportConversation from "./SupportConversation.jsx";
import { authFetch } from "../utils/authClient.js";

const statuses = ["all", "new", "open", "awaiting_customer", "in_progress", "resolved", "closed"];
const operationsFetch = (url, options = {}) => authFetch(url, options, "operations");

export default function SupportInbox({ authHeaders }) {
  const [tickets, setTickets] = useState([]);
  const [overview, setOverview] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "50", status });
      if (search.trim()) params.set("search", search.trim());
      const [ticketResponse, overviewResponse] = await Promise.all([
        operationsFetch(`/api/support/tickets?${params}`, { headers: authHeaders() }),
        operationsFetch("/api/support/overview", { headers: authHeaders() }),
      ]);
      const [ticketText, overviewText] = await Promise.all([
        ticketResponse.text(),
        overviewResponse.text(),
      ]);
      let ticketData;
      let overviewData;
      try { ticketData = JSON.parse(ticketText); } catch { ticketData = { message: ticketText }; }
      try { overviewData = JSON.parse(overviewText); } catch { overviewData = { message: overviewText }; }
      if (!ticketResponse.ok) throw new Error(ticketData.message || "Unable to load support inbox.");
      if (!overviewResponse.ok) throw new Error(overviewData.message || "Unable to load support overview.");
      setTickets(ticketData.tickets || []);
      setOverview(overviewData);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [authHeaders, search, status]);

  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const openTicket = async (ticket) => {
    const response = await operationsFetch(`/api/support/tickets/${ticket.ticketNumber}/conversation`, {
      headers: authHeaders(),
    });
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { message: text }; }
    if (!response.ok) {
      setError(data.message || "Unable to open this request.");
      return;
    }
    setSelected(data.ticket);
  };

  const updateStatus = async (nextStatus) => {
    const response = await operationsFetch(`/api/support/tickets/${selected.ticketNumber}/status`, {
      method: "PATCH",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { message: text }; }
    if (!response.ok) {
      setError(data.message || "Unable to update support status.");
      return;
    }
    setSelected((current) => ({ ...current, status: data.ticket.status }));
    setMessage(`Support status changed to ${nextStatus.replaceAll("_", " ")}.`);
    load();
  };

  const addNote = async (event) => {
    event.preventDefault();
    const response = await operationsFetch(`/api/support/tickets/${selected.ticketNumber}/internal-notes`, {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ body: note }),
    });
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { message: text }; }
    if (!response.ok) {
      setError(data.message || "Unable to save internal note.");
      return;
    }
    setNote("");
    setSelected((current) => ({ ...current, internalNotes: data.internalNotes }));
    setMessage("Private note added.");
  };

  return (
    <section className="support-inbox">
      <div className="support-inbox__heading">
        <div>
          <span className="ops-eyebrow">CUSTOMER SUPPORT</span>
          <h1>Support inbox</h1>
          <p>Review and reply to every customer request from one place.</p>
        </div>
      </div>
      <div className="support-inbox__stats">
        <div><strong>{overview?.total || 0}</strong><span>Total</span></div>
        <div><strong>{overview?.byStatus?.new || 0}</strong><span>New</span></div>
        <div><strong>{overview?.byStatus?.in_progress || 0}</strong><span>In progress</span></div>
        <div><strong>{overview?.byStatus?.awaiting_customer || 0}</strong><span>Awaiting customer</span></div>
        <div><strong>{overview?.byStatus?.resolved || 0}</strong><span>Resolved</span></div>
        <div><strong>{overview?.unreadCustomerMessages || 0}</strong><span>Unread messages</span></div>
      </div>
      <div className="support-inbox__filters">
        <input aria-label="Search support requests" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Reference, customer, email, subject or shipment" />
        <select aria-label="Filter support status" value={status} onChange={(event) => setStatus(event.target.value)}>
          {statuses.map((item) => <option key={item} value={item}>{item === "all" ? "All statuses" : item.replaceAll("_", " ")}</option>)}
        </select>
      </div>
      {(error || message) && <p className={error ? "location-manager__error" : "location-manager__message"} role="status">{error || message}</p>}
      <div className="support-inbox__layout">
        <aside className="support-inbox__list">
          {loading ? <p>Loading requests...</p> : tickets.map((ticket) => (
            <button type="button" key={ticket.ticketNumber} className={selected?.ticketNumber === ticket.ticketNumber ? "is-active" : ""} onClick={() => openTicket(ticket)}>
              <span className="support-inbox__ticket-ref">{ticket.ticketNumber}</span>
              <strong>{ticket.subject}</strong>
              <small>{ticket.contactName} · {ticket.email}</small>
              <p>{ticket.messages?.at(-1)?.body || ticket.description}</p>
              <span>{ticket.status.replaceAll("_", " ")} · {new Date(ticket.lastActivityAt || ticket.updatedAt).toLocaleString()}</span>
              {ticket.unreadByAdmin > 0 && <b>{ticket.unreadByAdmin} unread</b>}
            </button>
          ))}
        </aside>
        <div className="support-inbox__workspace">
          {selected ? (
            <>
              <div className="support-inbox__context">
                <div>
                  <span className="ops-eyebrow">REQUEST CONTEXT</span>
                  <h2>{selected.ticketNumber}</h2>
                </div>
                <label>
                  Status
                  <select value={selected.status} onChange={(event) => updateStatus(event.target.value)}>
                    {statuses.slice(1).map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
                  </select>
                </label>
                <dl>
                  <div><dt>Customer</dt><dd>{selected.contactName}</dd></div>
                  <div><dt>Email</dt><dd>{selected.email}</dd></div>
                  <div><dt>Shipment</dt><dd>{selected.shipmentReference || "Not linked"}</dd></div>
                  <div><dt>Category</dt><dd>{selected.category.replaceAll("_", " ")}</dd></div>
                  {selected.holdContext && (
                    <>
                      <div><dt>Hold location</dt><dd>{selected.holdContext.location || "Not available"}</dd></div>
                      <div><dt>Customer requirement</dt><dd>{selected.holdContext.requiredAction || selected.holdContext.description || "No specific requirement recorded"}</dd></div>
                      <div><dt>Hold recorded</dt><dd>{selected.holdContext.placedAt ? new Date(selected.holdContext.placedAt).toLocaleString() : "Not available"}</dd></div>
                      <div><dt>Reminders sent</dt><dd>{selected.reminderState?.count || 0}</dd></div>
                    </>
                  )}
                </dl>
                {selected.shipmentReference && (
                  <a className="ops-secondary-button" href={`/operations?shipment=${encodeURIComponent(selected.shipmentReference)}`}>
                    Open shipment
                  </a>
                )}
              </div>
              <SupportConversation ticketNumber={selected.ticketNumber} admin />
              <form className="support-inbox__note" onSubmit={addNote}>
                <h3>Private internal note</h3>
                <textarea rows="3" maxLength={3000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Visible to Operations only" />
                <button className="ops-secondary-button" type="submit" disabled={!note.trim()}>Add private note</button>
              </form>
              {selected.internalNotes?.length > 0 && (
                <div className="support-inbox__notes">
                  {selected.internalNotes.map((item, index) => <p key={`${item.createdAt}-${index}`}>{item.body}<small>{new Date(item.createdAt).toLocaleString()}</small></p>)}
                </div>
              )}
            </>
          ) : <div className="support-inbox__empty">Select a request to open its conversation.</div>}
        </div>
      </div>
    </section>
  );
}

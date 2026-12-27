import { useCallback, useEffect, useState } from "react";
import PhoneInput from "./PhoneInput.jsx";
import SupportConversation from "./SupportConversation.jsx";
import TrackingMap from "./TrackingMap.jsx";
import ShipmentTrackingView from "./ShipmentTrackingView.jsx";

const navigation = [
  ["Overview", "/account", "⌂"],
  ["My Shipments", "/account/shipments", "◇"],
  ["Book a Shipment", "/account/book", "+"],
  ["Address Book", "/account/addresses", "⌖"],
  ["Quotes & Invoices", "/account/quotes", "▤"],
  ["Support Centre", "/account/support", "◌"],
  ["My Profile", "/account/profile", "○"],
  ["Account Settings", "/account/settings", "⚙"],
];

const formatStatus = (value = "") => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const formatDate = (value) => value && !Number.isNaN(new Date(value).getTime())
  ? new Date(value).toLocaleDateString()
  : "To be confirmed";
const formatDateTime = (value) => value && !Number.isNaN(new Date(value).getTime())
  ? new Date(value).toLocaleString()
  : "Not available";

async function readJson(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return { message: text || "The server returned an invalid response." };
  }
}

function useAccountRequest(token) {
  return useCallback(async (url, options = {}) => {
    const response = await fetch(url, {
      ...options,
      headers: {
        ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });
    const data = await readJson(response);
    if (!response.ok) throw new Error(data.message || "The request could not be completed.");
    return data;
  }, [token]);
}

function AccountHeader({ user, onLogout, menuOpen, setMenuOpen }) {
  const initials = user.fullName.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  return (
    <header className="account-mobile-header">
      <button type="button" className="account-menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-controls="account-navigation">
        <span>☰</span> Menu
      </button>
      <a href="/account" className="customer-brand"><span className="customer-brand-mark">R</span><span>RIHLA <small>GLOBAL</small></span></a>
      <button type="button" className="account-avatar-button" onClick={onLogout} title="Sign out">{initials}</button>
    </header>
  );
}

function AccountNavigation({ user, onLogout, open }) {
  const path = window.location.pathname;
  const active = path === "/account" ? "/account" : path.startsWith("/account/shipments") ? "/account/shipments" : path;
  return (
    <aside className={`account-sidebar${open ? " is-open" : ""}`} id="account-navigation">
      <a href="/" className="customer-brand account-sidebar-brand"><span className="customer-brand-mark">R</span><span>RIHLA <small>GLOBAL</small></span></a>
      <div className="account-sidebar-user">
        <span>{user.fullName.charAt(0).toUpperCase()}</span>
        <div><strong>{user.fullName}</strong><small>{user.email}</small></div>
      </div>
      <nav aria-label="Customer account">
        {navigation.map(([label, href, icon]) => (
          <a key={href} href={href} aria-current={active === href ? "page" : undefined} className={active === href ? "is-active" : ""}>
            <span aria-hidden="true">{icon}</span>{label}
          </a>
        ))}
      </nav>
      <div className="account-sidebar-footer">
        <a href="/contact">Help & contact</a>
        <button type="button" onClick={onLogout}>Sign out</button>
      </div>
    </aside>
  );
}

function OverviewPage({ token }) {
  const request = useAccountRequest(token);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    request("/api/account/overview").then((result) => setData(result.overview)).catch((loadError) => setError(loadError.message));
  }, [request, token]);
  if (error) return <div className="account-feedback is-error" role="alert">{error}</div>;
  if (!data) return <div className="account-page-loading">Loading your account...</div>;
  const recent = data.recentShipments || [];
  return (
    <>
      <section className="account-page-heading">
        <div><span className="account-kicker">OVERVIEW</span><h1>Welcome back, {data.user.fullName.split(" ")[0]}.</h1><p>Manage shipments, records and account preferences in one place.</p><small className="account-verification-state">{data.user.emailVerified ? "Email verified" : "Email not verified"} · {data.user.phone ? (data.user.phoneVerified ? "Phone verified" : "Phone not verified") : "No phone on file"}</small></div>
        <div className="account-heading-actions"><a href="/account/settings">Account settings</a><a className="account-primary-action" href="/account/book">Book a shipment <span>→</span></a></div>
      </section>
      <section className="account-stat-grid" aria-label="Shipment summary">
        {[
          ["Active shipments", data.counts.active],
          ["Awaiting confirmation", data.counts.awaitingConfirmation],
          ["In transit", data.counts.inTransit],
          ["Out for delivery", data.counts.outForDelivery],
          ["Delivered", data.counts.delivered],
          ["Action required", data.counts.requiringAction],
        ].map(([label, value]) => <article key={label}><span>{label}</span><strong>{value}</strong></article>)}
      </section>
      <div className="account-overview-grid">
        <section className="account-panel account-recent-panel">
          <div className="account-section-title"><div><span className="account-kicker">LATEST SHIPMENTS</span><h2>Recent activity</h2></div><a href="/account/shipments">View all</a></div>
          {recent.length === 0 ? <div className="account-empty"><h3>No shipments yet</h3><p>Your confirmed bookings and route progress will appear here.</p><a className="account-primary-action" href="/account/book">Book your first shipment</a></div> : (
            <div className="account-shipment-previews">
              {recent.slice(0, 3).map((shipment) => (
                <article key={shipment.trackingNumber}>
                  <div className="account-shipment-preview-copy">
                    <div><span>{shipment.service}</span><strong>{shipment.trackingNumber}</strong></div>
                    <p>{shipment.route?.origin?.city || "Origin"} → {shipment.route?.destination?.city || "Destination"}</p>
                    <div className="account-preview-meta"><span>{formatStatus(shipment.journey?.currentStop?.status || shipment.status)}</span><span>{shipment.journey?.lastConfirmedLocation?.name || "No confirmed location"}</span><span>{formatDate(shipment.estimatedDelivery)}</span><span>{shipment.journey?.stops?.filter((stop) => ["departed", "completed"].includes(stop.status)).length || 0}/{shipment.journey?.stops?.length || 0} route locations completed</span></div>
                  </div>
                  {shipment.map?.journey && <div className="account-preview-map"><TrackingMap mapData={shipment.map} /></div>}
                  <a href={`/account/shipments/${encodeURIComponent(shipment.trackingNumber)}`}>View full tracking <span>→</span></a>
                </article>
              ))}
            </div>
          )}
        </section>
        <aside className="account-overview-side">
          <section className="account-panel">
            <div className="account-section-title"><div><span className="account-kicker">IMPORTANT</span><h2>Updates requiring attention</h2></div></div>
            {data.alerts.length ? <ul className="account-alert-list">{data.alerts.map((alert) => <li key={alert.id}><strong>{alert.title}</strong><span>{alert.message}</span><small>{formatDate(alert.createdAt)}</small></li>)}</ul> : <p className="account-muted">No customer action is currently required.</p>}
          </section>
          <section className="account-panel">
            <span className="account-kicker">QUICK ACTIONS</span>
            <div className="account-quick-actions">
              <a href="/account/book">Book a shipment</a><a href="/track">Track a shipment</a><a href="/account/addresses">Manage addresses</a><a href="/account/quotes">View quotes</a><a href="/account/support">Contact support</a>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}

function ShipmentsPage({ token }) {
  const request = useAccountRequest(token);
  const detailNumber = window.location.pathname.split("/account/shipments/")[1];
  const [shipments, setShipments] = useState([]);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  useEffect(() => {
    const query = new URLSearchParams({ page: String(page), limit: "12" });
    if (search) query.set("search", search);
    if (status !== "all") query.set("category", status);
    if (dateFrom) query.set("dateFrom", dateFrom);
    if (dateTo) query.set("dateTo", dateTo);
    const url = detailNumber
      ? `/api/account/shipments/${encodeURIComponent(decodeURIComponent(detailNumber))}`
      : `/api/shipments/my?${query}`;
    request(url).then((result) => {
      if (detailNumber) setDetail(result.shipment);
      else {
        setShipments(result.shipments || []);
        setPagination(result.pagination || { page, totalPages: 1, total: 0 });
      }
    }).catch((loadError) => setError(loadError.message)).finally(() => setLoading(false));
  }, [request, token, detailNumber, search, status, dateFrom, dateTo, page]);
  if (loading) return <div className="account-page-loading">Loading shipments...</div>;
  if (error) return <div className="account-feedback is-error" role="alert">{error}</div>;
  if (detail) return (
    <>
      <section className="account-page-heading">
        <div><a className="account-back-link" href="/account/shipments">← My Shipments</a><span className="account-kicker">SHIPMENT {detail.trackingNumber}</span><h1>{detail.route?.origin?.city || "Origin"} to {detail.route?.destination?.city || "Destination"}</h1><p>{formatStatus(detail.service)} · Booked {formatDate(detail.createdAt)}</p></div>
        <a className="account-secondary-action" href={`/contact?shipment=${encodeURIComponent(detail.trackingNumber)}`}>Get shipment support</a>
      </section>
      <ShipmentTrackingView shipment={detail} />
      <div className="account-detail-grid">
        <section className="account-panel"><span className="account-kicker">SHIPMENT INFORMATION</span><dl className="account-definition-list"><div><dt>Tracking number</dt><dd>{detail.trackingNumber}</dd></div><div><dt>Service</dt><dd>{formatStatus(detail.service)}</dd></div><div><dt>Booking status</dt><dd>{formatStatus(detail.bookingStatus)}</dd></div><div><dt>Quote</dt><dd>{detail.quote?.amount ? `${detail.quote.currency} ${Number(detail.quote.amount).toFixed(2)}` : "Not available"}</dd></div></dl></section>
        <section className="account-panel"><span className="account-kicker">PEOPLE & CONTENTS</span><dl className="account-definition-list"><div><dt>Sender</dt><dd>{detail.sender?.contactName || detail.route?.origin?.city}</dd></div><div><dt>Recipient</dt><dd>{detail.recipient?.contactName || detail.route?.destination?.city}</dd></div><div><dt>Contents</dt><dd>{detail.packages?.length ? detail.packages.map((item) => `${item.quantity || 1} × ${item.description}`).join(", ") : detail.parcel?.description || "Not available"}</dd></div></dl></section>
      </div>
    </>
  );
  const filtered = shipments;
  return (
    <>
      <section className="account-page-heading"><div><span className="account-kicker">MY SHIPMENTS</span><h1>Your shipments</h1><p>Search records and open authoritative route tracking for any shipment.</p></div><a className="account-primary-action" href="/account/book">Book a shipment</a></section>
      <section className="account-filter-bar">
        <label>Tracking number<input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search tracking number" /></label>
        <label>Status<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="all">All shipments</option><option value="active">Active</option><option value="awaiting_confirmation">Awaiting confirmation</option><option value="in_transit">In transit</option><option value="out_for_delivery">Out for delivery</option><option value="delivered">Delivered</option><option value="on_hold">Exceptions / on hold</option><option value="cancelled">Cancelled</option></select></label>
        <label>From date<input type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setPage(1); }} /></label>
        <label>To date<input type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPage(1); }} /></label>
      </section>
      {filtered.length === 0 ? <div className="account-empty account-panel"><h2>No matching shipments</h2><p>Change the filters or book a new shipment.</p></div> : <div className="account-table-list">{filtered.map((shipment) => (
        <article key={shipment.trackingNumber} className="account-shipment-row">
          <div><span className="account-kicker">{formatStatus(shipment.service)}</span><strong>{shipment.trackingNumber}</strong><small>Booked {formatDate(shipment.createdAt)}</small></div>
          <div><span>{shipment.route?.origin?.city || "Origin"} → {shipment.route?.destination?.city || "Destination"}</span><small>{formatDate(shipment.estimatedDelivery)}</small></div>
          <div><span className={`account-status-pill is-${shipment.status}`}>{formatStatus(shipment.status)}</span><small>{shipment.journey?.lastConfirmedLocation?.name || (shipment.bookingStatus === "pending_review" ? "Awaiting operations review" : "Location pending")}</small></div>
          <a href={`/account/shipments/${encodeURIComponent(shipment.trackingNumber)}`}>View shipment →</a>
        </article>
      ))}</div>}
      {pagination.totalPages > 1 && <nav className="account-pagination" aria-label="Shipment pages"><button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button><span>Page {pagination.page} of {pagination.totalPages} · {pagination.total} shipments</span><button type="button" disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)}>Next</button></nav>}
    </>
  );
}

function AddressesPage({ token, user, setUser }) {
  const request = useAccountRequest(token);
  const blank = { label: "", category: "home", contactName: user.fullName || "", companyName: "", email: "", phone: user.phone || "", country: user.countryOfResidence || "", state: "", city: "", postalCode: "", street: "", building: "", district: "", additionalInformation: "", deliveryInstructions: "", defaultSender: false, defaultRecipient: false, frequentlyUsed: false };
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const save = async (event) => {
    event.preventDefault();
    setMessage(""); setError("");
    try {
      const response = await request(editing ? `/api/account/addresses/${editing._id}` : "/api/account/addresses", { method: editing ? "PATCH" : "POST", body: JSON.stringify(form) });
      setUser((current) => ({ ...current, savedAddresses: editing ? current.savedAddresses.map((item) => item._id === editing._id ? response.address : item) : [...(current.savedAddresses || []), response.address] }));
      setEditing(null); setForm(blank); setMessage(response.message);
    } catch (saveError) { setError(saveError.message); }
  };
  const remove = async (address) => {
    if (!window.confirm(`Delete ${address.label}? Historical shipments keep their original address record.`)) return;
    try {
      const response = await request(`/api/account/addresses/${address._id}`, { method: "DELETE" });
      setUser((current) => ({ ...current, savedAddresses: current.savedAddresses.filter((item) => item._id !== address._id) }));
      setMessage(response.message);
    } catch (removeError) { setError(removeError.message); }
  };
  return (
    <>
      <section className="account-page-heading"><div><span className="account-kicker">ADDRESS BOOK</span><h1>Saved addresses</h1><p>Keep sender and recipient details ready without changing historical shipments.</p></div><button className="account-primary-action" type="button" onClick={() => { setEditing(null); setForm(blank); }}>Add address</button></section>
      {error && <div className="account-feedback is-error" role="alert">{error}</div>}{message && <div className="account-feedback">{message}</div>}
      <div className="account-two-column">
        <div className="account-address-grid">
          {(user.savedAddresses || []).length === 0 ? <div className="account-empty account-panel"><h2>No saved addresses</h2><p>Add an address for faster booking.</p></div> : user.savedAddresses.map((address) => (
            <article className="account-address-card" key={address._id}><div><span>{formatStatus(address.category)}</span><strong>{address.label}</strong>{address.defaultSender && <small>Default sender</small>}{address.defaultRecipient && <small>Default recipient</small>}{address.frequentlyUsed && <small>Frequently used</small>}</div><p>{address.contactName}<br />{address.street}{address.building ? `, ${address.building}` : ""}<br />{[address.city, address.state, address.country].filter(Boolean).join(", ")}</p><small>{address.phone}</small><div><button type="button" onClick={() => { setEditing(address); setForm({ ...address, coordinates: address.coordinates || {} }); }}>Edit</button><button type="button" onClick={() => remove(address)}>Delete</button></div></article>
          ))}
        </div>
        <form className="account-panel account-form" onSubmit={save}>
          <h2>{editing ? `Edit ${editing.label}` : "Add address"}</h2>
          <div className="account-form-grid">
            <label>Address label<input required value={form.label} onChange={(event) => setForm({ ...form, label: event.target.value })} /></label>
            <label>Category<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}><option value="home">Home</option><option value="office">Office</option><option value="business">Business</option><option value="warehouse">Warehouse</option><option value="other">Other</option></select></label>
            <label>Contact name<input required value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} /></label>
            <label>Company<input value={form.companyName} onChange={(event) => setForm({ ...form, companyName: event.target.value })} /></label>
            <label className="account-field-full">Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
            <div className="account-field-full account-phone-field">
              <PhoneInput key={editing?._id || "new-address"} label="Phone" value={form.phone} onChange={(value) => setForm({ ...form, phone: value })} required />
            </div>
            <label>Country<input required value={form.country} onChange={(event) => setForm({ ...form, country: event.target.value })} /></label>
            <label>State / province<input value={form.state} onChange={(event) => setForm({ ...form, state: event.target.value })} /></label>
            <label>City<input required value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} /></label>
            <label>Postal code<input value={form.postalCode} onChange={(event) => setForm({ ...form, postalCode: event.target.value })} /></label>
            <label className="account-field-full">Street address<input required value={form.street} onChange={(event) => setForm({ ...form, street: event.target.value })} /></label>
            <label>Building / apartment<input value={form.building} onChange={(event) => setForm({ ...form, building: event.target.value })} /></label>
            <label>District<input value={form.district} onChange={(event) => setForm({ ...form, district: event.target.value })} /></label>
            <label className="account-field-full">Additional information<textarea value={form.additionalInformation} onChange={(event) => setForm({ ...form, additionalInformation: event.target.value })} /></label>
            <label className="account-field-full">Delivery instructions<textarea value={form.deliveryInstructions} onChange={(event) => setForm({ ...form, deliveryInstructions: event.target.value })} /></label>
          </div>
          <div className="account-checkbox-grid"><label><input type="checkbox" checked={form.defaultSender} onChange={(event) => setForm({ ...form, defaultSender: event.target.checked })} /> Default sender</label><label><input type="checkbox" checked={form.defaultRecipient} onChange={(event) => setForm({ ...form, defaultRecipient: event.target.checked })} /> Default recipient</label><label><input type="checkbox" checked={form.frequentlyUsed} onChange={(event) => setForm({ ...form, frequentlyUsed: event.target.checked })} /> Frequently used</label></div>
          <div className="account-form-actions"><button className="account-primary-action" type="submit">{editing ? "Save changes" : "Save address"}</button>{editing && <button type="button" onClick={() => { setEditing(null); setForm(blank); }}>Cancel</button>}</div>
        </form>
      </div>
    </>
  );
}

function QuotesPage({ token }) {
  const request = useAccountRequest(token);
  const [records, setRecords] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [bulkQuotes, setBulkQuotes] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    Promise.all([request("/api/payments/history"), request("/api/account/documents"), request("/api/account/quotes")])
      .then(([paymentData, documentData, quoteData]) => { setRecords(paymentData.payments || []); setDocuments(documentData.documents || []); setBulkQuotes(quoteData.quotes || []); })
      .catch((loadError) => setError(loadError.message));
  }, [request, token]);
  const download = async (record) => {
    setBusy(record.trackingNumber);
    try {
      const response = await fetch(`/api/payments/${encodeURIComponent(record.trackingNumber)}/receipt`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) { const data = await readJson(response); throw new Error(data.message); }
      const blob = await response.blob();
      const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `rihla-receipt-${record.trackingNumber}.html`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (downloadError) { setError(downloadError.message); } finally { setBusy(""); }
  };
  return (
    <>
      <section className="account-page-heading"><div><span className="account-kicker">QUOTES & INVOICES</span><h1>Financial records</h1><p>Actual shipment estimates, payment status and available receipts.</p></div></section>
      {error && <div className="account-feedback is-error" role="alert">{error}</div>}
      <section className="account-panel">
        <div className="account-section-title"><div><span className="account-kicker">BULK GOODS QUOTES</span><h2>Quote requests</h2></div><span>{bulkQuotes.length} requests</span></div>
        {bulkQuotes.length ? <div className="account-table-list">{bulkQuotes.map((quote) => <article className="account-financial-row" key={quote.requestNumber}><div><span className="account-kicker">{quote.requestNumber}</span><strong>{quote.quoteDetails?.currency && quote.quoteDetails?.transportCharge != null ? `${quote.quoteDetails.currency} ${(quote.quoteDetails.transportCharge + quote.quoteDetails.collectionCharge + quote.quoteDetails.handlingCharge).toFixed(2)}` : "Awaiting quote"}</strong><small>{quote.sender?.city} → {quote.recipient?.city}</small></div><div><span className={`account-status-pill is-${quote.status}`}>{formatStatus(quote.status)}</span><small>{quote.quoteDetails?.validUntil ? `Valid to ${formatDate(quote.quoteDetails.validUntil)}` : formatDate(quote.createdAt)}</small></div><div><a href={`/account/support?ticket=${encodeURIComponent(quote.supportTicketNumber)}`}>Open support request</a><small>{quote.cargoDescription}</small></div></article>)}</div> : <p className="account-muted">No Bulk Goods quote requests are attached to this account.</p>}
      </section>
      <section className="account-panel">
        <div className="account-section-title"><div><span className="account-kicker">QUOTE & PAYMENT HISTORY</span><h2>Shipment records</h2></div><span>{records.length} records</span></div>
        {records.length === 0 ? <div className="account-empty"><h3>No financial records</h3><p>Quotes tied to your bookings will appear here.</p></div> : <div className="account-table-list">{records.map((record) => (
          <article className="account-financial-row" key={record.trackingNumber}>
            <div>
              <span className="account-kicker">{record.trackingNumber}</span>
              <strong>{record.currency} {record.amount == null ? "—" : Number(record.amount).toFixed(2)}</strong>
              <small>{formatStatus(record.service)} · {record.quoteIndicative ? "Indicative estimate" : "Quote"}</small>
            </div>
            <div className="account-financial-status">
              <span className={`account-status-pill is-${record.status}`}>{formatStatus(record.status)}</span>
              <small>{record.quoteExpiresAt ? `Expires ${formatDate(record.quoteExpiresAt)}` : formatDate(record.createdAt)}</small>
            </div>
            <div className="account-financial-action">
              {record.status === "paid"
                ? <button type="button" onClick={() => download(record)} disabled={busy === record.trackingNumber}>Download receipt</button>
                : <a className={record.quoteIndicative ? "is-disabled" : ""} href={record.quoteIndicative ? undefined : `/account/pay/${encodeURIComponent(record.trackingNumber)}`} aria-disabled={record.quoteIndicative}>Pay</a>}
            </div>
            <a className="account-financial-link" href={`/account/shipments/${encodeURIComponent(record.trackingNumber)}`}>View shipment</a>
          </article>
        ))}</div>}
      </section>
      <section className="account-panel"><div className="account-section-title"><div><span className="account-kicker">DOCUMENT CENTRE</span><h2>Available documents</h2></div></div>{documents.length ? <ul className="account-document-list">{documents.map((document) => <li key={document.id}><div><strong>{document.title}</strong><span>{formatDate(document.createdAt)}</span></div><button type="button" onClick={() => download({ trackingNumber: document.trackingNumber })}>Download</button></li>)}</ul> : <p className="account-muted">No customer documents are currently available.</p>}</section>
    </>
  );
}

function SupportPage({ token }) {
  const request = useAccountRequest(token);
  const [tickets, setTickets] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    request("/api/support/tickets/mine").then((result) => {
      const nextTickets = result.tickets || [];
      setTickets(nextTickets);
      const requestedTicket = new URLSearchParams(window.location.search).get("ticket");
      if (requestedTicket) setSelected(nextTickets.find((ticket) => ticket.ticketNumber === requestedTicket) || { ticketNumber: requestedTicket });
    }).catch((loadError) => setError(loadError.message));
  }, [request, token]);
  if (selected) return <><a className="account-back-link" href="/account/support">← All support requests</a><SupportConversation ticketNumber={selected.ticketNumber} onClose={() => setSelected(null)} /></>;
  return (
    <><section className="account-page-heading"><div><span className="account-kicker">SUPPORT CENTRE</span><h1>Support conversations</h1><p>Continue existing conversations or submit a new shipment-related request.</p></div><a className="account-primary-action" href="/contact#support-request">New support request</a></section>{error && <div className="account-feedback is-error">{error}</div>}{tickets.length === 0 ? <div className="account-empty account-panel"><h2>No support requests</h2><p>Requests submitted while signed in will appear here.</p></div> : <div className="account-table-list">{tickets.map((ticket) => <article className="account-support-row" key={ticket.ticketNumber}><div><span className="account-kicker">{formatStatus(ticket.category)}</span><strong>{ticket.subject}</strong><small>{ticket.ticketNumber}</small></div><div><span className={`account-status-pill is-${ticket.status}`}>{formatStatus(ticket.status)}</span><small>{formatDate(ticket.lastActivityAt || ticket.createdAt)}</small></div><button type="button" onClick={() => setSelected(ticket)}>Open conversation</button></article>)}</div>}</>
  );
}

function PaymentPage({ token }) {
  const request = useAccountRequest(token);
  const trackingNumber = decodeURIComponent(window.location.pathname.split("/account/pay/")[1] || "");
  const [shipment, setShipment] = useState(null);
  const [method, setMethod] = useState("");
  const [cryptoAsset, setCryptoAsset] = useState("BTC");
  const [cryptoPayment, setCryptoPayment] = useState(null);
  const [cryptoHash, setCryptoHash] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!trackingNumber) return;
    request(`/api/account/shipments/${encodeURIComponent(trackingNumber)}`)
      .then((result) => setShipment(result.shipment))
      .catch((loadError) => setError(loadError.message));
  }, [request, trackingNumber]);

  const payByCard = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await request(`/api/payments/checkout/${encodeURIComponent(trackingNumber)}`, { method: "POST" });
      window.location.assign(result.checkout.checkoutUrl);
    } catch (paymentError) {
      setError(paymentError.message);
      setBusy(false);
    }
  };

  const prepareCrypto = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await request(`/api/payments/crypto/${encodeURIComponent(trackingNumber)}`, {
        method: "POST",
        body: JSON.stringify({ asset: cryptoAsset }),
      });
      setCryptoPayment(result.payment);
    } catch (paymentError) {
      setError(paymentError.message);
    } finally {
      setBusy(false);
    }
  };

  const submitCrypto = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await request(`/api/payments/crypto/${encodeURIComponent(trackingNumber)}/transaction`, {
        method: "POST",
        body: JSON.stringify({ txHash: cryptoHash }),
      });
      setCryptoPayment((current) => ({ ...current, status: result.status, message: result.message }));
    } catch (paymentError) {
      setError(paymentError.message);
    } finally {
      setBusy(false);
    }
  };

  if (!trackingNumber) return <div className="account-feedback is-error" role="alert">Select a shipment before choosing a payment method.</div>;
  if (error && !shipment) return <div className="account-feedback is-error" role="alert">{error}</div>;
  if (!shipment) return <div className="account-page-loading">Preparing payment...</div>;
  const amount = shipment.quote?.amount == null ? "—" : Number(shipment.quote.amount).toFixed(2);
  return (
    <>
      <section className="account-page-heading">
        <div>
          <a className="account-back-link" href="/account/quotes">← Quotes & Invoices</a>
          <span className="account-kicker">PAYMENT</span>
          <h1>Pay for {shipment.trackingNumber}</h1>
          <p>Choose a supported payment method after reviewing the approved quote.</p>
        </div>
      </section>
      {error && <div className="account-feedback is-error" role="alert">{error}</div>}
      <section className="account-payment-summary account-panel">
        <div><span className="account-kicker">AMOUNT DUE</span><strong>{shipment.quote?.currency || "AED"} {amount}</strong></div>
        <div><span className="account-kicker">PAYMENT STATUS</span><strong>{formatStatus(shipment.payment?.status || "pending")}</strong></div>
        <div><span className="account-kicker">QUOTE VALIDITY</span><strong>{formatDate(shipment.quote?.expiresAt)}</strong></div>
      </section>
      <section className="account-payment-methods account-panel">
        <div className="account-section-title"><div><span className="account-kicker">PAYMENT METHOD</span><h2>Choose how to pay</h2></div></div>
        <div className="account-method-grid">
          <button type="button" className={method === "card" ? "is-selected" : ""} onClick={() => setMethod("card")}><span>Card</span><strong>Pay securely by card</strong><small>Continue to the configured card checkout.</small></button>
          <button type="button" className={method === "crypto" ? "is-selected" : ""} onClick={() => setMethod("crypto")}><span>Crypto</span><strong>Pay with supported assets</strong><small>BTC, ETH, USDC or USDT on the displayed network.</small></button>
        </div>
        {method === "card" && <div className="account-payment-method-detail"><p>The next step opens RIHLA’s configured card checkout.</p><button type="button" className="account-primary-action" onClick={payByCard} disabled={busy}>Continue to card payment</button></div>}
        {method === "crypto" && <div className="account-payment-method-detail">
          {!cryptoPayment ? <>
            <label>Asset and network<select value={cryptoAsset} onChange={(event) => setCryptoAsset(event.target.value)}><option value="BTC">BTC · Bitcoin mainnet</option><option value="ETH">ETH · Ethereum mainnet</option><option value="USDC">USDC · Ethereum ERC-20</option><option value="USDT">USDT · Tron TRC-20</option></select></label>
            <button type="button" className="account-primary-action" onClick={prepareCrypto} disabled={busy}>Show payment details</button>
          </> : <>
            <div className="account-crypto-details">
              <div><span>Asset</span><strong>{cryptoPayment.asset}</strong></div>
              <div><span>Exact amount</span><strong>{cryptoPayment.amount}</strong></div>
              <div><span>Network</span><strong>{cryptoPayment.network}</strong></div>
              <div className="account-field-full"><span>Deposit address</span><code>{cryptoPayment.address}</code></div>
            </div>
            <p className="account-muted">Only send the displayed asset on the displayed network. RIHLA staff must verify the transfer before payment is confirmed.</p>
            {cryptoPayment.status === "manual_review" ? <div className="account-feedback">{cryptoPayment.message || "Transaction submitted for staff verification."}</div> : <div className="account-form"><label>Transaction hash<input value={cryptoHash} onChange={(event) => setCryptoHash(event.target.value)} placeholder="Paste the transaction hash" /></label><button type="button" className="account-primary-action" onClick={submitCrypto} disabled={!cryptoHash.trim() || busy}>Submit for verification</button></div>}
          </>}
        </div>}
      </section>
    </>
  );
}

function ProfilePage({ token, user, setUser }) {
  const request = useAccountRequest(token);
  const [tab, setTab] = useState("personal");
  const [form, setForm] = useState({
    firstName: user.firstName || user.fullName.split(" ")[0] || "",
    lastName: user.lastName || user.fullName.split(" ").slice(1).join(" "),
    email: user.email,
    phone: user.phone || "",
    secondaryPhone: user.secondaryPhone || "",
    profileImage: user.profileImage || "",
    countryOfResidence: user.countryOfResidence || "",
    preferredContactMethod: user.preferredContactMethod || "email",
    currentPassword: "",
  });
  const [business, setBusiness] = useState({ ...user.businessProfile });
  const [feedback, setFeedback] = useState({ error: "", success: "" });
  const savePersonal = async (event) => {
    event.preventDefault(); setFeedback({ error: "", success: "" });
    try { const result = await request("/api/account/profile", { method: "PATCH", body: JSON.stringify(form) }); setUser(result.user); setFeedback({ success: result.message, error: "" }); setForm((current) => ({ ...current, currentPassword: "" })); } catch (error) { setFeedback({ error: error.message, success: "" }); }
  };
  const saveBusiness = async (event) => {
    event.preventDefault(); setFeedback({ error: "", success: "" });
    try { const result = await request("/api/account/business-profile", { method: "PATCH", body: JSON.stringify(business) }); setUser((current) => ({ ...current, businessProfile: result.businessProfile })); setFeedback({ success: result.message, error: "" }); } catch (error) { setFeedback({ error: error.message, success: "" }); }
  };
  const verifyEmail = async () => {
    try { const result = await request("/api/account/verify-email/request", { method: "POST" }); setFeedback({ success: result.developmentToken ? `${result.message} Development token: ${result.developmentToken}` : result.message, error: "" }); } catch (error) { setFeedback({ error: error.message, success: "" }); }
  };
  return (
    <>
      <section className="account-page-heading"><div><span className="account-kicker">MY PROFILE</span><h1>Personal and business profile</h1><p>Keep contact and business records accurate. Changing email or phone requires your password and resets verification.</p></div></section>
      <div className="account-tabs" role="tablist"><button role="tab" aria-selected={tab === "personal"} onClick={() => setTab("personal")}>Personal information</button><button role="tab" aria-selected={tab === "business"} onClick={() => setTab("business")}>Business profile</button></div>
      {feedback.error && <div className="account-feedback is-error">{feedback.error}</div>}{feedback.success && <div className="account-feedback">{feedback.success}</div>}
      {tab === "personal" ? <form className="account-panel account-form" onSubmit={savePersonal}><div className="account-form-grid"><label>First name<input required value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} /></label><label>Last name<input required value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} /></label><label>Profile image URL<input type="url" value={form.profileImage} onChange={(event) => setForm({ ...form, profileImage: event.target.value })} /></label><label>Country of residence<input value={form.countryOfResidence} onChange={(event) => setForm({ ...form, countryOfResidence: event.target.value })} /></label><label className="account-field-full">Email <small>{user.emailVerified ? "Verified" : "Not verified"}</small><input type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label><div className="account-field-full account-phone-field"><PhoneInput label={`Primary phone · ${user.phoneVerified ? "verified" : "not verified"}`} value={form.phone} onChange={(value) => setForm({ ...form, phone: value })} /></div><div className="account-field-full account-phone-field"><PhoneInput label="Secondary phone" value={form.secondaryPhone} onChange={(value) => setForm({ ...form, secondaryPhone: value })} /></div><label className="account-field-full">Preferred contact<select value={form.preferredContactMethod} onChange={(event) => setForm({ ...form, preferredContactMethod: event.target.value })}><option value="email">Email</option><option value="phone">Phone</option><option value="whatsapp">WhatsApp</option></select></label><label className="account-field-full">Current password <small>Required only when changing email or primary phone</small><input type="password" autoComplete="current-password" value={form.currentPassword} onChange={(event) => setForm({ ...form, currentPassword: event.target.value })} /></label></div><div className="account-form-actions"><button className="account-primary-action" type="submit">Save profile</button>{!user.emailVerified && <button type="button" onClick={verifyEmail}>Request email verification</button>}</div></form> : <form className="account-panel account-form" onSubmit={saveBusiness}><label className="account-toggle"><input type="checkbox" checked={Boolean(business.enabled)} onChange={(event) => setBusiness({ ...business, enabled: event.target.checked })} /> I use this account for business shipping</label><div className="account-form-grid">{[["Registered business name", "registeredName"], ["Trading name", "tradingName"], ["Registration number", "registrationNumber"], ["VAT / tax ID", "taxId"], ["Business email", "email"], ["Primary business contact", "primaryContact"], ["Billing contact", "billingContact"], ["Registered address", "registeredAddress"], ["Shipping address", "shippingAddress"]].map(([label, key]) => <label key={key} className={key === "email" ? "account-field-full" : ""}>{label}<input value={business[key] || ""} onChange={(event) => setBusiness({ ...business, [key]: event.target.value })} /></label>)}<div className="account-field-full account-phone-field"><PhoneInput label="Business telephone" value={business.phone || ""} onChange={(value) => setBusiness({ ...business, phone: value })} /></div><label className="account-field-full">Additional business information<textarea value={business.additionalInformation || ""} onChange={(event) => setBusiness({ ...business, additionalInformation: event.target.value })} /></label></div><div className="account-form-actions"><button className="account-primary-action" type="submit">Save business profile</button></div></form>}
    </>
  );
}

const notificationFields = [
  ["bookingReceived", "Booking received"], ["shipmentConfirmed", "Shipment confirmed"], ["collectionCompleted", "Collection completed"], ["shipmentMovement", "Shipment movement"], ["routeArrival", "Route location arrival"], ["customsProcessing", "Customs processing"], ["customsAction", "Customs action required"], ["customsRelease", "Customs release"], ["outForDelivery", "Out for delivery"], ["deliveryException", "Delivery exception"], ["delivered", "Delivered"], ["supportMessages", "Support messages"], ["securityAlerts", "Account security alerts"], ["verificationUpdates", "Verification updates"], ["accountChanges", "Important account changes"], ["serviceAnnouncements", "Service announcements"], ["promotionalCommunications", "Promotional communications"],
];

function SecuritySettings({ user, setUser, request, setFeedback }) {
  const [phoneCode, setPhoneCode] = useState("");
  const [password, setPassword] = useState("");
  const [sessions, setSessions] = useState([]);
  const [activity, setActivity] = useState([]);
  const [totp, setTotp] = useState(null);
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState([]);

  useEffect(() => {
    Promise.all([request("/api/security/sessions"), request("/api/security/login-activity")])
      .then(([sessionData, activityData]) => {
        setSessions(sessionData.sessions || []);
        setActivity(activityData.activity || []);
      })
      .catch((error) => setFeedback({ error: error.message, success: "" }));
  }, [request, setFeedback]);

  const run = async (url, body, success) => {
    setFeedback({ error: "", success: "" });
    try {
      const result = await request(url, body ? { method: "POST", body: JSON.stringify(body) } : {});
      setFeedback({ error: "", success: result.message || success || "Security settings updated." });
      return result;
    } catch (error) {
      setFeedback({ error: error.message, success: "" });
      return null;
    }
  };
  const reloadSessions = () => request("/api/security/sessions").then((data) => setSessions(data.sessions || []));
  const requestPhone = async () => run("/api/security/phone/request");
  const confirmPhone = async () => {
    const result = await run("/api/security/phone/confirm", { code: phoneCode });
    if (result) {
      setPhoneCode("");
      setUser((current) => ({ ...current, phoneVerified: true }));
    }
  };
  const beginTotp = async () => {
    const result = await run("/api/security/two-factor/authenticator/begin", { password });
    if (result) {
      setTotp(result);
      setRecoveryCodes([]);
    }
  };
  const confirmTotp = async () => {
    const result = await run("/api/security/two-factor/authenticator/confirm", { code: totpCode });
    if (result) {
      setTotp(null);
      setTotpCode("");
      setRecoveryCodes(result.recoveryCodes || []);
      setUser((current) => ({ ...current, twoFactorEnabled: true, twoFactorMethod: "authenticator" }));
    }
  };
  const enableSms = async () => {
    const result = await run("/api/security/two-factor/sms", { password });
    if (result) {
      setRecoveryCodes(result.recoveryCodes || []);
      setUser((current) => ({ ...current, twoFactorEnabled: true, twoFactorMethod: "sms" }));
    }
  };
  const disableTwoFactor = async () => {
    const result = await run("/api/security/two-factor/disable", { password });
    if (result) setUser((current) => ({ ...current, twoFactorEnabled: false }));
  };
  const revokeSession = async (sessionId) => {
    setFeedback({ error: "", success: "" });
    try {
      await request(`/api/security/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" });
      await reloadSessions();
      setFeedback({ error: "", success: "Session revoked." });
    } catch (error) {
      setFeedback({ error: error.message, success: "" });
    }
  };
  const revokeOthers = async () => {
    const result = await run("/api/security/sessions/revoke-others", { password });
    if (result) {
      await reloadSessions();
    }
  };

  return (
    <section className="account-panel account-form">
      <h2>Login & security</h2>
      <div className="account-security-block">
        <h3>Verification</h3>
        <dl className="account-definition-list">
          <div><dt>Email verification</dt><dd>{user.emailVerified ? "Verified" : "Not verified — request verification from My Profile"}</dd></div>
          <div><dt>Phone verification</dt><dd>{user.phoneVerified ? "Verified" : "Not verified"}</dd></div>
        </dl>
        {!user.phoneVerified && user.phone && <>
          <button type="button" className="account-secondary-action" onClick={requestPhone}>Send SMS verification code</button>
          <label>Phone verification code<input value={phoneCode} onChange={(event) => setPhoneCode(event.target.value)} inputMode="numeric" maxLength={6} /></label>
          <button type="button" className="account-primary-action" onClick={confirmPhone} disabled={!phoneCode.trim()}>Verify phone</button>
          {!user.notificationCapabilities?.sms && <p className="account-muted">Bird SMS must be configured with BIRD_API_TOKEN and BIRD_SMS_FROM before codes can be sent.</p>}
        </>}
        {!user.phone && <p className="account-muted">Add a phone number in My Profile before requesting verification.</p>}
      </div>
      <div className="account-security-block">
        <h3>Two-factor authentication</h3>
        <p className="account-muted">{user.twoFactorEnabled ? `Enabled using ${user.twoFactorMethod === "sms" ? "SMS" : "an authenticator app"}.` : "Not enabled."}</p>
        <label>Current password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" /></label>
        {!user.twoFactorEnabled && <>
          <div className="account-security-actions">
            <button type="button" className="account-primary-action" onClick={beginTotp} disabled={!password}>Set up authenticator app</button>
            <button type="button" className="account-secondary-action" onClick={enableSms} disabled={!password || !user.phoneVerified || !user.notificationCapabilities?.sms}>Enable SMS two-factor</button>
          </div>
        </>}
        {user.twoFactorEnabled && <button type="button" className="account-danger-action" onClick={disableTwoFactor} disabled={!password}>Disable two-factor authentication</button>}
        {totp && <div className="account-totp-setup">
          <strong>Add this account to your authenticator app</strong>
          <p className="account-muted">Enter the setup key below or use the otpauth URL in a compatible authenticator.</p>
          <code>{totp.secret}</code>
          <a href={totp.otpauthUrl}>Open authenticator setup</a>
          <label>Authenticator code<input value={totpCode} onChange={(event) => setTotpCode(event.target.value)} inputMode="numeric" maxLength={6} /></label>
          <button type="button" className="account-primary-action" onClick={confirmTotp} disabled={totpCode.length !== 6}>Confirm authenticator</button>
        </div>}
        {recoveryCodes.length > 0 && <div className="account-recovery-codes"><strong>Save these recovery codes now</strong><p>Each code can be used once. They will not be shown again.</p>{recoveryCodes.map((code) => <code key={code}>{code}</code>)}</div>}
      </div>
      <div className="account-security-block">
        <h3>Active sessions</h3>
        <div className="account-session-list">
          {sessions.map((session) => <article key={session.id}><div><strong>{session.current ? "Current session" : session.userAgent || "Signed-in device"}</strong><span>{session.ipAddress || "IP unavailable"}</span><small>Last active {formatDateTime(session.lastSeenAt)} · Expires {formatDate(session.expiresAt)}</small></div>{!session.current && <button type="button" onClick={() => revokeSession(session.id)}>Sign out</button>}</article>)}
        </div>
        <button type="button" className="account-secondary-action" onClick={revokeOthers} disabled={!password}>Sign out all other sessions</button>
      </div>
      <div className="account-security-block">
        <h3>Login activity</h3>
        {activity.length ? <ul className="account-activity-list">{activity.map((item, index) => <li key={`${item.timestamp}-${index}`}><strong>{formatStatus(item.action)}</strong><span>{item.detail}</span><time>{formatDateTime(item.timestamp)}</time></li>)}</ul> : <p className="account-muted">No recent security activity.</p>}
      </div>
    </section>
  );
}

function SettingsPage({ token, user, setUser }) {
  const request = useAccountRequest(token);
  const [tab, setTab] = useState("personal");
  const [delivery, setDelivery] = useState(user.deliveryPreferences || {});
  const [regional, setRegional] = useState(user.regionalPreferences || {});
  const [notifications, setNotifications] = useState(user.notificationPreferences || {});
  const [security, setSecurity] = useState({ currentPassword: "", newPassword: "" });
  const [closure, setClosure] = useState({ currentPassword: "", reason: "" });
  const [feedback, setFeedback] = useState({ error: "", success: "" });
  const savePreferences = async () => {
    setFeedback({ error: "", success: "" });
    const availableNotifications = { ...notifications };
    for (const channel of ["email", "sms", "whatsapp"]) {
      if (!user.notificationCapabilities?.[channel]) availableNotifications[channel] = false;
    }
    try { const result = await request("/api/account/preferences", { method: "PATCH", body: JSON.stringify({ delivery, regional, notifications: availableNotifications }) }); setUser((current) => ({ ...current, deliveryPreferences: result.deliveryPreferences, regionalPreferences: result.regionalPreferences, notificationPreferences: result.notificationPreferences })); setNotifications(result.notificationPreferences); setFeedback({ success: result.message, error: "" }); } catch (error) { setFeedback({ error: error.message, success: "" }); }
  };
  const changePassword = async (event) => { event.preventDefault(); setFeedback({ error: "", success: "" }); try { const result = await request("/api/account/change-password", { method: "POST", body: JSON.stringify(security) }); setSecurity({ currentPassword: "", newPassword: "" }); setFeedback({ success: result.message, error: "" }); } catch (error) { setFeedback({ error: error.message, success: "" }); } };
  const requestClosure = async (event) => { event.preventDefault(); if (!window.confirm("Submit an account closure request for staff review?")) return; try { const result = await request("/api/account/closure", { method: "POST", body: JSON.stringify(closure) }); setUser((current) => ({ ...current, accountClosure: result.accountClosure })); setFeedback({ success: result.message, error: "" }); } catch (error) { setFeedback({ error: error.message, success: "" }); } };
  const accountStatusLabels = {
    none: "Active",
    requested: "Closure requested",
    reviewing: "Closure under review",
    closed: "Closed",
    cancelled: "Active",
  };
  const accountStatus = accountStatusLabels[user.accountClosure?.status || "none"] || "Active";
  return (
    <>
      <section className="account-page-heading"><div><span className="account-kicker">ACCOUNT SETTINGS</span><h1>Preferences and security</h1><p>Configure only supported account options. Shipment-specific requests still require an authorised workflow.</p></div></section>
      <div className="account-settings-layout">
        <nav className="account-settings-nav" aria-label="Account settings sections">{[["personal", "Personal information"], ["delivery", "Delivery preferences"], ["notifications", "Notifications"], ["security", "Login & security"], ["regional", "Regional preferences"], ["management", "Account management"]].map(([value, label]) => <button type="button" key={value} className={tab === value ? "is-active" : ""} onClick={() => setTab(value)}>{label}</button>)}</nav>
        <div>
          {feedback.error && <div className="account-feedback is-error">{feedback.error}</div>}{feedback.success && <div className="account-feedback">{feedback.success}</div>}
          {tab === "personal" && <section className="account-panel"><h2>Personal information</h2><p>Identity and contact details are managed on the dedicated profile page.</p><a className="account-secondary-action" href="/account/profile">Manage profile</a></section>}
          {tab === "delivery" && <section className="account-panel account-form"><h2>Delivery preferences</h2><p className="account-muted">These are defaults only. They do not redirect or change an existing shipment.</p><div className="account-form-grid"><label>Preferred address<select value={delivery.addressId || ""} onChange={(event) => setDelivery({ ...delivery, addressId: event.target.value || null })}><option value="">No default address</option>{(user.savedAddresses || []).map((address) => <option key={address._id} value={address._id}>{address.label} · {address.city}</option>)}</select></label><label>Contact before delivery<select value={delivery.contactMethod || "email"} onChange={(event) => setDelivery({ ...delivery, contactMethod: event.target.value })}><option value="email">Email</option><option value="phone">Phone</option><option value="whatsapp">WhatsApp</option></select></label><label className="account-field-full">Delivery instructions<textarea value={delivery.instructions || ""} onChange={(event) => setDelivery({ ...delivery, instructions: event.target.value })} /></label><label>Preferred availability<input value={delivery.availability || ""} onChange={(event) => setDelivery({ ...delivery, availability: event.target.value })} /></label><label>Alternative recipient<input value={delivery.alternativeRecipientName || ""} onChange={(event) => setDelivery({ ...delivery, alternativeRecipientName: event.target.value })} /></label><div className="account-field-full account-phone-field"><PhoneInput label="Alternative recipient phone" value={delivery.alternativeRecipientPhone || ""} onChange={(value) => setDelivery({ ...delivery, alternativeRecipientPhone: value })} /></div></div><button className="account-primary-action" type="button" onClick={savePreferences}>Save delivery preferences</button></section>}
          {tab === "notifications" && <section className="account-panel account-form"><h2>Notification preferences</h2><p className="account-muted">Essential security and service messages remain separate from optional communications. Unconfigured channels are shown as unavailable.</p><h3>Channels</h3><div className="account-checkbox-grid">{[["email", "Email"], ["sms", "SMS"], ["whatsapp", "WhatsApp"]].map(([key, label]) => <label key={key}><input type="checkbox" checked={Boolean(notifications[key] && user.notificationCapabilities?.[key])} disabled={!user.notificationCapabilities?.[key]} onChange={(event) => setNotifications({ ...notifications, [key]: event.target.checked })} /> {label}{!user.notificationCapabilities?.[key] ? " · Not configured" : ""}</label>)}</div><h3>Event categories</h3><div className="account-checkbox-grid">{notificationFields.map(([key, label]) => <label key={key}><input type="checkbox" checked={Boolean(notifications[key])} onChange={(event) => setNotifications({ ...notifications, [key]: event.target.checked })} /> {label}</label>)}</div><button className="account-primary-action" type="button" onClick={savePreferences}>Save notification preferences</button></section>}
          {tab === "security" && <div className="account-security-stack"><SecuritySettings user={user} setUser={setUser} request={request} setFeedback={setFeedback} /><section className="account-panel account-form"><form onSubmit={changePassword}><h3>Change password</h3><label>Current password<input required type="password" value={security.currentPassword} onChange={(event) => setSecurity({ ...security, currentPassword: event.target.value })} /></label><label>New password<input required type="password" minLength={8} maxLength={72} value={security.newPassword} onChange={(event) => setSecurity({ ...security, newPassword: event.target.value })} /></label><button className="account-primary-action" type="submit">Change password</button></form></section></div>}
          {tab === "regional" && <section className="account-panel account-form"><h2>Regional preferences</h2><p className="account-muted">Display preferences never alter an existing quote or RIHLA tariff.</p><div className="account-form-grid"><label>Display currency<select value={regional.currency || "AED"} onChange={(event) => setRegional({ ...regional, currency: event.target.value })}>{["AED", "USD", "EUR", "GBP", "CAD", "AUD", "INR", "SGD"].map((currency) => <option key={currency}>{currency}</option>)}</select></label><label>Language<select value={regional.language || "en"} onChange={(event) => setRegional({ ...regional, language: event.target.value })}><option value="en">English</option></select></label><label>Time zone<input value={regional.timeZone || "Asia/Dubai"} onChange={(event) => setRegional({ ...regional, timeZone: event.target.value })} /></label><label>Date format<select value={regional.dateFormat || "locale"} onChange={(event) => setRegional({ ...regional, dateFormat: event.target.value })}><option value="locale">Browser locale</option><option value="day-first">Day first</option><option value="month-first">Month first</option></select></label><label>Weight units<select value={regional.weightUnit || "kg"} onChange={(event) => setRegional({ ...regional, weightUnit: event.target.value })}><option value="kg">Kilograms</option><option value="lb">Pounds</option></select></label><label>Dimension units<select value={regional.dimensionUnit || "cm"} onChange={(event) => setRegional({ ...regional, dimensionUnit: event.target.value })}><option value="cm">Centimetres</option><option value="in">Inches</option></select></label></div><button className="account-primary-action" type="button" onClick={savePreferences}>Save regional preferences</button></section>}
          {tab === "management" && <section className="account-panel account-form"><h2>Account management</h2><dl className="account-definition-list"><div><dt>Account created</dt><dd>{formatDate(user.createdAt)}</dd></div><div><dt>Account status</dt><dd>{accountStatus}</dd></div></dl><div className="account-policy-links"><a href="/policies/privacy">Privacy policy</a><a href="/policies/terms">Account terms</a></div><form onSubmit={requestClosure}><h3>Request account closure</h3><label>Reason<textarea value={closure.reason} onChange={(event) => setClosure({ ...closure, reason: event.target.value })} /></label><label>Current password<input required type="password" value={closure.currentPassword} onChange={(event) => setClosure({ ...closure, currentPassword: event.target.value })} /></label><p className="account-muted account-closure-note">Shipment, payment and support records retained by RIHLA will not be immediately deleted.</p><button className="account-danger-action" type="submit" disabled={["requested", "reviewing"].includes(user.accountClosure?.status)}>Submit closure request</button></form></section>}
        </div>
      </div>
    </>
  );
}

export default function CustomerAccountPortal({ user, token, setUser, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const path = window.location.pathname;
  let page;
  if (path === "/account/shipments" || path.startsWith("/account/shipments/")) page = <ShipmentsPage token={token} />;
  else if (path.startsWith("/account/pay/")) page = <PaymentPage token={token} />;
  else if (path === "/account/addresses") page = <AddressesPage token={token} user={user} setUser={setUser} />;
  else if (path === "/account/quotes") page = <QuotesPage token={token} />;
  else if (path === "/account/support") page = <SupportPage token={token} />;
  else if (path === "/account/profile") page = <ProfilePage token={token} user={user} setUser={setUser} />;
  else if (path === "/account/settings") page = <SettingsPage token={token} user={user} setUser={setUser} />;
  else page = <OverviewPage token={token} />;
  return <div className="account-shell"><AccountHeader user={user} onLogout={onLogout} menuOpen={menuOpen} setMenuOpen={setMenuOpen} /><AccountNavigation user={user} onLogout={onLogout} open={menuOpen} /><main className="account-content">{page}</main>{menuOpen && <button type="button" className="account-nav-backdrop" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}</div>;
}

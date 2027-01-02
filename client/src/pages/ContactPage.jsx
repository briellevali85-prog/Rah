import { useEffect, useState } from "react";
import { authFetch, getAuthToken } from "../utils/authClient.js";

import { businessContent } from "../content/businessContent.js";
import SiteFooter from "../components/SiteFooter.jsx";
import SiteHeader from "../components/SiteHeader.jsx";
import SupportConversation from "../components/SupportConversation.jsx";
import WhatsAppContact from "../components/WhatsAppContact.jsx";
import "../company-pages.css";

const supportAreas = [
  {
    title: "Receiving a Shipment",
    description: "Help with a delivery that is on its way to you.",
    items: [
      "Track a shipment or understand a recorded update.",
      "Ask about a missed delivery or delivery arrangement.",
      "Report a damaged, missing or delayed shipment.",
    ],
    actions: [
      { label: "Track a Shipment", href: "/track" },
      {
        label: "Receiving Assistance",
        href: "#support-request",
        category: "shipment_tracking_delivery",
      },
    ],
  },
  {
    title: "Sending a Shipment",
    description: "Get ready to send a parcel, document or other accepted goods.",
    items: [
      "Book a shipment and provide the required details.",
      "Explore service options for your route.",
      "Ask about shipment requirements or available services.",
    ],
    actions: [
      { label: "Book a Shipment", href: "/account/book" },
      { label: "Explore Services", href: "/services" },
      {
        label: "Shipping Assistance",
        href: "#support-request",
        category: "booking_quote",
      },
    ],
  },
  {
    title: "Business and Corporate Support",
    description: "Discuss recurring, bulk or organisation-specific logistics needs.",
    items: [
      "Business shipping and recurring deliveries.",
      "Bulk shipment requests and route requirements.",
      "Warehousing and fulfilment enquiries where available.",
    ],
    actions: [
      {
        label: "Business Enquiry",
        href: "#support-request",
        category: "business_bulk",
      },
      { label: "Business Logistics", href: "/services/business-logistics" },
    ],
  },
  {
    title: "Claims, Complaints and Delivery Issues",
    description: "Tell us about a shipment or service concern so it can be reviewed.",
    items: [
      "Lost, missing or damaged shipments.",
      "Delivery concerns or incorrect shipment information.",
      "Service complaints and customer feedback.",
    ],
    actions: [
      {
        label: "Contact the Complaints Team",
        href: "#support-request",
        category: "complaint",
      },
      { label: "Claims Policy", href: "/policies/claims" },
    ],
  },
];

const faqGroups = [
  {
    title: "Shipping and Booking",
    questions: [
      [
        "How do I book a shipment?",
        <>Use the <a href="/account/book">Ship with Rihla booking page</a> and provide accurate sender, recipient and shipment details.</>,
      ],
      [
        "What information should I prepare?",
        "Have the collection and destination details, recipient contact information, a clear description of the contents, and the shipment's quantity, weight and dimensions ready.",
      ],
    ],
  },
  {
    title: "Tracking and Receiving",
    questions: [
      [
        "How can I track my shipment?",
        <>Open <a href="/track">Track a Shipment</a> and enter your RIHLA tracking reference. Tracking displays recorded operational milestones.</>,
      ],
      [
        "What happens after an unsuccessful delivery?",
        <>The ordinary delivery process allows one initial attempt and up to three further attempts. Read the <a href="/policies/delivery">Delivery &amp; Failed Delivery Policy</a> for details.</>,
      ],
    ],
  },
  {
    title: "Business Shipping",
    questions: [
      [
        "Can I discuss recurring or bulk shipments?",
        <>Yes. <a href="/services/bulk-goods">Read about Bulk Goods</a> or submit a <a href="/contact#support-request">business support request</a>. Route, capacity and service terms must be confirmed.</>,
      ],
    ],
  },
  {
    title: "Claims and Complaints",
    questions: [
      [
        "How do I report a shipment problem?",
        <>Submit a <a href="/contact#support-request">support request</a> with your tracking reference and a clear description. For damage, include photographs later if requested by the team; this form does not accept uploads.</>,
      ],
      [
        "What information helps with a claim?",
        <>Include the shipment reference, what happened, when you noticed it and relevant photographs or value documents. See the <a href="/policies/claims">Claims &amp; Compensation Policy</a>.</>,
      ],
    ],
  },
];

export default function ContactPage() {
  const [form, setForm] = useState({
    category: "other",
    contactName: "",
    email: "",
    phone: "",
    subject: "",
    description: "",
    shipmentReference: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [supportMessage, setSupportMessage] = useState("");
  const [createdTicket, setCreatedTicket] = useState(null);
  const [newAttachment, setNewAttachment] = useState(null);
  const [guestAccessToken, setGuestAccessToken] = useState("");
  const [lookupReference, setLookupReference] = useState(
    () => new URLSearchParams(window.location.search).get("ticket") || ""
  );
  const [lookupToken, setLookupToken] = useState("");
  const [lookupTicket, setLookupTicket] = useState(null);
  const [lookupMessage, setLookupMessage] = useState("");
  const [lookingUp, setLookingUp] = useState(
    () => Boolean(new URLSearchParams(window.location.search).get("ticket") && window.location.hash.slice(1))
  );

  useEffect(() => {
    document.title = "Contact Us | RIHLA GLOBAL";
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ticketNumber = params.get("ticket");
    const accessToken = window.location.hash.slice(1);
    if (!ticketNumber || !accessToken) return;

    authFetch("/api/support/tickets/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketNumber, accessToken }),
    })
      .then(async (response) => {
        const data = await response.json();
        window.history.replaceState(null, "", "/contact#ticket-status");
        if (!response.ok) throw new Error(data.message || "Unable to verify the ticket link.");
        setLookupTicket(data.ticket);
        setGuestAccessToken(accessToken);
      })
      .catch((error) => setLookupMessage(error.message || "Unable to verify the ticket link."))
      .finally(() => setLookingUp(false));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("support") === "true") {
      const el = document.getElementById("support-request");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        const firstInput = el.querySelector("input, select, textarea");
        if (firstInput) firstInput.focus();
      }
    }
  }, []);

  const telephoneHref = `tel:${businessContent.phone.replace(/[^\d+]/g, "")}`;
  const handleSupportSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setSupportMessage("");
    setCreatedTicket(null);
    try {
      const token = getAuthToken("customer");
      const body = new FormData();
      Object.entries(form).forEach(([key, value]) => body.set(key, value));
      if (newAttachment) body.set("attachment", newAttachment);
      const response = await authFetch("/api/support/tickets", {
        method: "POST",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to save your support request.");
      setCreatedTicket(data.ticket);
      setSupportMessage(data.message);
      setForm((previous) => ({
        ...previous,
        subject: "",
        description: "",
        shipmentReference: "",
      }));
    } catch (error) {
      setSupportMessage(error.message || "Unable to save your support request.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTicketLookup = async (event) => {
    event.preventDefault();
    setLookingUp(true);
    setLookupMessage("");
    setLookupTicket(null);
    try {
      const response = await authFetch("/api/support/tickets/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketNumber: lookupReference, accessToken: lookupToken }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Ticket reference or verification link is invalid or expired.");
      setLookupTicket(data.ticket);
      setGuestAccessToken(lookupToken);
      setLookupToken("");
    } catch (error) {
      setLookupMessage(error.message || "Ticket reference or verification link is invalid or expired.");
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <div className="site service-site company-page contact-page">
      <SiteHeader />
      <main>
        <section className="company-hero contact-hero">
          <div className="company-hero-inner">
            <div className="company-hero-copy">
              <div className="eyebrow light"><span /> CONTACT RIHLA GLOBAL</div>
              <h1>
                We&apos;re here to help.
                <br />
                <em>Every step of the way.</em>
              </h1>
              <p>
                Find shipment help, explore self-service options or reach our
                team about a delivery, business enquiry or customer concern.
              </p>
              <div className="company-hero-actions">
                <a className="button gold-button" href="/track">
                  Track a Shipment <span>→</span>
                </a>
                <a className="button outline-button" href="#support-request">
                  Contact Support
                </a>
              </div>
            </div>
            <div className="contact-hero-visual" aria-hidden="true">
              <div className="contact-visual-orbit" />
              <div className="contact-visual-card">
                <span>RIHLA CUSTOMER SUPPORT</span>
                <strong>Here for<br />your next step.</strong>
                <i>SHIP · TRACK · CONNECT</i>
              </div>
            </div>
          </div>
        </section>

        <section className="company-section company-section--soft">
          <div className="company-container">
            <div className="company-section-heading company-section-heading--wide">
              <div className="eyebrow"><span /> CUSTOMER SUPPORT</div>
              <h2>How can we <em>help you today?</em></h2>
              <p>
                Choose the support area that best matches what you need. For
                shipment enquiries, include your tracking or booking reference.
              </p>
            </div>
            <div className="contact-support-grid">
              {supportAreas.map((area) => (
                <article className="contact-support-card" key={area.title}>
                  <span className="contact-support-kicker">RIHLA SUPPORT</span>
                  <h3>{area.title}</h3>
                  <p>{area.description}</p>
                  <ul>
                    {area.items.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                  <div className="contact-card-actions">
                    {area.actions.map((action) => (
                      <a
                        href={action.href}
                        key={action.label}
                        onClick={() => action.category && setForm((previous) => ({ ...previous, category: action.category }))}
                      >
                        {action.label} <span aria-hidden="true">→</span>
                      </a>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="company-section">
          <div className="company-container">
            <div className="company-section-heading">
              <div className="eyebrow"><span /> GET IN TOUCH</div>
              <h2>Contact the right <em>RIHLA team.</em></h2>
              <p>
                Our published channels can help with general questions,
                shipment support, complaints and business enquiries.
              </p>
            </div>
            <div className="contact-method-grid">
              <article>
                <h3>General and Customer Support</h3>
                <p>For service information and help with a shipment.</p>
                <a className="contact-email-address" href={`mailto:${businessContent.email}`}>{businessContent.email}</a>
                <a href="#support-request">Submit an on-site request</a>
              </article>
              <article>
                <h3>Complaints and Feedback</h3>
                <p>For formal complaints, service concerns or feedback.</p>
                <a className="contact-email-address" href={`mailto:${businessContent.complaintsEmail}`}>{businessContent.complaintsEmail}</a>
                <a href="#support-request">Submit a complaint</a>
              </article>
              <article>
                <h3>Telephone</h3>
                <p>Call RIHLA for general assistance.</p>
                <a href={telephoneHref}>{businessContent.phone}</a>
                <WhatsAppContact className="contact-whatsapp-link" message="Hello RIHLA Global, I need assistance." />
              </article>
              <article>
                <h3>Office</h3>
                <address>
                  RIHLA Global<br />
                  {businessContent.address}
                </address>
              </article>
            </div>
            <p className="contact-follow-up">
              Already contacted us? Include your support or shipment reference
              when following up. New support requests receive a reference for
              account tracking or an email verification link when delivery is configured.
            </p>
          </div>
        </section>

        <section className="company-section company-section--soft">
          <div className="company-container">
            <div className="company-section-heading company-section-heading--wide">
              <div className="eyebrow"><span /> FREQUENTLY ASKED QUESTIONS</div>
              <h2>Answers to common <em>shipping questions.</em></h2>
            </div>
            <div className="contact-faq-grid">
              {faqGroups.map((group) => (
                <section className="contact-faq-group" key={group.title}>
                  <h3>{group.title}</h3>
                  {group.questions.map(([question, answer]) => (
                    <details key={question}>
                      <summary>{question}<span aria-hidden="true">+</span></summary>
                      <p>{answer}</p>
                    </details>
                  ))}
                </section>
              ))}
            </div>
          </div>
        </section>

        <section className="company-closing">
          <div className="company-container">
            <div className="eyebrow light"><span /> STILL NEED ASSISTANCE?</div>
            <h2>We&apos;re ready to <em>help you move forward.</em></h2>
            <p>
              Contact our support team or start a shipment when you are ready.
            </p>
            <div className="company-hero-actions">
              <a className="button gold-button" href="#support-request">
                Contact Customer Support <span>→</span>
              </a>
              <a className="button outline-button" href="/account/book">
                Book a Shipment
              </a>
            </div>
          </div>
        </section>

        <section id="support-request" className="company-section company-section--soft">
          <div className="company-container contact-workflow-grid">
            <section className="contact-form-panel">
              <div className="company-section-heading">
                <div className="eyebrow"><span /> SUPPORT REQUEST</div>
                <h2 id="support-request-heading">Tell us what <em>you need.</em></h2>
                <p>Submit a support request and keep its reference. Include a shipment or booking number when relevant.</p>
              </div>
              <form className="contact-request-form" aria-labelledby="support-request-heading" onSubmit={handleSupportSubmit}>
                <p className="contact-form-required-note">Fields marked optional can be left blank; all other fields are required.</p>
                <label>
                  Support category
                  <select name="category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} required>
                    <option value="shipment_tracking_delivery">Shipment tracking or delivery</option>
                    <option value="damage_loss_claim">Damage, loss or claim</option>
                    <option value="booking_quote">Booking or quote</option>
                    <option value="collection">Collection</option>
                    <option value="billing_refund">Billing or refund</option>
                    <option value="complaint">Complaint</option>
                    <option value="business_bulk">Business or bulk goods</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <div className="contact-form-row">
                  <label>Your name
                    <input name="contactName" autoComplete="name" value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} required minLength={2} maxLength={100} />
                  </label>
                  <label>Email address
                    <input name="email" type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required maxLength={254} />
                  </label>
                </div>
                <div className="contact-form-row">
                  <label>Phone number <span className="optional-label">OPTIONAL · INCLUDE COUNTRY CODE</span>
                    <input name="phone" type="tel" autoComplete="tel" placeholder="+97158435559" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
                  </label>
                  <label>Shipment or booking reference <span className="optional-label">IF RELEVANT</span>
                    <input name="shipmentReference" value={form.shipmentReference} onChange={(event) => setForm({ ...form, shipmentReference: event.target.value })} maxLength={100} />
                  </label>
                </div>
                <label>Subject
                  <input name="subject" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} required minLength={3} maxLength={150} />
                </label>
                <label>How can we help?
                  <textarea name="description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} required minLength={10} maxLength={5000} rows={6} />
                </label>
                <label>Attachment <span className="optional-label">OPTIONAL · MAX 8 MB</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.docx,.xlsx"
                    onChange={(event) => setNewAttachment(event.target.files?.[0] || null)}
                  />
                </label>
                {supportMessage && (
                  <div className={createdTicket ? "contact-feedback success" : "contact-feedback error"} role={createdTicket ? "status" : "alert"}>
                    <p>{supportMessage}</p>
                    {createdTicket && <strong>Support reference: {createdTicket.ticketNumber}</strong>}
                  </div>
                )}
                <button className="button dark-button" type="submit" disabled={submitting}>
                  {submitting ? "Saving request…" : "Submit support request"} <span aria-hidden="true">→</span>
                </button>
              </form>
            </section>

            <section id="ticket-status" className="ticket-lookup-panel">
              <div className="company-section-heading">
                <div className="eyebrow"><span /> TICKET STATUS</div>
                <h2 id="ticket-lookup-heading">Track a support <em>request.</em></h2>
                <p>Use the private verification link sent to your email. The link proves access to the email address on the request.</p>
              </div>
              <form className="contact-request-form" aria-labelledby="ticket-lookup-heading" onSubmit={handleTicketLookup}>
                <label>Ticket reference
                  <input name="ticketNumber" autoCapitalize="characters" value={lookupReference} onChange={(event) => setLookupReference(event.target.value)} required placeholder="SUP-20261204-XXXXXXXX" />
                </label>
                <label>Verification token <span className="optional-label">FROM YOUR SECURE EMAIL LINK</span>
                  <input name="accessToken" value={lookupToken} onChange={(event) => setLookupToken(event.target.value)} required minLength={64} maxLength={64} autoComplete="off" autoCapitalize="none" spellCheck="false" />
                </label>
                <button className="button dark-button" type="submit" disabled={lookingUp}>
                  {lookingUp ? "Checking…" : "Check ticket status"}
                </button>
              </form>
              {lookupMessage && <p className="contact-feedback error" role="alert">{lookupMessage}</p>}
              {lookupTicket && <TicketSummary ticket={lookupTicket} />}
              {createdTicket && Boolean(getAuthToken("customer")) && (
                <SupportConversation
                  ticketNumber={createdTicket.ticketNumber}
                  accessToken={guestAccessToken}
                />
              )}
              {lookupTicket && !createdTicket && (
                <SupportConversation
                  ticketNumber={lookupTicket.ticketNumber}
                  accessToken={guestAccessToken}
                />
              )}
              {createdTicket && <p className="contact-follow-up">If you are signed in, you can also find this ticket in your <a href="/account">customer account</a>.</p>}
              <p className="contact-follow-up">Signed-in customers can review their own requests in the <a href="/account">customer account</a>. Guest verification links expire after 30 days. To check manually, use the reference and the token after the <code>#</code> in your secure email link.</p>
            </section>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function TicketSummary({ ticket }) {
  const displayStatus = (value) => String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  return (
    <article className="ticket-result" aria-live="polite">
      <h3>{ticket.ticketNumber}</h3>
      <p><strong>Status:</strong> {displayStatus(ticket.status)}</p>
      <p><strong>Subject:</strong> {ticket.subject}</p>
      <p>{ticket.description}</p>
      {ticket.relatedBulkRequest && (
        <>
          <p><strong>Bulk request:</strong> {ticket.relatedBulkRequest.requestNumber} · {displayStatus(ticket.relatedBulkRequest.status)}</p>
          {ticket.relatedBulkRequest.quoteDetails && (
            <section className="ticket-quote-details" aria-label="Bulk Goods quotation">
              <h4>Bulk Goods quotation</h4>
              <p><strong>Service:</strong> {ticket.relatedBulkRequest.quoteDetails.serviceOption}</p>
              <p><strong>Transport:</strong> {ticket.relatedBulkRequest.quoteDetails.currency} {ticket.relatedBulkRequest.quoteDetails.transportCharge}</p>
              <p><strong>Collection:</strong> {ticket.relatedBulkRequest.quoteDetails.currency} {ticket.relatedBulkRequest.quoteDetails.collectionCharge}</p>
              <p><strong>Handling:</strong> {ticket.relatedBulkRequest.quoteDetails.currency} {ticket.relatedBulkRequest.quoteDetails.handlingCharge}</p>
              <p><strong>Assessable duties/taxes estimate:</strong> {ticket.relatedBulkRequest.quoteDetails.currency} {ticket.relatedBulkRequest.quoteDetails.dutiesTaxesEstimate}</p>
              <p><strong>Estimated timeframe:</strong> {ticket.relatedBulkRequest.quoteDetails.estimatedTimeframe}</p>
              <p><strong>Special conditions:</strong> {ticket.relatedBulkRequest.quoteDetails.specialConditions}</p>
              <p><strong>Valid until:</strong> {new Date(ticket.relatedBulkRequest.quoteDetails.validUntil).toLocaleDateString()}</p>
            </section>
          )}
        </>
      )}
      <small>Last updated {new Date(ticket.updatedAt).toLocaleString()}</small>
    </article>
  );
}

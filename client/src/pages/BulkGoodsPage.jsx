import { useEffect, useMemo, useState } from "react";
import { authFetch, getAuthToken } from "../utils/authClient.js";

import SiteFooter from "../components/SiteFooter.jsx";
import SiteHeader from "../components/SiteHeader.jsx";
import "../company-pages.css";
import "./bulk-goods.css";

const categoryOptions = [
  ["cartons_boxes", "Cartons and boxes"],
  ["pallets", "Pallets"],
  ["crates", "Crates"],
  ["commercial_inventory", "Commercial inventory"],
  ["equipment_machinery", "Equipment or machinery"],
  ["heavy_large", "Heavy or large cargo"],
  ["multi_package", "Multi-package consignments"],
];

const newPackage = () => ({
  packageType: "",
  quantity: "1",
  weightKg: "",
  lengthCm: "",
  widthCm: "",
  heightCm: "",
  stackable: "",
});

const initialForm = {
  requestType: "quote",
  contactName: "",
  email: "",
  phone: "",
  organization: "",
  sender: { contactName: "", phone: "", city: "", country: "", collectionAddress: "" },
  recipient: { contactName: "", phone: "", city: "", country: "" },
  cargoCategories: [],
  cargoDescription: "",
  packages: [newPackage()],
  preferredService: "no_preference",
  preferredTiming: "",
  specialHandling: "",
};

const formatNumber = (value) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 3 });
const initialBookingIntent = new URLSearchParams(window.location.search).get("intent") === "booking";

export default function BulkGoodsPage() {
  const [form, setForm] = useState(() => ({
    ...initialForm,
    requestType: initialBookingIntent ? "booking_assessment" : "quote",
  }));
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [createdRequest, setCreatedRequest] = useState(null);
  const totalWeight = useMemo(() => form.packages.reduce((total, item) => {
    const quantity = Number(item.quantity);
    const weight = Number(item.weightKg);
    return total + (Number.isFinite(quantity) && Number.isFinite(weight) ? quantity * weight : 0);
  }, 0), [form.packages]);

  useEffect(() => {
    document.title = "Bulk Goods Logistics | RIHLA GLOBAL";
    if (initialBookingIntent) {
      requestAnimationFrame(() => document.getElementById("bulk-request")?.scrollIntoView());
    }
  }, []);

  const goToRequest = (requestType) => {
    setForm((previous) => ({ ...previous, requestType }));
    setMessage("");
    setCreatedRequest(null);
  };

  const setField = (field, value) => setForm((previous) => ({ ...previous, [field]: value }));
  const setParty = (party, field, value) => setForm((previous) => ({
    ...previous,
    [party]: { ...previous[party], [field]: value },
  }));
  const setPackage = (index, field, value) => setForm((previous) => ({
    ...previous,
    packages: previous.packages.map((item, itemIndex) => itemIndex === index
      ? { ...item, [field]: value }
      : item),
  }));
  const toggleCategory = (category) => setForm((previous) => ({
    ...previous,
    cargoCategories: previous.cargoCategories.includes(category)
      ? previous.cargoCategories.filter((item) => item !== category)
      : [...previous.cargoCategories, category],
  }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    setCreatedRequest(null);
    const payload = {
      ...form,
      packages: form.packages.map((item) => ({
        ...item,
        quantity: Number(item.quantity),
        weightKg: Number(item.weightKg),
        lengthCm: Number(item.lengthCm),
        widthCm: Number(item.widthCm),
        heightCm: Number(item.heightCm),
        stackable: item.stackable === "yes",
      })),
    };
    try {
      const token = getAuthToken("customer");
      const response = await authFetch("/api/support/bulk-quote-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to save the Bulk Goods request.");
      setCreatedRequest(data.request);
      setMessage(data.message);
    } catch (error) {
      setMessage(error.message || "Unable to save the Bulk Goods request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="site service-site company-page bulk-goods-page">
      <SiteHeader />
      <main>
        <nav className="service-breadcrumb" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <a href="/services">Our Services</a><span aria-hidden="true">/</span>
          <span aria-current="page">Bulk Goods</span>
        </nav>
        <section className="bulk-hero">
          <div className="bulk-hero-copy">
            <div className="eyebrow light"><span /> BUSINESS CONSIGNMENTS</div>
            <h1>Move more with <em>Bulk Goods.</em></h1>
            <p>
              RIHLA Global brings 18 years of shipping and logistics experience
              to the assessment of larger and multi-package consignments.
              Share your cargo and route details so the team can review what
              may be arranged.
            </p>
            <div className="bulk-hero-actions">
              <a className="button gold-button" href="#bulk-request" onClick={() => goToRequest("quote")}>Request a quote <span>→</span></a>
              <a className="button outline-button" href="#bulk-request" onClick={() => goToRequest("booking_assessment")}>Book now <span>→</span></a>
            </div>
            <p className="bulk-hero-caveat">
              “Book now” starts a shipment assessment—not a confirmed booking,
              capacity reservation or collection.
            </p>
          </div>
          <img
            src="/images/services/bulk-goods.png"
            alt="RIHLA warehouse staff checking and handling palletised goods"
            width="1364"
            height="768"
            fetchPriority="high"
          />
        </section>

        <section className="company-section">
          <div className="company-container bulk-intro-grid">
            <div className="company-section-heading">
              <div className="eyebrow"><span /> A TAILORED ASSESSMENT</div>
              <h2>For business cargo that needs <em>a closer look.</em></h2>
            </div>
            <div className="bulk-prose">
              <p>
                Bulk Goods is a logistics service enquiry for business
                consignments, multiple packages, palletised goods and larger
                cargo. Domestic and international requests can be considered
                subject to the route, cargo, capacity and operational
                requirements.
              </p>
              <p>
                Shipment categories for assessment include cartons and boxes,
                pallets, crates, commercial inventory, equipment and machinery,
                heavy or large goods, and consignments made up of multiple
                packages. These categories describe what can be discussed;
                they are not confirmation that a particular good or route is
                accepted.
              </p>
              <p>
                Each shipment is assessed individually. Applicable route
                restrictions, cargo eligibility, required declarations and
                supporting documents must be reviewed before RIHLA can confirm
                service options.
              </p>
            </div>
          </div>
        </section>

        <section className="company-section company-section--soft">
          <div className="company-container">
            <div className="company-section-heading company-section-heading--wide">
              <div className="eyebrow"><span /> WHAT TO PREPARE</div>
              <h2>Help us understand <em>the full shipment.</em></h2>
              <p>Provide the information available at enquiry stage. Accurate details help the team assess route, handling and documentation needs.</p>
            </div>
            <div className="bulk-preparation-grid">
              {[
                ["Route and contacts", "Sender and recipient contact details, origin and destination, and collection information."],
                ["Cargo and piece details", "A clear goods description and category, package count, weight per piece and total weight, and each package’s dimensions."],
                ["Handling and timing", "Whether pieces can be stacked, preferred service and date or timing, plus any access, equipment or special-handling needs."],
                ["Optional photos", "Photos may help explain cargo, but this form has no upload facility. Share images only through a follow-up method provided by RIHLA."],
              ].map(([title, description]) => (
                <article key={title}>
                  <span aria-hidden="true">✦</span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </article>
              ))}
            </div>
            <p className="bulk-accuracy-note">
              No minimum or maximum weight or dimension limits are published
              here. Enter measured shipment details; RIHLA will review them
              alongside applicable route and handling requirements.
            </p>
          </div>
        </section>

        <section className="company-section">
          <div className="company-container bulk-process-layout">
            <div className="company-section-heading">
              <div className="eyebrow"><span /> FROM ENQUIRY TO DELIVERY</div>
              <h2>A considered process, <em>step by step.</em></h2>
            </div>
            <ol className="bulk-process-list">
              <li><h3>Enquiry</h3><p>Share contacts, route, cargo, package measurements and preferences.</p></li>
              <li><h3>Assessment</h3><p>RIHLA reviews route, cargo suitability, capacity, documents and operational needs.</p></li>
              <li><h3>Quotation</h3><p>Where supportable, receive written service and charge details, estimated timeframe, conditions and quote validity.</p></li>
              <li><h3>Acceptance and preparation</h3><p>Review and accept the written arrangement, then prepare the goods and required declarations or documents.</p></li>
              <li><h3>Collection and processing</h3><p>Collection and handling are arranged only after the details and operating plan are confirmed.</p></li>
              <li><h3>Tracking and delivery</h3><p>Follow available shipment milestones through processing and delivery.</p></li>
            </ol>
          </div>
        </section>

        <section className="company-section company-section--soft">
          <div className="company-container bulk-expectations-grid">
            <article>
              <div className="eyebrow"><span /> QUOTE DETAILS</div>
              <h2>Know what the quotation <em>will set out.</em></h2>
              <p>Any quotation provided will identify the service option, transport charge, collection or handling charges where applicable, assessable duties or taxes where available, estimated timeframe, special conditions and the quote’s stated validity.</p>
              <p>Charges, duties, taxes, estimates and validity are shipment-specific and are not confirmed until stated in a written quotation.</p>
            </article>
            <article>
              <div className="eyebrow"><span /> PACKAGING &amp; DECLARATIONS</div>
              <h2>Prepare goods for <em>safe assessment.</em></h2>
              <p>Use suitable packaging for the contents, weight and handling expected. Provide accurate descriptions and any declarations or documents required for the selected route.</p>
              <p>Restricted goods, packaging standards and documentation requirements vary by cargo and destination. Check the <a href="/policies/prohibited-goods">Prohibited &amp; Restricted Items Policy</a> and wait for confirmation before tendering goods.</p>
            </article>
          </div>
          <div className="company-container">
            <aside className="service-detail-note bulk-change-note">
              <strong>Changes can require a new assessment</strong>
              <p>A quote enquiry is not a confirmed booking, capacity reservation or collection. RIHLA may need to reassess material changes to cargo description, package count, weight, dimensions, route, timing or handling after quotation acceptance.</p>
            </aside>
          </div>
        </section>

        <section className="company-closing">
          <div className="company-container">
            <div className="eyebrow light"><span /> READY TO DISCUSS YOUR CARGO?</div>
            <h2>Start with the details.<br /><em>We’ll assess what’s possible.</em></h2>
            <p>Request a quote for a consignment you are planning, or use the booking assessment option if you are ready to move ahead. Neither option confirms a shipment.</p>
            <div className="bulk-hero-actions">
              <a className="button gold-button" href="#bulk-request" onClick={() => goToRequest("quote")}>Request a quote <span>→</span></a>
              <a className="button outline-button" href="#bulk-request" onClick={() => goToRequest("booking_assessment")}>Book now <span>→</span></a>
            </div>
          </div>
        </section>

        <section id="bulk-request" className="company-section bulk-request-section">
          <div className="company-container bulk-request-layout">
            <div className="company-section-heading">
              <div className="eyebrow"><span /> BULK GOODS REQUEST</div>
              <h2 id="bulk-request-heading">{form.requestType === "quote" ? <>Request a <em>shipment quote.</em></> : <>Start a booking <em>assessment.</em></>}</h2>
              <p>
                {form.requestType === "quote"
                  ? "Tell us about the consignment. This request is saved for review; it is not a tariff or confirmed shipment."
                  : "This assessment is the first step before a bulk booking. It does not reserve capacity, arrange collection or confirm a booking."}
              </p>
            </div>
            <form className="bulk-request-form" aria-labelledby="bulk-request-heading" onSubmit={handleSubmit}>
              <p className="contact-form-required-note">Fields marked optional can be left blank; all other fields are required.</p>
              <fieldset>
                <legend>Request type</legend>
                <div className="bulk-intent-options">
                  <label><input type="radio" name="requestType" checked={form.requestType === "quote"} onChange={() => setField("requestType", "quote")} /> Request a quote</label>
                  <label><input type="radio" name="requestType" checked={form.requestType === "booking_assessment"} onChange={() => setField("requestType", "booking_assessment")} /> Booking assessment</label>
                </div>
              </fieldset>
              <fieldset>
                <legend>Your contact</legend>
                <div className="bulk-form-grid">
                  <label>Contact name<input autoComplete="name" value={form.contactName} onChange={(event) => setField("contactName", event.target.value)} required minLength={2} maxLength={100} /></label>
                  <label>Work or contact email<input type="email" autoComplete="email" value={form.email} onChange={(event) => setField("email", event.target.value)} required maxLength={254} /></label>
                  <label>Phone with country calling code <span>OPTIONAL</span><input type="tel" autoComplete="tel" placeholder="+97158435559" value={form.phone} onChange={(event) => setField("phone", event.target.value)} /></label>
                  <label>Business or organisation <span>OPTIONAL</span><input autoComplete="organization" value={form.organization} onChange={(event) => setField("organization", event.target.value)} maxLength={150} /></label>
                </div>
              </fieldset>
              <fieldset>
                <legend>Sender, recipient and route</legend>
                <div className="bulk-parties-grid">
                  <div>
                    <h3>Sender / collection</h3>
                    <label>Contact name<input value={form.sender.contactName} onChange={(event) => setParty("sender", "contactName", event.target.value)} required maxLength={100} /></label>
                    <label>Phone with country code <span>OPTIONAL</span><input type="tel" placeholder="+97158435559" value={form.sender.phone} onChange={(event) => setParty("sender", "phone", event.target.value)} /></label>
                    <label>Origin city<input autoComplete="address-level2" value={form.sender.city} onChange={(event) => setParty("sender", "city", event.target.value)} required maxLength={100} /></label>
                    <label>Origin country<input autoComplete="country-name" value={form.sender.country} onChange={(event) => setParty("sender", "country", event.target.value)} required maxLength={100} /></label>
                    <label>Collection address or access details <span>OPTIONAL</span><textarea value={form.sender.collectionAddress} onChange={(event) => setParty("sender", "collectionAddress", event.target.value)} rows={3} maxLength={500} /></label>
                  </div>
                  <div>
                    <h3>Recipient / destination</h3>
                    <label>Contact name<input value={form.recipient.contactName} onChange={(event) => setParty("recipient", "contactName", event.target.value)} required maxLength={100} /></label>
                    <label>Phone with country code <span>OPTIONAL</span><input type="tel" placeholder="+97158435559" value={form.recipient.phone} onChange={(event) => setParty("recipient", "phone", event.target.value)} /></label>
                    <label>Destination city<input autoComplete="address-level2" value={form.recipient.city} onChange={(event) => setParty("recipient", "city", event.target.value)} required maxLength={100} /></label>
                    <label>Destination country<input autoComplete="country-name" value={form.recipient.country} onChange={(event) => setParty("recipient", "country", event.target.value)} required maxLength={100} /></label>
                  </div>
                </div>
              </fieldset>
              <fieldset>
                <legend>Cargo and package information</legend>
                <p className="bulk-measurement-note">Select at least one cargo category and add measured details for each cargo line.</p>
                <div className="bulk-category-options">
                  {categoryOptions.map(([value, label]) => (
                    <label key={value}><input type="checkbox" checked={form.cargoCategories.includes(value)} onChange={() => toggleCategory(value)} /> {label}</label>
                  ))}
                </div>
                <label>What are the goods? Include material, use and any relevant contents description.
                  <textarea value={form.cargoDescription} onChange={(event) => setField("cargoDescription", event.target.value)} required minLength={10} maxLength={3000} rows={4} />
                </label>
                <div className="bulk-package-rows">
                  {form.packages.map((item, index) => (
                    <fieldset className="bulk-package-row" key={index}>
                      <legend>Cargo line {index + 1}</legend>
                      <div className="bulk-form-grid bulk-package-grid">
                        <label>Package type<input placeholder="Carton, pallet, crate…" value={item.packageType} onChange={(event) => setPackage(index, "packageType", event.target.value)} required maxLength={80} /></label>
                        <label>Number of pieces<input type="number" min="1" step="1" value={item.quantity} onChange={(event) => setPackage(index, "quantity", event.target.value)} required /></label>
                        <label>Weight per piece (kg)<input type="number" min="0" step="any" value={item.weightKg} onChange={(event) => setPackage(index, "weightKg", event.target.value)} required /></label>
                        <label>Length (cm)<input type="number" min="0" step="any" value={item.lengthCm} onChange={(event) => setPackage(index, "lengthCm", event.target.value)} required /></label>
                        <label>Width (cm)<input type="number" min="0" step="any" value={item.widthCm} onChange={(event) => setPackage(index, "widthCm", event.target.value)} required /></label>
                        <label>Height (cm)<input type="number" min="0" step="any" value={item.heightCm} onChange={(event) => setPackage(index, "heightCm", event.target.value)} required /></label>
                        <label>Can these pieces be stacked?
                          <select value={item.stackable} onChange={(event) => setPackage(index, "stackable", event.target.value)} required>
                            <option value="">Choose one</option><option value="yes">Yes</option><option value="no">No</option>
                          </select>
                        </label>
                      </div>
                      {form.packages.length > 1 && <button className="bulk-remove-row" type="button" onClick={() => setForm((previous) => ({ ...previous, packages: previous.packages.filter((_, itemIndex) => itemIndex !== index) }))}>Remove this line</button>}
                    </fieldset>
                  ))}
                </div>
                <button className="bulk-add-row" type="button" onClick={() => setForm((previous) => ({ ...previous, packages: [...previous.packages, newPackage()] }))}>+ Add another cargo line</button>
                <p className="bulk-total-weight" aria-live="polite">Calculated total weight: <strong>{formatNumber(totalWeight)} kg</strong> (sum of piece count × weight per piece).</p>
                <p className="bulk-measurement-note">Enter customer-measured weights and dimensions. No shipment weight or size limits are stated here; eligibility is reviewed for each enquiry.</p>
              </fieldset>
              <fieldset>
                <legend>Service, timing and handling</legend>
                <div className="bulk-form-grid">
                  <label>Preferred service
                    <select value={form.preferredService} onChange={(event) => setField("preferredService", event.target.value)}>
                      <option value="no_preference">No preference</option><option value="domestic">Domestic</option><option value="international">International</option><option value="express">Express, if available</option>
                    </select>
                  </label>
                  <label>Preferred date or timing <span>OPTIONAL</span><input placeholder="Your preferred date or timing" value={form.preferredTiming} onChange={(event) => setField("preferredTiming", event.target.value)} maxLength={200} /></label>
                </div>
                <label>Special handling, access, equipment or collection requirements <span>OPTIONAL</span>
                  <textarea value={form.specialHandling} onChange={(event) => setField("specialHandling", event.target.value)} rows={4} maxLength={2000} />
                </label>
              </fieldset>
              <p className="bulk-form-disclaimer">Submitting sends an enquiry only. It does not confirm cargo acceptance, route availability, price, capacity, collection or booking. Material changes to shipment details may require a new assessment.</p>
              {message && (
                <div className={createdRequest ? "contact-feedback success" : "contact-feedback error"} role={createdRequest ? "status" : "alert"}>
                  <p>{message}</p>
                  {createdRequest && (
                    <>
                      <strong>Bulk request reference: {createdRequest.requestNumber}</strong>
                      <strong>Support ticket: {createdRequest.supportTicketNumber}</strong>
                      <p>Assessment status: {createdRequest.status.replaceAll("_", " ")}. Keep both references for follow-up.</p>
                    </>
                  )}
                </div>
              )}
              <button className="button dark-button" type="submit" disabled={submitting}>
                {submitting ? "Saving request…" : form.requestType === "quote" ? "Submit quote request" : "Submit booking assessment"} <span aria-hidden="true">→</span>
              </button>
            </form>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

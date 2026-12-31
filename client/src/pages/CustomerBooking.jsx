import { authFetch, getAuthToken } from "../utils/authClient.js";

import { useEffect, useRef, useState } from "react";
import PhoneInput from "../components/PhoneInput.jsx";
import CountrySelect from "../components/CountrySelect.jsx";
import "../customer-portal.css";

const currencyByCountry = {
  "united arab emirates": "AED",
  uae: "AED",
  "united states": "USD",
  "usa": "USD",
  us: "USD",
  "united kingdom": "GBP",
  uk: "GBP",
  canada: "CAD",
  australia: "AUD",
  india: "INR",
  singapore: "SGD",
  france: "EUR",
  germany: "EUR",
  italy: "EUR",
  spain: "EUR",
  netherlands: "EUR",
  ireland: "EUR",
  portugal: "EUR",
  belgium: "EUR",
  austria: "EUR",
  greece: "EUR",
};

const imperialCountries = new Set(["united states", "usa", "us", "liberia", "myanmar"]);

const packageSizes = {
  small: { label: "Small", dimensions: [30, 20, 10] },
  medium: { label: "Medium", dimensions: [40, 30, 20] },
  large: { label: "Large", dimensions: [60, 40, 40] },
};

const initialForm = {
  service: "domestic",
  sender: {
    contactName: "",
    phone: "",
    email: "",
    street: "",
    district: "",
    city: "",
    state: "",
    postalCode: "",
    country: "United Arab Emirates",
  },
  recipient: {
    contactName: "",
    phone: "",
    email: "",
    street: "",
    district: "",
    city: "",
    state: "",
    postalCode: "",
    country: "United Arab Emirates",
  },
};

const createInitialPackage = () => ({
  description: "",
  category: "general",
  quantity: 1,
  weightKg: "",
  lengthCm: "",
  widthCm: "",
  heightCm: "",
  sizePreset: "custom",
});

const serializePackage = (item) => ({
  description: item.description,
  category: item.category,
  quantity: Number(item.quantity),
  weightKg: Number(item.weightKg),
  lengthCm: Number(item.lengthCm) || 0,
  widthCm: Number(item.widthCm) || 0,
  heightCm: Number(item.heightCm) || 0,
});

const convertToMetric = (value, measurement, unitSystem) => {
  if (value === "") return "";
  const number = Number(value);
  if (!Number.isFinite(number) || unitSystem === "metric") return value;
  const converted = measurement === "weight"
    ? number / 2.2046226218
    : number * 2.54;
  return String(Math.round(converted * 10000) / 10000);
};

const convertFromMetric = (value, measurement, unitSystem) => {
  if (value === "") return "";
  const number = Number(value);
  if (!Number.isFinite(number)) return value;
  if (unitSystem === "metric") return value;
  const converted = measurement === "weight"
    ? number * 2.2046226218
    : number / 2.54;
  return String(Math.round(converted * 100) / 100);
};

const bookingServices = new Set([
  "domestic",
  "international",
  "express",
  "same_day",
  "business",
]);

function getInitialForm() {
  const requestedService = new URLSearchParams(window.location.search).get("service");
  return bookingServices.has(requestedService)
    ? { ...initialForm, service: requestedService }
    : initialForm;
}

export default function CustomerBooking() {
  const [form, setForm] = useState(getInitialForm);
  const [senderType, setSenderType] = useState("");
  const [shipmentType, setShipmentType] = useState("");
  const [businessTaxId, setBusinessTaxId] = useState("");
  const [packages, setPackages] = useState([createInitialPackage()]);
  const [preferredCurrency, setPreferredCurrency] = useState("AED");
  const [unitSystem, setUnitSystem] = useState("metric");
  const [step, setStep] = useState(0);
  const nextPackageId = useRef(2);
  const formRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [booking, setBooking] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [locationResults, setLocationResults] = useState({});
  const [confirmedLocations, setConfirmedLocations] = useState({});
  const [geocoding, setGeocoding] = useState("");
  const [geocodeErrors, setGeocodeErrors] = useState({});
  const [sessionStatus, setSessionStatus] = useState("checking");
  const [availableCurrencies, setAvailableCurrencies] = useState(["AED"]);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedSavedAddress, setSelectedSavedAddress] = useState({ sender: "", recipient: "" });
  const [businessProfile, setBusinessProfile] = useState(null);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        const response = await authFetch("/api/auth/me");
        const account = await response.json();
        if (!response.ok) {
          if (active) setSessionStatus("guest");
          return;
        }
        if (active) {
          setSessionStatus("valid");
          setSavedAddresses(account.user?.savedAddresses || []);
          setBusinessProfile(account.user?.businessProfile?.enabled ? account.user.businessProfile : null);
        }
        const configResponse = await authFetch("/api/pricing/config");
        const config = await configResponse.json();
        if (!configResponse.ok) {
          if (active) setQuoteError(config.message || "Unable to load available quote currencies.");
          return;
        }
        if (!active) return;
        const currencies = config.currencies?.map((item) => item.currency) || [config.baseCurrency || "AED"];
        setAvailableCurrencies(currencies);
        const accountCurrency = account.user?.regionalPreferences?.currency;
        setPreferredCurrency((current) => currencies.includes(accountCurrency)
          ? accountCurrency
          : currencies.includes(current) ? current : currencies[0]);
      } catch (error) {
        if (active) {
          if (error?.code === "SESSION_REQUIRED") {
            setSessionStatus("guest");
          } else if (error?.code === "SESSION_EXPIRED") {
            setSessionStatus("expired");
          } else {
            setSessionStatus("valid");
            setQuoteError("Pricing configuration is temporarily unavailable. Try again before calculating an estimate.");
          }
        }
      }
    };
    initialize();
    return () => { active = false; };
  }, []);

  const authenticatedBookingRequest = async (url, options = {}) => {
    const token = getAuthToken("customer");
    if (!token) {
      setSessionStatus("expired");
      throw new Error("Sign in to continue your booking.");
    }
    const response = await authFetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });
    if (response.status === 401) {
      sessionStorage.removeItem("rihla_customer_token");
      setSessionStatus("expired");
      throw new Error("Your session expired. Sign in again to continue this booking.");
    }
    if (response.status === 429) {
      throw new Error("Too many booking or address requests were made. Wait a moment and try again.");
    }
    return response;
  };

  // Update form fields
  const updateField = (section, field, value) => {
    setForm((previous) => ({
      ...previous,
      [section]: {
        ...previous[section],
        [field]: value,
      },
    }));
    setQuote(null);
    setQuoteError("");
    if (["street", "district", "city", "state", "postalCode", "country"].includes(field)) {
      setLocationResults((previous) => ({ ...previous, [section]: null }));
      setConfirmedLocations((previous) => ({ ...previous, [section]: null }));
    }
    if (section === "sender" && field === "country") {
      const countryCurrency = currencyByCountry[String(value).trim().toLowerCase()];
      if (availableCurrencies.includes(countryCurrency)) {
        setPreferredCurrency(countryCurrency);
      }
    }
    if (section === "recipient" && field === "country") {
      setUnitSystem(imperialCountries.has(String(value).trim().toLowerCase()) ? "imperial" : "metric");
    }
  };

  const applySavedAddress = (section, addressId) => {
    const address = savedAddresses.find((item) => item._id === addressId);
    setSelectedSavedAddress((current) => ({ ...current, [section]: addressId }));
    if (!address) return;
    setForm((previous) => ({
      ...previous,
      [section]: {
        ...previous[section],
        contactName: address.contactName || "",
        phone: address.phone || "",
        email: address.email || "",
        street: [address.street, address.building].filter(Boolean).join(", "),
        district: address.district || "",
        city: address.city || "",
        state: address.state || "",
        postalCode: address.postalCode || "",
        country: address.country || "",
      },
    }));
    setLocationResults((current) => ({ ...current, [section]: null }));
    setConfirmedLocations((current) => ({ ...current, [section]: null }));
    setQuote(null);
  };

  const updatePackage = (index, field, value) => {
    setPackages((previous) => {
      const updated = previous.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      );
      return updated;
    });
    setQuote(null);
    setQuoteError("");
  };

  const applyPackageSize = (index, sizeKey) => {
    const dimensions = sizeKey === "custom"
      ? ["", "", ""]
      : packageSizes[sizeKey].dimensions.map(String);
    setPackages((previous) => {
      const updated = previous.map((item, itemIndex) => itemIndex === index
        ? {
          ...item,
          sizePreset: sizeKey,
          lengthCm: dimensions[0],
          widthCm: dimensions[1],
          heightCm: dimensions[2],
        }
        : item);
      return updated;
    });
    setQuote(null);
    setQuoteError("");
  };

  const addPackage = () => {
    if (packages.length >= 20) return;
    nextPackageId.current += 1;
    setPackages((previous) => [...previous, { ...createInitialPackage(), id: nextPackageId.current }]);
  };

  const removePackage = (index) => {
    if (packages.length <= 1) return;
    setPackages((previous) => {
      const updated = previous.filter((_, itemIndex) => itemIndex !== index);
      return updated;
    });
    setQuote(null);
    setQuoteError("");
  };

  const selectShipmentType = (value) => {
    setShipmentType(value);
    setError("");
    setPackages((previous) => {
      return previous.map((item) => ({
        ...item,
        category: value === "documents" ? "documents" : "general",
      }));
    });
    setQuote(null);
    setQuoteError("");
  };

  const continueToNextStep = () => {
    if (step === 0 && (!senderType || !shipmentType)) {
      setError("Choose whether you are shipping as an individual or business, and select documents or packages.");
      return;
    }
    const panel = formRef.current?.querySelector(`[data-booking-step="${step}"]`);
    const invalidField = panel?.querySelector(":invalid");
    if (invalidField) {
      invalidField.reportValidity();
      return;
    }
    setError("");
    setStep((current) => Math.min(current + 1, 3));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const findAddress = async (section) => {
    const token = getAuthToken("customer");
    if (!token) {
      window.location.href = "/account";
      return;
    }
    setGeocoding(section);
    setGeocodeErrors((previous) => ({ ...previous, [section]: "" }));
    try {
      const response = await authenticatedBookingRequest("/api/maps/geocode", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          street: form[section].street,
          district: form[section].district,
          city: form[section].city,
          state: form[section].state,
          postalCode: form[section].postalCode,
          country: form[section].country,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Unable to locate this address.");
      setLocationResults((previous) => ({ ...previous, [section]: data.result }));
      setConfirmedLocations((previous) => ({ ...previous, [section]: null }));
    } catch (err) {
      setGeocodeErrors((previous) => ({
        ...previous,
        [section]: err.message || "Address lookup failed.",
      }));
    } finally {
      setGeocoding("");
    }
  };

  const confirmAddress = (section) => {
    const result = locationResults[section];
    if (!result) return;
    setForm((previous) => ({
      ...previous,
      [section]: {
        ...previous[section],
        street: result.address?.street || previous[section].street,
        district: result.address?.district || previous[section].district,
        city: result.address?.city || previous[section].city,
        state: result.address?.state || previous[section].state,
        postalCode: result.address?.postalCode || previous[section].postalCode,
        country: result.address?.country || previous[section].country,
      },
    }));
    setConfirmedLocations((previous) => ({ ...previous, [section]: result }));
    setLocationResults((previous) => ({ ...previous, [section]: null }));
    setQuote(null);
  };

  const requestQuote = async () => {
    setQuoteLoading(true);
    setQuoteError("");
    try {
      const response = await authFetch("/api/pricing/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service: form.service,
          originCountry: form.sender.country,
          destinationCountry: form.recipient.country,
          shipmentType,
          packages: packages.map(serializePackage),
          preferredCurrency,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Unable to calculate an estimate.");
      if (!data.quote || !Number.isFinite(Number(data.quote.amount))) {
        throw new Error("The pricing service returned an incomplete estimate. Please try again.");
      }
      setQuote(data.quote);
    } catch (err) {
      setQuote(null);
      setQuoteError(err.message || "Unable to calculate an estimate.");
    } finally {
      setQuoteLoading(false);
    }
  };

  // Submit shipment booking
  const handleSubmit = async (event) => {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    const token = getAuthToken("customer");

    if (!token) {
      setLoading(false);
      window.location.href = "/account";
      return;
    }

    if (!quote) {
      setLoading(false);
      setError("Calculate your shipping estimate before submitting the booking.");
      return;
    }

    const payload = {
      ...form,
      senderType,
      businessTaxId,
      shipmentType,
      preferredCurrency,
      quoteConfirmationToken: quote.confirmationToken,
      packages: packages.map(serializePackage),
      parcel: serializePackage(packages[0]),
      route: {
        origin: {
          district: form.sender.district,
          city: form.sender.city,
          country: form.sender.country,
          coordinates: confirmedLocations.sender?.coordinates,
          geocodeToken: confirmedLocations.sender?.confirmationToken,
          geocodeConfirmed: Boolean(confirmedLocations.sender),
        },
        destination: {
          district: form.recipient.district,
          city: form.recipient.city,
          country: form.recipient.country,
          coordinates: confirmedLocations.recipient?.coordinates,
          geocodeToken: confirmedLocations.recipient?.confirmationToken,
          geocodeConfirmed: Boolean(confirmedLocations.recipient),
        },
      },
    };

    try {
      const response = await authenticatedBookingRequest("/api/shipments/book", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to submit your shipment booking."
        );
      }

      if (!data.shipment?.trackingNumber) {
        throw new Error(
          data.message || "The booking response was incomplete. Please try again."
        );
      }

      setBooking(data.shipment);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(
        err.message || "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // Copy tracking number
  const copyTrackingNumber = async () => {
    const value = booking?.trackingNumber;

    if (!value) return;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const textArea = document.createElement("textarea");

        textArea.value = value;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";

        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();

        const successful = document.execCommand("copy");
        textArea.remove();

        if (!successful) {
          throw new Error("Copy was blocked by your browser.");
        }
      }

      setCopied(true);
      setCopyError("");

      window.setTimeout(() => {
        setCopied(false);
      }, 2500);
    } catch {
      setCopied(false);
      setCopyError(
        "Copy was blocked. Please select the tracking number manually."
      );
    }
  };

  // Address form fields
  const renderAddressFields = (section, heading, description) => (
    <section className="booking-form-section">
      <div className="booking-form-heading">
        <span>{heading}</span>
        <p>{description}</p>
      </div>

      {savedAddresses.length > 0 && (
        <label className="booking-saved-address">
          Use a saved address
          <select
            value={selectedSavedAddress[section]}
            onChange={(event) => applySavedAddress(section, event.target.value)}
          >
            <option value="">Enter an address manually</option>
            {savedAddresses.map((address) => (
              <option key={address._id} value={address._id}>
                {address.label} · {address.city}, {address.country}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="booking-fields-grid">
        <label>
          Contact name *
          <input
            required
            value={form[section].contactName}
            onChange={(e) =>
              updateField(section, "contactName", e.target.value)
            }
            placeholder="Full name"
          />
        </label>

        <label>
          Phone number *
          <PhoneInput
            key={`${section}-${selectedSavedAddress[section] || "manual"}`}
            required
            value={form[section].phone}
            onChange={(value) => updateField(section, "phone", value)}
          />
        </label>

        <label className="booking-field-full">
          Email address
          <input
            type="email"
            maxLength={254}
            pattern={"[^\\s@]+@[^\\s@]+\\.[^\\s@]+"}
            value={form[section].email}
            onChange={(e) =>
              updateField(section, "email", e.target.value)
            }
            placeholder="name@example.com"
            title="Enter a valid email address."
          />
        </label>

        <label className="booking-field-full">
          Street address *
          <input
            required
            value={form[section].street}
            onChange={(e) =>
              updateField(section, "street", e.target.value)
            }
            placeholder="House number, street and area"
          />
        </label>

        <label>
          District *
          <input
            required
            value={form[section].district}
            onChange={(e) =>
              updateField(section, "district", e.target.value)
            }
            placeholder="District or area"
          />
        </label>

        <label>
          City *
          <input
            required
            value={form[section].city}
            onChange={(e) =>
              updateField(section, "city", e.target.value)
            }
            placeholder="City"
          />
        </label>

        <label>
          State / Province
          <input
            value={form[section].state}
            onChange={(e) =>
              updateField(section, "state", e.target.value)
            }
            placeholder="State or province"
          />
        </label>

        <label>
          Postal code
          <input
            value={form[section].postalCode}
            onChange={(e) =>
              updateField(section, "postalCode", e.target.value)
            }
            placeholder="Postal code"
          />
        </label>

        <label>
          Country *
          <CountrySelect
            required
            value={form[section].country}
            onChange={(country) =>
              updateField(section, "country", country)
            }
          />
        </label>
      </div>

      <div className="booking-location-confirmation">
        <button
          type="button"
          className="customer-secondary-button"
          onClick={() => findAddress(section)}
          disabled={geocoding === section}
        >
          {geocoding === section ? "Locating address..." : "Find and confirm address"}
        </button>
        <small>
          We use this result to confirm the district. Public tracking shows district-level locations only.
        </small>
        {locationResults[section] && (
          <div className="customer-message">
            <p>{locationResults[section].formattedAddress}</p>
            <small>
              Matched: {[
                locationResults[section].address?.street,
                locationResults[section].address?.district,
                locationResults[section].address?.city,
                locationResults[section].address?.state,
                locationResults[section].address?.postalCode,
                locationResults[section].address?.country,
              ].filter(Boolean).join(", ")}
            </small>
            <button type="button" onClick={() => confirmAddress(section)}>
              Use and confirm this address
            </button>
          </div>
        )}
        {confirmedLocations[section] && (
          <p className="booking-location-confirmed">
            Address confirmed: {confirmedLocations[section].formattedAddress}
          </p>
        )}
        {geocodeErrors[section] && (
          <p className="customer-message error">{geocodeErrors[section]}</p>
        )}
      </div>
    </section>
  );

  // Successful booking screen
  if (booking) {
    return (
      <main className="customer-booking-page">
        <header className="customer-booking-header">
          <a href="/account" className="customer-brand">
            <span className="customer-brand-mark">R</span>
            <span>
              RIHLA <small>GLOBAL</small>
            </span>
          </a>

          <a href="/account" className="customer-back-link">
            My account
          </a>
        </header>

        <section className="booking-success">
          <div className="booking-success-icon">✓</div>

          <span className="customer-eyebrow">
            BOOKING RECEIVED
          </span>

          <h1>Your shipment is in motion.</h1>

          <p>
            Your booking has been successfully submitted.
            Keep your tracking number safe so you can follow its journey.
          </p>

          <div className="booking-tracking-card">
            <span>YOUR RIHLA TRACKING NUMBER</span>

            <strong>{booking.trackingNumber}</strong>

            <button
              type="button"
              onClick={copyTrackingNumber}
            >
              {copied ? "✓ Copied!" : "Copy tracking number"}
            </button>

            {copyError && (
              <small className="booking-copy-error">
                {copyError}
              </small>
            )}
          </div>

          <div className="booking-success-details">
            <div>
              <span>Service</span>
              <strong>
                {booking.service?.replaceAll("_", " ")}
              </strong>
            </div>

            <div>
              <span>Current status</span>
              <strong>
                {booking.status?.replaceAll("_", " ")}
              </strong>
            </div>

            <div>
              <span>From</span>
              <strong>
                {booking.origin?.city}, {booking.origin?.country}
              </strong>
            </div>

            <div>
              <span>To</span>
              <strong>
                {booking.destination?.city}, {booking.destination?.country}
              </strong>
            </div>

            {booking.quote?.amount !== null && booking.quote?.amount !== undefined && (
              <div>
                <span>Shipping estimate</span>
                <strong>
                  {new Intl.NumberFormat(undefined, {
                    style: "currency",
                    currency: booking.quote.currency || "AED",
                  }).format(Number(booking.quote.amount))}
                </strong>
                {booking.quote.indicative && <small>Indicative; final charge follows RIHLA review.</small>}
              </div>
            )}
          </div>

          <div className="booking-success-actions">
            <a
              href="/account"
              className="customer-primary-button"
            >
              Go to my account <span>→</span>
            </a>

            <a
              href={`/track/${encodeURIComponent(
                booking.trackingNumber
              )}`}
              className="customer-text-link"
            >
              Track this shipment
            </a>
          </div>
        </section>
      </main>
    );
  }

  if (sessionStatus === "checking") {
    return (
      <main className="customer-loading">
        <div className="customer-spinner" />
        <p>Checking your booking session...</p>
      </main>
    );
  }

  if (sessionStatus === "expired") {
    return (
      <main className="customer-booking-page">
        <header className="customer-booking-header">
          <a href="/" className="customer-brand">
            <span className="customer-brand-mark">R</span>
            <span>RIHLA <small>GLOBAL</small></span>
          </a>
        </header>
        <section className="booking-session-expired" role="alert">
          <span className="customer-eyebrow">SIGN IN REQUIRED</span>
          <h1>Your booking session expired.</h1>
          <p>Sign in again before confirming an address or submitting a shipment.</p>
          <a className="customer-primary-button" href="/account">Return to sign in</a>
        </section>
      </main>
    );
  }

  if (sessionStatus === "guest") {
    return (
      <main className="customer-booking-page">
        <header className="customer-booking-header">
          <a href="/" className="customer-brand"><span className="customer-brand-mark">R</span><span>RIHLA <small>GLOBAL</small></span></a>
        </header>
        <section className="booking-session-expired">
          <span className="customer-eyebrow">SIGN IN TO BOOK</span>
          <h1>Use a RIHLA account to start your booking.</h1>
          <p>Your shipment details remain linked to a verified customer account. Sign in if you already have an account, or create one now.</p>
          <div className="booking-success-actions">
            <a className="customer-primary-button" href="/account">Sign in</a>
            <a className="customer-text-link" href="/account?mode=register">Create an account</a>
          </div>
        </section>
      </main>
    );
  }

  // Booking form
  return (
    <main className="customer-booking-page">
      <header className="customer-booking-header">
        <a href="/account" className="customer-brand">
          <span className="customer-brand-mark">R</span>
          <span>
            RIHLA <small>GLOBAL</small>
          </span>
        </a>

        <a href="/account" className="customer-back-link">
          ← Back to account
        </a>
      </header>
      <nav className="account-booking-nav" aria-label="Customer account">
        <a href="/account">Overview</a>
        <a href="/account/shipments">My Shipments</a>
        <a href="/account/book" aria-current="page">Book a Shipment</a>
        <a href="/account/addresses">Address Book</a>
        <a href="/account/quotes">Quotes & Invoices</a>
        <a href="/account/support">Support Centre</a>
        <a href="/account/profile">My Profile</a>
        <a href="/account/settings">Account Settings</a>
      </nav>

      <section className="booking-page-intro">
        <span className="customer-eyebrow">
          RIHLA SHIPPING
        </span>

        <h1>Book a shipment.</h1>

        <p>
          Tell us what you're sending, where it's coming from,
          and where it needs to go.
        </p>
      </section>

      <form
        ref={formRef}
        className="booking-form booking-progressive-form"
        onSubmit={handleSubmit}
      >
        <nav className="booking-stepper" aria-label="Booking steps">
          {["Shipment", "Route", "Packages", "Review"].map((label, index) => (
            <button
              key={label}
              type="button"
              className={index === step ? "active" : index < step ? "complete" : ""}
              onClick={() => index < step && setStep(index)}
              aria-current={index === step ? "step" : undefined}
              disabled={index > step}
            >
              <span>{index < step ? "✓" : `0${index + 1}`}</span>
              {label}
            </button>
          ))}
        </nav>

        {step === 0 && (
          <section className="booking-form-section booking-step-panel" data-booking-step="0">
            <div className="booking-form-heading">
              <span>01 — SHIPMENT TYPE</span>
              <p>Tell us who is shipping and what you are sending.</p>
            </div>

            <div className="booking-fields-grid">
              <label>
                I am shipping as *
                <select
                  required
                  value={senderType}
                  onChange={(event) => {
                  const value = event.target.value;
                  setSenderType(value);
                  if (value !== "business") setBusinessTaxId("");
                  else if (businessProfile?.taxId) setBusinessTaxId(businessProfile.taxId);
                  setError("");
                  }}
                >
                  <option value="" disabled>Choose one</option>
                  <option value="individual">An individual — personal use, gifts or household items</option>
                  <option value="business">A business — commercial shipments</option>
                </select>
              </label>

              <label>
                Shipping service *
                <select
                  required
                  value={form.service}
                  onChange={(event) => {
                    setForm((previous) => ({ ...previous, service: event.target.value }));
                    setQuote(null);
                    setQuoteError("");
                  }}
                >
                  <option value="domestic">Domestic delivery</option>
                  <option value="international">International shipping</option>
                  <option value="express">Express delivery</option>
                  <option value="same_day">Same-day delivery</option>
                  <option value="business">Business logistics</option>
                </select>
              </label>
            </div>
            {senderType === "business" && (
              <div>
                {businessProfile && (
                  <p className="booking-import-note">
                    Booking under {businessProfile.registeredName || businessProfile.tradingName}.
                    Review the tax ID below before continuing.
                  </p>
                )}
                <label className="booking-tax-id-field">
                  Business VAT / Tax ID *
                  <input
                    required
                    maxLength="100"
                    value={businessTaxId}
                    onChange={(event) => setBusinessTaxId(event.target.value)}
                    placeholder="Enter your registered business tax ID"
                  />
                </label>
              </div>
            )}

            <fieldset className="booking-shipment-type">
              <legend>What are you sending? *</legend>
              <div className="booking-choice-grid">
                <button
                  type="button"
                  className={shipmentType === "documents" ? "selected" : ""}
                  aria-pressed={shipmentType === "documents"}
                  onClick={() => selectShipmentType("documents")}
                >
                  <span className="booking-item-illustration document-art" aria-hidden="true">
                    <i /><i /><i />
                  </span>
                  <strong>Documents</strong>
                  <small>Letters, forms and paperwork</small>
                </button>
                <button
                  type="button"
                  className={shipmentType === "packages" ? "selected" : ""}
                  aria-pressed={shipmentType === "packages"}
                  onClick={() => selectShipmentType("packages")}
                >
                  <span className="booking-item-illustration box-art" aria-hidden="true">
                    <i />
                  </span>
                  <strong>Packages</strong>
                  <small>Parcels, gifts and goods</small>
                </button>
              </div>
            </fieldset>
            {error && <p className="customer-message error" role="alert">{error}</p>}
          </section>
        )}

        {step === 1 && (
          <div className="booking-step-panel" data-booking-step="1">
            <p className="booking-import-note">
              Choose the actual collection and delivery locations. Import shipments are based on the selected route; the destination does not need to match your billing country.
            </p>
            {renderAddressFields(
              "sender",
              "02 — SENDER DETAILS",
              "Where should we collect the shipment?"
            )}
            {renderAddressFields(
              "recipient",
              "03 — RECIPIENT DETAILS",
              "Where should we deliver the shipment?"
            )}
          </div>
        )}

        {step === 2 && (
          <section className="booking-form-section booking-step-panel" data-booking-step="2">
            <div className="booking-form-heading">
              <span>04 — {shipmentType === "documents" ? "DOCUMENTS" : "PACKAGE DETAILS"}</span>
              <p>Enter the measured weight and, for packages, the outside dimensions of each piece.</p>
            </div>
            <label className="booking-unit-select">
              Measurement units
              <select value={unitSystem} onChange={(event) => setUnitSystem(event.target.value)}>
                <option value="metric">Metric — kg and cm</option>
                <option value="imperial">US customary — lb and in</option>
              </select>
            </label>

            {packages.map((item, index) => (
              <article className="booking-package-card" key={item.id || index}>
                <div className="booking-package-card-heading">
                  <div>
                    <span>ITEM {String(index + 1).padStart(2, "0")}</span>
                    <h3>{shipmentType === "documents" ? "Document item" : `Package ${index + 1}`}</h3>
                  </div>
                  {packages.length > 1 && (
                    <button type="button" className="booking-remove-package" onClick={() => removePackage(index)}>
                      Remove
                    </button>
                  )}
                </div>

                {shipmentType === "packages" && (
                  <fieldset className="booking-size-selector">
                    <legend>Choose a size, then confirm or edit the measurements</legend>
                    <div className="booking-size-options">
                      {Object.entries(packageSizes).map(([key, size]) => (
                        <button
                          key={key}
                          type="button"
                          className={item.sizePreset === key ? "selected" : ""}
                          aria-pressed={item.sizePreset === key}
                          onClick={() => applyPackageSize(index, key)}
                        >
                          <span className={`booking-item-illustration box-art ${key}-box`} aria-hidden="true"><i /></span>
                          <strong>{size.label}</strong>
                          <small>
                            {size.dimensions.map((dimension) => convertFromMetric(dimension, "dimension", unitSystem)).join(" × ")}
                            {" "}{unitSystem === "metric" ? "cm" : "in"}*
                          </small>
                        </button>
                      ))}
                      <button
                        type="button"
                        className={item.sizePreset === "custom" ? "selected" : ""}
                        aria-pressed={item.sizePreset === "custom"}
                        onClick={() => applyPackageSize(index, "custom")}
                      >
                        <span className="booking-custom-size-icon" aria-hidden="true">↔</span>
                        <strong>Custom</strong>
                        <small>Enter your own size</small>
                      </button>
                    </div>
                    <small className="booking-size-disclaimer">*Suggested dimensions only. Measure your packed item and update the fields below.</small>
                  </fieldset>
                )}

                <div className="booking-fields-grid booking-package-fields">
                  <label className="booking-field-full">
                    {shipmentType === "documents" ? "Describe the documents *" : "Describe the contents *"}
                    <input
                      required
                      maxLength="300"
                      value={item.description}
                      onChange={(event) => updatePackage(index, "description", event.target.value)}
                      placeholder={shipmentType === "documents" ? "e.g. Signed forms" : "e.g. Clothing, books or electronics"}
                    />
                  </label>
                  {shipmentType === "packages" && (
                    <label>
                      Contents category *
                      <select
                        required
                        value={item.category}
                        onChange={(event) => updatePackage(index, "category", event.target.value)}
                      >
                        <option value="general">General goods</option>
                        <option value="electronics">Electronics</option>
                        <option value="clothing">Clothing</option>
                        <option value="fragile">Fragile goods</option>
                        <option value="other">Other</option>
                      </select>
                    </label>
                  )}
                  <label>
                    Number of identical pieces *
                    <input
                      required
                      type="number"
                      min="1"
                      max="1000"
                      step="1"
                      value={item.quantity}
                      onChange={(event) => updatePackage(index, "quantity", event.target.value)}
                    />
                  </label>
                  <label>
                    Weight per piece ({unitSystem === "metric" ? "kg" : "lb"}) *
                    <input
                      required
                      type="number"
                      min={unitSystem === "metric" ? "0.01" : "0.03"}
                      step="any"
                      value={convertFromMetric(item.weightKg, "weight", unitSystem)}
                      onChange={(event) => updatePackage(index, "weightKg", convertToMetric(event.target.value, "weight", unitSystem))}
                      placeholder="e.g. 2.5"
                    />
                  </label>
                  {shipmentType === "packages" && ["lengthCm", "widthCm", "heightCm"].map((field) => (
                    <label key={field}>
                      {field === "lengthCm" ? "Length" : field === "widthCm" ? "Width" : "Height"} ({unitSystem === "metric" ? "cm" : "in"}) *
                      <input
                        required
                        type="number"
                        min="0.1"
                        step="any"
                        value={convertFromMetric(item[field], "dimension", unitSystem)}
                        onChange={(event) => updatePackage(index, field, convertToMetric(event.target.value, "dimension", unitSystem))}
                        placeholder="Measure in cm"
                      />
                    </label>
                  ))}
                </div>
              </article>
            ))}

            {packages.length < 20 && (
              <button type="button" className="booking-add-package" onClick={addPackage}>
                <span aria-hidden="true">+</span> Add another {shipmentType === "documents" ? "document item" : "package"}
              </button>
            )}
          </section>
        )}

        {step === 3 && (
          <section className="booking-form-section booking-step-panel" data-booking-step="3">
            <div className="booking-form-heading">
              <span>05 — REVIEW & ESTIMATE</span>
              <p>Check your route and shipment details, then calculate your estimate.</p>
            </div>

            <div className="booking-review-grid">
              <div><span>Sender</span><strong>{form.sender.city}, {form.sender.country}</strong></div>
              <div><span>Recipient</span><strong>{form.recipient.city}, {form.recipient.country}</strong></div>
              <div><span>Shipment type</span><strong>{shipmentType === "documents" ? "Documents" : "Packages"} · {senderType}</strong></div>
              <div><span>Items</span><strong>{packages.reduce((total, item) => total + (Number(item.quantity) || 0), 0)} pieces</strong></div>
            </div>

            <div className="booking-quote-controls">
              <label>
                Quote currency
                <select value={preferredCurrency} onChange={(event) => {
                  setPreferredCurrency(event.target.value);
                  setQuote(null);
                  setQuoteError("");
                }}>
                  {availableCurrencies.map((currency) => (
                    <option key={currency} value={currency}>{currency}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="customer-secondary-button"
                onClick={requestQuote}
                disabled={quoteLoading}
              >
                {quoteLoading ? "Calculating..." : quote ? "Recalculate estimate" : "Calculate my estimate"}
              </button>
            </div>

            {quote && (
              <div className="booking-quote-result" role="status" aria-live="polite">
                <span>{quote.indicative ? "INDICATIVE SHIPPING ESTIMATE" : "SHIPPING ESTIMATE"}</span>
                <strong>
                  {new Intl.NumberFormat(undefined, { style: "currency", currency: quote.currency }).format(Number(quote.amount))}
                </strong>
                <p>
                  Chargeable weight: {Number(quote.chargeableWeightKg).toFixed(2)} kg
                  {quote.calculation?.packageCount ? ` · ${quote.calculation.packageCount} pieces` : ""}
                </p>
                {quote.indicative && <small>Indicative only. Final charges are confirmed after RIHLA reviews the booking.</small>}
                {quote.exchangeRateUpdatedAt && (
                  <small>Currency conversion rate last configured: {quote.exchangeRateUpdatedAt}</small>
                )}
              </div>
            )}
            {quoteError && <p className="customer-message error" role="alert">{quoteError}</p>}

            {error && <div className="customer-message error" role="alert">{error}</div>}

            <div className="booking-submit-area">
              <div>
                <strong>Ready to submit your booking request?</strong>
                <p>
                  Delivery charges and payment are handled after RIHLA reviews the booking.
                  {" "}By continuing, you accept the <a href="/policies/terms">Terms</a>,{" "}
                  <a href="/policies/shipping">Shipping Policy</a> and{" "}
                  <a href="/policies/privacy">Privacy Policy</a>.
                </p>
              </div>
              <button className="customer-primary-button" type="submit" disabled={loading || !quote}>
                {loading ? "Submitting booking..." : "Submit booking"}
                {!loading && <span>→</span>}
              </button>
            </div>
          </section>
        )}

        {step < 3 && (
          <div className="booking-step-actions">
            {step > 0 && (
              <button type="button" className="customer-secondary-button" onClick={() => setStep((current) => current - 1)}>
                ← Back
              </button>
            )}
            <button type="button" className="customer-primary-button" onClick={continueToNextStep}>
              Continue <span>→</span>
            </button>
          </div>
        )}
      </form>
    </main>
  );
}

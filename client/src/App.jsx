
import { useState } from "react";
import "./App.css";
import { businessContent, privacyFaq } from "./content/businessContent.js";
import { services } from "./content/services.js";
import SiteFooter from "./components/SiteFooter.jsx";
import SiteHeader from "./components/SiteHeader.jsx";
import ServiceCard from "./components/ServiceCard.jsx";
import ReviewsSection from "./components/ReviewsSection.jsx";

function App() {
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingMessage, setTrackingMessage] = useState("");

  const handleTracking = async (e) => {
    e.preventDefault();

    const trackingReference = trackingNumber.trim();

    if (!trackingReference) {
      setTrackingMessage("Please enter your tracking number.");
      return;
    }

    setTrackingMessage("Searching RIHLA shipment records...");

    try {
      const response = await fetch(
        `/api/shipments/track/${encodeURIComponent(trackingReference)}`
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Shipment not found.");
      }

      window.location.assign(
        `/track/${encodeURIComponent(trackingReference)}`
      );
    } catch (error) {
      setTrackingMessage(
        error.message || "Unable to retrieve shipment."
      );
    }
  };

  return (
    <div className="site">
      <SiteHeader />

      <main>

        {/* HERO */}
        <section className="hero" id="home">
          {businessContent.heroPhoto && (
            <div
              className="hero-photo"
              aria-hidden="true"
              style={{ backgroundImage: `url("${businessContent.heroPhoto}")` }}
            />
          )}
          <div className="hero-overlay"></div>

          <div className="hero-content">
            <div className="eyebrow light">
              <span></span>
              GLOBAL LOGISTICS. PERSONAL SERVICE.
            </div>

            <h1>
              Beyond borders.
              <br />
              <em>Without limits.</em>
            </h1>

            <p>
              From local deliveries to international destinations,
              RIHLA connects businesses and people through
              reliable logistics and seamless shipping solutions.
            </p>

            <div className="hero-actions">
              <a href="/account/book" className="button gold-button">
                Ship with Rihla <span>→</span>
              </a>

              <a href="#tracking" className="button outline-button">
                Track Your Shipment <span>→</span>
              </a>

              <a href="/services" className="button outline-button">
                Explore Services
              </a>
              <a href="/account" className="button outline-button">
                Sign in
              </a>
            </div>

            <div className="hero-caption">
              <span className="caption-line"></span>
              MOVING WHAT MATTERS
            </div>
          </div>

          <div className="hero-number">
            <span>01</span>
            <span className="number-line"></span>
            <span>GLOBAL DELIVERY</span>
          </div>
        </section>

        {/* QUICK SERVICES STRIP */}
        <section className="service-strip">
          <div>International Shipping</div>
          <span>✦</span>
          <div>Express Delivery</div>
          <span>✦</span>
          <div>Business Logistics</div>
          <span>✦</span>
          <div>Warehousing</div>
        </section>

        {/* TRACKING */}
        <section className="tracking-section" id="tracking">
          <div className="tracking-copy">
            <div className="eyebrow">
              <span></span>
              SHIPMENT VISIBILITY
            </div>

            <h2>
              Every shipment.
              <br />
              <em>Within reach.</em>
            </h2>

            <p>
              Stay informed about your delivery journey.
              Enter your shipment reference to begin tracking.
            </p>
          </div>

          <div className="tracking-card">
            <div className="tracking-card-header">
              <div>
                <small>RIHLA TRACKING</small>
                <h3>Track your shipment</h3>
              </div>
              <span className="tracking-icon">↗</span>
            </div>

            <form onSubmit={handleTracking}>
              <label htmlFor="tracking-number">
                TRACKING REFERENCE
              </label>

              <div className="tracking-input">
                <input
                  id="tracking-number"
                  value={trackingNumber}
                  onChange={(e) => {
                    setTrackingNumber(e.target.value);
                    setTrackingMessage("");
                  }}
                  placeholder="e.g. RIH-2026-000001"
                />

                <button type="submit" aria-label="Submit tracking number">
                  →
                </button>
              </div>
            </form>

            {trackingMessage && (
              <p className="tracking-message" role="status">
                {trackingMessage}
              </p>
            )}

            <div className="tracking-card-footer">
              <span>Secure shipment reference</span>
              <span>RIHLA GLOBAL</span>
            </div>
          </div>
        </section>

        {/* SERVICES */}
        <section className="services-section" id="services">
          <div className="section-heading">
            <div>
              <div className="eyebrow">
                <span></span>
                WHAT WE DO
              </div>
              <h2>
                Logistics built
                <br />
                <em>around your world.</em>
              </h2>
            </div>

            <p>
              A connected range of delivery and logistics
              solutions designed for individuals, businesses
              and growing enterprises.
            </p>
          </div>

          <div className="services-grid">
            {services.slice(0, 3).map((service) => (
              <ServiceCard key={service.slug} service={service} />
            ))}
          </div>
          <div className="services-directory-link">
            <a className="button dark-button" href="/services">
              See all our services <span>→</span>
            </a>
          </div>
        </section>

        {/* ABOUT */}
        <section className="about-section" id="about">
          <div className="about-visual">
            <div
              className="about-image"
              style={businessContent.facilityPhoto
                ? { backgroundImage: `linear-gradient(rgba(16,29,53,.12),rgba(16,29,53,.12)), url("${businessContent.facilityPhoto}")` }
                : undefined}
            />
            <div className="about-stamp">
              <span>RIHLA</span>
              <strong>GLOBAL</strong>
              <small>BEYOND BORDERS</small>
            </div>
          </div>

          <div className="about-copy">
            <div className="eyebrow light">
              <span></span>
              OUR APPROACH
            </div>

            <h2>
              Every journey
              <br />
              <em>deserves a better connection.</em>
            </h2>

            <p>
              RIHLA Global is being built to make logistics
              simpler, more connected and more accessible.
              We bring delivery, shipping and fulfilment
              operations into one coordinated experience.
            </p>

            <a href="/about" className="button gold-button">
              Discover RIHLA <span>→</span>
            </a>
          </div>
        </section>

        {/* REVIEWS */}
        <ReviewsSection />

        {/* FAQ */}
        <section className="faq-section" id="faq">
          <div className="eyebrow">
            <span></span>
            FREQUENTLY ASKED QUESTIONS
          </div>
          <h2>Answers <em>before you ship.</em></h2>
          <div className="faq-list">
            {privacyFaq.slice(0, 10).map(([question, answer]) => (
              <details key={question} className="faq-item">
                <summary>
                  <span>{question}</span>
                  <b aria-hidden="true">+</b>
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        {/* CALL TO ACTION */}
        <section className="cta-section" id="get-started">
          <div className="eyebrow">
            <span></span>
            YOUR NEXT JOURNEY STARTS HERE
          </div>

          <h2>
            Ready to move
            <br />
            <em>the world forward?</em>
          </h2>

          <p>
            Talk to our team about your shipping and logistics needs.
          </p>

          <a href="/account/book" className="button dark-button">
            Ship with Rihla <span>→</span>
          </a>
        </section>

      </main>

      <SiteFooter />

    </div>
  );
}

export default App;

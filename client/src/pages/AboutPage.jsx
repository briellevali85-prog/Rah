import { useEffect } from "react";
import { services } from "../content/services.js";
import SiteFooter from "../components/SiteFooter.jsx";
import SiteHeader from "../components/SiteHeader.jsx";
import "../company-pages.css";

const shippingSteps = [
  ["Book a shipment", "Share the collection, destination and shipment details."],
  ["Confirm the service", "Review route availability, service options and the applicable quotation."],
  ["Prepare the shipment", "Provide accurate information and any documents required for the route."],
  ["Follow progress", "Use the tracking reference to view recorded operational milestones."],
  ["Complete delivery", "The shipment proceeds through the confirmed delivery process."],
];

const audiences = [
  "Individuals sending personal parcels and documents",
  "Small and medium-sized businesses",
  "Online retailers and e-commerce businesses",
  "Corporate organisations and institutions",
  "Customers with recurring or bulk shipping requirements",
  "Customers needing domestic or international delivery",
];

const reasons = [
  ["Industry experience", "18 years of shipping and logistics experience informs how we coordinate services and support."],
  ["A range of services", "Explore domestic, international, express, business and specialist shipping options."],
  ["Shipment visibility", "Follow recorded shipment milestones through RIHLA's tracking experience."],
  ["Customer support", "Contact our team for shipment questions, business enquiries and complaints."],
];

const values = [
  ["Reliability", "Taking responsibility for the services we provide."],
  ["Integrity", "Conducting our business with honesty and accountability."],
  ["Customer commitment", "Putting customer needs and communication at the centre of our operations."],
  ["Professionalism", "Maintaining high standards in service and shipment handling."],
  ["Innovation", "Embracing technology and better ways of working."],
  ["Continuous improvement", "Learning, adapting and improving as logistics evolves."],
];

export default function AboutPage() {
  useEffect(() => {
    document.title = "About Us | RIHLA GLOBAL";
  }, []);

  return (
    <div className="site service-site company-page about-page">
      <SiteHeader />
      <main>
        <section className="company-hero">
          <div className="company-hero-inner">
            <div className="company-hero-copy">
              <div className="eyebrow light"><span /> ABOUT RIHLA GLOBAL</div>
              <h1>
                Moving the World.
                <br />
                <em>Connecting People.</em>
              </h1>
              <p>
                RIHLA Global connects people and businesses through shipping
                and logistics solutions, shaped by 18 years of industry
                experience.
              </p>
              <div className="company-hero-actions">
                <a className="button gold-button" href="/account/book">
                  Ship with Rihla <span>→</span>
                </a>
                <a className="button outline-button" href="/contact">
                  Contact Us
                </a>
              </div>
            </div>
            <div className="company-hero-visual" aria-hidden="true">
              <span className="company-hero-orbit company-hero-orbit--outer" />
              <span className="company-hero-orbit company-hero-orbit--inner" />
              <div className="company-hero-mark">
                <strong>18</strong>
                <span>YEARS OF SHIPPING<br />&amp; LOGISTICS EXPERIENCE</span>
              </div>
              <span className="company-hero-caption">RIHLA GLOBAL · UAE</span>
            </div>
          </div>
        </section>

        <section className="company-section">
          <div className="company-container about-intro-grid">
            <div className="company-section-heading">
              <div className="eyebrow"><span /> WHO WE ARE</div>
              <h2>Logistics built around <em>your journey.</em></h2>
            </div>
            <div className="company-prose">
              <p>
                RIHLA Global is an international logistics and delivery
                company committed to making shipping simpler, more connected
                and more accessible. Operating from the United Arab Emirates,
                we serve individuals, businesses and organisations with
                domestic and international shipping solutions.
              </p>
              <p>
                Our experience has shaped an approach centred on dependable
                coordination, clear communication and customer confidence.
                We bring logistics operations and technology together to make
                the shipping process easier to follow.
              </p>
            </div>
            <div className="about-experience-card">
              <strong>18</strong>
              <div>
                <h3>Years of shipping and logistics experience</h3>
                <p>
                  An established foundation of industry knowledge that
                  continues to inform our services and operations.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="company-section company-section--soft">
          <div className="company-container">
            <div className="company-section-heading company-section-heading--wide">
              <div className="eyebrow"><span /> WHAT WE DO</div>
              <h2>Shipping solutions for <em>different needs.</em></h2>
              <p>
                Explore our services and check route availability and terms
                before booking.
              </p>
            </div>
            <div className="about-service-grid">
              {services.map((service) => (
                <article className="about-service-card" key={service.slug}>
                  <span>{service.category}</span>
                  <h3>{service.title}</h3>
                  <p>{service.summary}</p>
                  <a href={`/services/${service.slug}`}>
                    View service <span aria-hidden="true">→</span>
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="company-section">
          <div className="company-container">
            <div className="company-section-heading">
              <div className="eyebrow"><span /> HOW IT WORKS</div>
              <h2>A clear path from booking <em>to delivery.</em></h2>
              <p>
                Each shipment follows its confirmed service and route. Tracking
                shows recorded operational milestones, not continuous live GPS.
              </p>
            </div>
            <ol className="about-process-list">
              {shippingSteps.map(([title, description]) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="company-section company-section--soft">
          <div className="company-container about-audience-grid">
            <div>
              <div className="eyebrow"><span /> WHO WE SERVE</div>
              <h2>For people and businesses <em>on the move.</em></h2>
              <ul className="about-audience-list">
                {audiences.map((audience) => <li key={audience}>{audience}</li>)}
              </ul>
            </div>
            <div>
              <div className="eyebrow"><span /> WHY RIHLA</div>
              <div className="about-reasons-list">
                {reasons.map(([title, description]) => (
                  <article key={title}>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="company-section">
          <div className="company-container">
            <div className="about-purpose-grid">
              <article>
                <div className="eyebrow"><span /> OUR MISSION</div>
                <h2>Make logistics <em>more accessible.</em></h2>
                <p>
                  To make shipping simpler and more dependable by connecting
                  people, businesses and destinations through professional
                  service, operational experience and technology.
                </p>
              </article>
              <article>
                <div className="eyebrow"><span /> OUR VISION</div>
                <h2>Connect markets <em>across borders.</em></h2>
                <p>
                  To become a trusted international logistics brand recognised
                  for connecting markets, supporting businesses and making
                  shipping more convenient.
                </p>
              </article>
            </div>
            <div className="company-section-heading company-section-heading--wide about-values-heading">
              <div className="eyebrow"><span /> OUR CORE VALUES</div>
              <h2>The principles <em>behind our work.</em></h2>
            </div>
            <div className="about-values-grid">
              {values.map(([title, description]) => (
                <article key={title}>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="company-section company-section--soft">
          <div className="company-container about-responsibility">
            <div>
              <div className="eyebrow"><span /> RESPONSIBLE OPERATIONS</div>
              <h2>Safety, security <em>and coordination.</em></h2>
            </div>
            <div className="company-prose">
              <p>
                Every shipment requires responsible handling. We emphasise
                accurate shipment information, appropriate packaging and
                compliance with applicable shipping requirements.
              </p>
              <p>
                Logistics depends on coordination between people, processes
                and authorised partners. We continue to improve our operations,
                technology and customer service as expectations evolve.
              </p>
            </div>
          </div>
        </section>

        <section className="company-closing">
          <div className="company-container">
            <div className="eyebrow light"><span /> MOVE WITH CONFIDENCE</div>
            <h2>Ship with <em>RIHLA.</em></h2>
            <p>
              Whether you are sending a personal parcel, arranging business
              deliveries or shipping internationally, we are ready to help
              you take the next step.
            </p>
            <div className="company-hero-actions">
              <a className="button gold-button" href="/account/book">
                Book a Shipment <span>→</span>
              </a>
              <a className="button outline-button" href="/track">
                Track Your Shipment
              </a>
              <a className="button outline-button" href="/contact">
                Contact Us
              </a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

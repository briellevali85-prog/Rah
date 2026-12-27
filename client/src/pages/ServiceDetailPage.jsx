import { useEffect } from "react";
import { services } from "../content/services.js";
import SiteFooter from "../components/SiteFooter.jsx";
import SiteHeader from "../components/SiteHeader.jsx";

export default function ServiceDetailPage() {
  const slug = window.location.pathname.split("/").filter(Boolean).pop();
  const service = services.find((item) => item.slug === slug);
  const bookingHref = service?.enquiryOnly
    ? "/contact#support-request"
    : `/account/book?service=${encodeURIComponent(service?.bookingService || "domestic")}`;

  useEffect(() => {
    document.title = service ? `${service.title} | RIHLA GLOBAL` : "Service not found | RIHLA GLOBAL";
  }, [service]);

  if (!service) {
    return (
      <div className="site service-site">
        <SiteHeader />
        <main className="service-not-found">
          <h1>We couldn't find that service.</h1>
          <p>Browse the services available from RIHLA GLOBAL.</p>
          <a className="button gold-button" href="/services">See all services <span>→</span></a>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="site service-site">
      <SiteHeader />
      <main>
        <nav className="service-breadcrumb" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <a href="/services">Our Services</a><span aria-hidden="true">/</span>
          <span aria-current="page">{service.title}</span>
        </nav>
        <section className="service-detail-hero">
          <div className="service-detail-copy">
            <div className="eyebrow"><span /> {service.category.toUpperCase()}</div>
            <h1>{service.title}</h1>
            <p>{service.overview}</p>
            <a className="button gold-button" href={bookingHref}>
              {service.enquiryOnly ? "Enquire about Bulk Goods" : "Start a booking"}
              <span>→</span>
            </a>
          </div>
          <img
            className="service-detail-image"
            src={service.image}
            alt={service.imageAlt}
            width={service.imageWidth}
            height={service.imageHeight}
            fetchPriority="high"
          />
        </section>

        <section className="service-detail-body">
          <div className="service-detail-section">
            <div className="eyebrow"><span /> SERVICE OVERVIEW</div>
            <h2>Who this service <em>is for.</em></h2>
            <p>{service.suitableFor}</p>
          </div>
          <div className="service-detail-columns">
            <section>
              <h2>What we can coordinate</h2>
              <ul>
                {service.includes.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </section>
            <section>
              <h2>How it works</h2>
              <ol>
                {service.steps.map((item) => <li key={item}>{item}</li>)}
              </ol>
            </section>
          </div>
          <aside className="service-detail-note">
            <strong>Before you book</strong>
            <p>{service.note}</p>
          </aside>
          <div className="service-detail-cta">
            <div>
              <span className="eyebrow"><span /> NEXT STEP</span>
              <h2>Let's plan your <em>shipment.</em></h2>
            </div>
            <a className="button dark-button" href={bookingHref}>
              {service.enquiryOnly ? "Enquire about Bulk Goods" : "Start a booking"}
              <span>→</span>
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

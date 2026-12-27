import { useEffect } from "react";
import { services } from "../content/services.js";
import ServiceCard from "../components/ServiceCard.jsx";
import SiteFooter from "../components/SiteFooter.jsx";
import SiteHeader from "../components/SiteHeader.jsx";

export default function ServicesPage() {
  useEffect(() => {
    document.title = "Our Services | RIHLA GLOBAL";
  }, []);

  return (
    <div className="site service-site">
      <SiteHeader />
      <main>
        <section className="service-directory-hero">
          <div className="eyebrow"><span /> RIHLA GLOBAL SERVICES</div>
          <h1>Logistics for <em>every journey.</em></h1>
          <p>
            Explore delivery and logistics services for personal shipments,
            business operations and goods moving across borders.
          </p>
        </section>
        <section className="service-directory-section" aria-labelledby="all-services-heading">
          <div className="section-heading">
            <div>
              <div className="eyebrow"><span /> OUR SERVICES</div>
              <h2 id="all-services-heading">Find the service <em>you need.</em></h2>
            </div>
            <p>Choose a service to see its scope, process and what to prepare before enquiring.</p>
          </div>
          <div className="services-grid service-directory-grid">
            {services.map((service) => (
              <ServiceCard key={service.slug} service={service} />
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

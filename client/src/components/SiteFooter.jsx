import { businessContent, policyContent } from "../content/businessContent.js";

export default function SiteFooter() {
  return (
    <footer className="footer">
      <div className="footer-layout">
        <div className="footer-brand">
          <a href="/" className="brand">
            <span className="brand-mark">R</span>
            <span className="brand-text">
              <strong>RIHLA</strong>
              <small>GLOBAL LOGISTICS</small>
            </span>
          </a>
          <p>Connecting the world, one delivery at a time.</p>
        </div>

        <div className="footer-group">
          <h2>Our Company</h2>
          <nav aria-label="Our Company">
            <ul className="footer-link-list">
              <li><a href="/about">About Us</a></li>
              <li><a href="/services">Our Services</a></li>
              <li><a href="/contact">Contact Us</a></li>
            </ul>
          </nav>
        </div>

        <div className="footer-group">
          <h2>Shipping &amp; Support</h2>
          <nav aria-label="Shipping and Support">
            <ul className="footer-link-list">
              <li><a href="/account/book">Ship with RIHLA</a></li>
              <li><a href="/#tracking">Track a Shipment</a></li>
              <li><a href="/#faq">Frequently Asked Questions</a></li>
              <li><a href="/account">Customer Account</a></li>
              <li><a href="/contact#support-request">Contact Support</a></li>
            </ul>
          </nav>
        </div>

        <div className="footer-group footer-group--policies">
          <h2>Legal &amp; Policies</h2>
          <nav aria-label="Legal and Policies">
            <ul className="footer-link-list footer-policy-list">
              {Object.entries(policyContent).map(([slug, policy]) => (
                <li key={slug}>
                  <a href={`/policies/${slug}`}>{policy.title}</a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>

      <div className="footer-bottom">
        <p className="footer-copyright">
          © {new Date().getFullYear()} {businessContent.legalName}. All rights reserved.
        </p>
        <div className="footer-company-details">
          <span>Trading as {businessContent.brandName}</span>
          <span>{businessContent.address}</span>
        </div>
      </div>
    </footer>
  );
}

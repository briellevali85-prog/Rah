import { businessContent, policyContent, privacyFaq } from "../content/businessContent.js";
import "../customer-portal.css";

export default function PolicyPage() {
  const slug = window.location.pathname.split("/").pop();
  const policy = policyContent[slug];
  if (!policy) {
    return <main className="policy-page"><h1>Page not found</h1><a href="/">Return home</a></main>;
  }

  return (
    <main className="policy-page">
      <a href="/" className="customer-back-link">← RAHIL EXPRESS</a>
      <span className="customer-eyebrow">CUSTOMER INFORMATION</span>
      <h1>{policy.title}</h1>
      {policy.summary && <p className="policy-summary">{policy.summary}</p>}
      {policy.sections.map((section) => (
        <section key={section[0]}>
          <h2>{section[0]}</h2>
          <p>{section[1]}</p>
        </section>
      ))}
      <section>
        <h2>Business contact</h2>
        <p>{businessContent.legalName}</p>
        <p>Trading as {businessContent.brandName}</p>
        <p>{businessContent.address}</p>
        <p>Licence: {businessContent.tradeLicence}</p>
        <p>Licensing authority: {businessContent.licensingAuthority}</p>
        <p>General enquiries: {businessContent.email} · <a href="/contact#support-request">Submit an on-site request</a></p>
        <p>Complaints: {businessContent.complaintsEmail} · <a href="/contact#support-request">Submit a complaint</a></p>
        <p>{businessContent.phone}</p>
      </section>
      {slug === "privacy" && (
        <section className="policy-faq">
          <h2>Frequently asked questions</h2>
          {privacyFaq.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}<span aria-hidden="true">+</span></summary>
              <p>{answer}</p>
            </details>
          ))}
        </section>
      )}
      <nav className="policy-links" aria-label="Legal and policies">
        {Object.entries(policyContent).map(([policySlug, item]) => (
          <a
            key={policySlug}
            href={`/policies/${policySlug}`}
            className={policySlug === slug ? "active" : ""}
          >
            {item.title}
          </a>
        ))}
      </nav>
    </main>
  );
}

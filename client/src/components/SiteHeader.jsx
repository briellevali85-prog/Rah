import { useEffect, useRef, useState } from "react";
import { services } from "../content/services.js";

export default function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickLinksOpen, setQuickLinksOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const menuRef = useRef(null);

  const closeMenus = () => {
    setMenuOpen(false);
    setQuickLinksOpen(false);
    setServicesOpen(false);
  };

  useEffect(() => {
    if (!menuOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    menuRef.current?.querySelector("a, button")?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  return (
    <header className="navbar">
      <a href="/" className="brand" onClick={closeMenus}>
        <span className="brand-mark">R</span>
        <span className="brand-text">
          <strong>RIHLA</strong>
          <small>GLOBAL LOGISTICS</small>
        </span>
      </a>

      <button
        ref={menuButtonRef}
        type="button"
        className="nav-menu-toggle"
        aria-label={menuOpen ? "Close navigation" : "Open navigation"}
        aria-expanded={menuOpen}
        aria-controls="primary-navigation"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span />
        <span />
        <span />
      </button>
      <nav ref={menuRef} id="primary-navigation" className={`nav-links${menuOpen ? " is-open" : ""}`} aria-label="Primary">
        <a href="/" onClick={closeMenus}>Home</a>
        <div className={`nav-services ${servicesOpen ? "expanded" : ""}`}>
          <a href="/services" onClick={closeMenus}>Our Services</a>
          <button
            type="button"
            className="nav-services-toggle"
            aria-label={servicesOpen ? "Hide service links" : "Show service links"}
            aria-expanded={servicesOpen}
            aria-controls="service-navigation"
            onClick={() => {
              setQuickLinksOpen(false);
              setServicesOpen((open) => !open);
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 10 6" focusable="false">
              <path d="m1 1 4 4 4-4" />
            </svg>
          </button>
          <ul id="service-navigation" className="nav-services-list" hidden={!servicesOpen}>
            <li><a href="/services" onClick={closeMenus}>All services</a></li>
            {services.map((service) => (
              <li key={service.slug}>
                <a href={`/services/${service.slug}`} onClick={closeMenus}>
                  {service.title}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className="quick-links-dropdown">
          <button
            type="button"
            className="quick-links-toggle"
            aria-label={quickLinksOpen ? "Close quick links" : "Open quick links"}
            aria-expanded={quickLinksOpen}
            aria-controls="quick-links-navigation"
            onClick={() => {
              setServicesOpen(false);
              setQuickLinksOpen((open) => !open);
            }}
          >
            <span className="plane-menu-icon" aria-hidden="true">
              <span>✈</span>
              <span>✈</span>
              <span>✈</span>
            </span>
          </button>
          <ul
            id="quick-links-navigation"
            className="quick-links-menu"
            hidden={!quickLinksOpen}
          >
            <li><a href="/#tracking" onClick={closeMenus}>Track Shipment</a></li>
            <li><a href="/about" onClick={closeMenus}>About Us</a></li>
            <li><a href="/contact" onClick={closeMenus}>Contact</a></li>
            <li><a href="/account" onClick={closeMenus}>Sign in</a></li>
            <li><a href="/account/book" onClick={closeMenus}>Ship with Rihla</a></li>
          </ul>
        </div>
      </nav>
      {menuOpen && <button type="button" className="nav-menu-backdrop" aria-label="Close navigation" onClick={closeMenus} />}
    </header>
  );
}

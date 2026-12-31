import { useEffect, useState, useMemo, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { reviews, categories } from "../content/reviews.js";
import ReviewCard from "../components/ReviewCard.jsx";
import SiteHeader from "../components/SiteHeader.jsx";
import SiteFooter from "../components/SiteFooter.jsx";
import "../company-pages.css";

const featuredReview = reviews[0]; // Jafar's review
const otherReviews = reviews.slice(1);

const stats = [
  { value: String(reviews.length), label: "Reviews Displayed", icon: "📝" },
  { value: (reviews.reduce((total, review) => total + review.rating, 0) / reviews.length).toFixed(1), label: "Average Rating", icon: "★" },
  { value: "Global", label: "Shipping Reach", icon: "🌍" }
];

const whyChoose = [
  {
    icon: "⚡",
    title: "Speed",
    description: "Efficient shipping and delivery coordination across all routes."
  },
  {
    icon: "🛡️",
    title: "Safety",
    description: "Careful handling of shipments throughout transit with real-time tracking."
  },
  {
    icon: "🌐",
    title: "Global Reach",
    description: "Connecting people and businesses across borders worldwide."
  },
  {
    icon: "🤝",
    title: "Support",
    description: "Clear communication and dedicated customer assistance at every step."
  }
];

export default function ReviewsPage() {
  const [activeCategory, setActiveCategory] = useState("all");
  const tabRefs = useRef([]);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    document.title = "Customer Reviews | RIHLA GLOBAL";
  }, []);

  const filteredReviews = useMemo(() => {
    if (activeCategory === "all") return otherReviews;
    return otherReviews.filter((r) => r.category === activeCategory);
  }, [activeCategory]);

  const selectCategoryFromKeyboard = (event, currentIndex) => {
    let nextIndex;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % categories.length;
    if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + categories.length) % categories.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = categories.length - 1;
    if (nextIndex === undefined) return;

    event.preventDefault();
    setActiveCategory(categories[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="site service-site company-page reviews-page">
      <SiteHeader />
      <main>
        {/* 01. Enhanced Hero */}
        <section className="company-hero reviews-page__hero">
          <div className="company-hero-inner">
            <div className="company-hero-copy">
              <div className="eyebrow light"><span /> CUSTOMER REVIEWS</div>
              <h1>What our customers <em>say about us.</em></h1>
              <p>
                Real stories from people and businesses who trust RIHLA with their
                shipments. Every review represents a journey we were proud to be part of.
              </p>
            </div>
            <div className="company-hero-visual" aria-hidden="true">
              <div className="company-hero-mark reviews-page__hero-stat">
                <strong>{reviews.length}</strong>
                <span>CUSTOMER REVIEWS</span>
              </div>
            </div>
          </div>
        </section>

        {/* 02. Satisfaction Stats */}
        <section className="reviews-page__stats" aria-label="Customer satisfaction metrics">
          <div className="company-container">
            <div className="reviews-page__stats-grid">
              {stats.map((stat, index) => (
                <motion.div
                  key={stat.label}
                  className="reviews-page__stat-card"
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
                  whileInView={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.5, delay: shouldReduceMotion ? 0 : index * 0.1 }}
                >
                  <span className="reviews-page__stat-icon" aria-hidden="true">{stat.icon}</span>
                  <div className="reviews-page__stat-value">{stat.value}</div>
                  <div className="reviews-page__stat-label">{stat.label}</div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* 03. Featured Testimonial */}
        <section className="reviews-page__featured" aria-labelledby="featured-heading">
          <div className="company-container">
            <div className="reviews-page__featured-grid">
              <div className="reviews-page__featured-content">
                <div className="eyebrow"><span /> FEATURED STORY</div>
                <h2 id="featured-heading">A customer experience that defines <em>our commitment.</em></h2>
              </div>
              <ReviewCard 
                review={featuredReview} 
                index={0} 
                variant="featured" 
                featured={true} 
              />
            </div>
          </div>
        </section>

        {/* 04. Filter Tabs */}
        <section className="reviews-page__filters" aria-label="Review category filters">
          <div className="company-container">
            <div className="reviews-page__filter-tabs" role="tablist">
              {categories.map((cat, index) => (
                <button
                  key={cat.id}
                  ref={(element) => { tabRefs.current[index] = element; }}
                  role="tab"
                  aria-selected={activeCategory === cat.id}
                  aria-controls="reviews-panel"
                  id={`tab-${cat.id}`}
                  tabIndex={activeCategory === cat.id ? 0 : -1}
                  className={`reviews-page__filter-tab ${activeCategory === cat.id ? "active" : ""}`}
                  onClick={() => setActiveCategory(cat.id)}
                  onKeyDown={(event) => selectCategoryFromKeyboard(event, index)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 05. Review Grid */}
        <section className="company-section reviews-page__list" aria-labelledby="reviews-heading">
          <div className="company-container">
            <div className="reviews-page__grid-header">
              <h2 id="reviews-heading" className="reviews-page__grid-title">
                {activeCategory === "all" ? "All Customer Reviews" : `${categories.find(c => c.id === activeCategory)?.label} Reviews`}
              </h2>
              <span className="reviews-page__grid-count" role="status" aria-live="polite">
                {filteredReviews.length} review{filteredReviews.length !== 1 ? "s" : ""}
              </span>
            </div>
            <div
              id="reviews-panel"
              className="reviews-page__grid"
              role="tabpanel"
              aria-labelledby={`tab-${activeCategory}`}
              tabIndex={0}
            >
              {filteredReviews.map((review, index) => (
                <ReviewCard
                  key={review.id}
                  review={review}
                  index={index}
                  variant="testimonial"
                />
              ))}
              {filteredReviews.length === 0 && (
                <div className="reviews-page__empty">
                  <p>No reviews in this category yet.</p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 06. Why Choose RIHLA */}
        <section className="reviews-page__why-choose" aria-labelledby="why-choose-heading">
          <div className="company-container">
            <div className="reviews-page__why-choose-header">
              <div className="eyebrow"><span /> WHY CHOOSE RIHLA</div>
              <h2 id="why-choose-heading">The reasons customers <em>trust us worldwide.</em></h2>
            </div>
            <div className="reviews-page__why-choose-grid">
              {whyChoose.map((item, index) => (
                <motion.article
                  key={item.title}
                  className="reviews-page__why-choose-card"
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 30 }}
                  whileInView={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.5, delay: shouldReduceMotion ? 0 : index * 0.1 }}
                >
                  <div className="reviews-page__why-choose-icon" aria-hidden="true">{item.icon}</div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* 07. Enhanced CTA */}
        <section className="company-closing reviews-page__cta">
          <div className="company-container">
            <div className="eyebrow light"><span /> READY TO SHIP?</div>
            <h2>Start your <em>own journey.</em></h2>
            <p>
              Join our satisfied customers. Book your shipment today and
              experience the RIHLA difference.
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
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
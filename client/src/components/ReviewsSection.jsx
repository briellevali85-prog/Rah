import { motion } from "framer-motion";
import { reviews } from "../content/reviews.js";
import ReviewCard from "./ReviewCard.jsx";
import "../company-pages.css";

export default function ReviewsSection() {
  const featuredReviews = reviews.slice(0, 2);

  return (
    <section className="reviews-section" id="reviews">
      <div className="company-container">
        <div className="company-section-heading">
          <div className="eyebrow"><span /> CUSTOMER STORIES</div>
          <h2>Trusted by <em>thousands worldwide.</em></h2>
          <p>Real experiences from individuals and businesses who ship with RIHLA.</p>
        </div>

        <div className="reviews-section__grid">
          {featuredReviews.map((review, index) => (
            <ReviewCard key={review.id} review={review} index={index} />
          ))}
        </div>

        <div className="reviews-section__cta">
          <motion.a
            href="/reviews"
            className="reviews-section__link"
            whileHover={{ x: 4 }}
            whileTap={{ scale: 0.98 }}
          >
            View All Reviews <span aria-hidden="true">→</span>
          </motion.a>
        </div>
      </div>
    </section>
  );
}
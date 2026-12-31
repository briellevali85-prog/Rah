import { motion, useReducedMotion } from "framer-motion";
import { getReviewImageUrl } from "../content/reviews.js";

const Star = ({ filled }) => (
  <span aria-hidden="true" style={{ color: filled ? "#C49A48" : "#E8E9ED", fontSize: "1rem" }}>
    ★
  </span>
);

const RatingStars = ({ rating = 5 }) => (
  <div className="review-card__rating" aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => <Star key={n} filled={n <= rating} />)}
  </div>
);

const CategoryBadge = ({ category }) => {
  const labels = {
    "fast-delivery": "Fast Delivery",
    "safe-handling": "Safe Handling",
    "customer-service": "Customer Service",
    "international": "International"
  };
  return (
    <span className="review-card__category-badge">
      {labels[category] || category}
    </span>
  );
};

const VerifiedBadge = ({ verified }) => (
  verified && (
    <span className="review-card__verified" aria-label="Verified review">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
        <polyline points="20 6 9 17 4 12" />
      </svg>
      Verified
    </span>
  )
);

const QuotationMark = () => (
  <span className="review-card__quotation" aria-hidden="true">
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M14 16c0-5.5 4.5-10 10-10s10 4.5 10 10-4.5 10-10 10" stroke="#C49A48" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.3"/>
      <path d="M34 16c0-5.5 4.5-10 10-10s10 4.5 10 10-4.5 10-10 10" stroke="#C49A48" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.3"/>
    </svg>
  </span>
);

export default function ReviewCard({ 
  review, 
  index = 0, 
  variant = "alternating",
  featured = false 
}) {
  const imageUrl = getReviewImageUrl(review, 400, 400);
  const shouldReduceMotion = useReducedMotion();
  const isEven = index % 2 === 0;
  const imageFirst = variant === "alternating" ? isEven : false;
  const isTestimonial = variant === "testimonial" || variant === "featured";

  const transitionDelay = index * 0.08;

  if (isTestimonial) {
    return (
      <motion.article
        className={`review-card review-card--testimonial ${featured ? "review-card--featured" : ""}`}
        initial={shouldReduceMotion ? false : { opacity: 0, y: 40 }}
        whileInView={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-100px" }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.6, ease: [0.25, 0.46, 0.45, 0.94], delay: shouldReduceMotion ? 0 : transitionDelay }}
        style={{ minHeight: "auto" }}
      >
        <QuotationMark />
        <div className="review-card__testimonial-content">
          <div className="review-card__header">
            <div className="review-card__author-info">
              <div className="review-card__avatar-wrapper">
                <img
                  src={imageUrl}
                  alt={review.useCustomerImage ? review.author : ""}
                  className="review-card__avatar"
                  loading="lazy"
                  width={80}
                  height={80}
                />
              </div>
              <div className="review-card__author-details">
                <RatingStars rating={review.rating} />
                <div className="review-card__author-meta">
                  <strong className="review-card__name">{review.author}</strong>
                  <div className="review-card__meta-row">
                    {review.location && <span className="review-card__location">{review.location}</span>}
                    {review.date && <time className="review-card__date" dateTime={review.date}>{new Date(review.date).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</time>}
                  </div>
                  <div className="review-card__badges">
                    <CategoryBadge category={review.category} />
                    <VerifiedBadge verified={review.verified} />
                  </div>
                </div>
              </div>
            </div>
          </div>
          <h3 className="review-card__title">{review.title}</h3>
          <p className="review-card__text">{review.content}</p>
        </div>
      </motion.article>
    );
  }

  // Original alternating layout for home page ReviewsSection
  return (
    <motion.article
      className={`review-card review-card--${imageFirst ? "image-first" : "image-last"}`}
      initial={shouldReduceMotion ? false : { opacity: 0, y: 40 }}
      whileInView={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.6, ease: [0.25, 0.46, 0.45, 0.94], delay: shouldReduceMotion ? 0 : transitionDelay }}
      style={{ minHeight: "auto" }}
    >
      <div className="review-card__grid">
        <div className="review-card__image-wrapper">
          <img
            src={imageUrl}
            alt={review.useCustomerImage ? `${review.author} - ${review.title}` : ""}
            className="review-card__image"
            loading="lazy"
            width={600}
            height={400}
          />
        </div>
        <div className="review-card__content">
          <div className="review-card__header">
            <h3 className="review-card__title">{review.title}</h3>
          </div>
          <p className="review-card__text">{review.content}</p>
          <footer className="review-card__footer">
            <div className="review-card__author">
              <strong className="review-card__name">{review.author}</strong>
              <span className="review-card__role">{review.role}</span>
              {review.location && (
                <span className="review-card__location">{review.location}</span>
              )}
            </div>
          </footer>
        </div>
      </div>
    </motion.article>
  );
}
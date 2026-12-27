export default function ServiceCard({ service }) {
  return (
    <article className="service-card">
      <a
        className="service-card-image-link"
        href={`/services/${service.slug}`}
        aria-label={`Learn about ${service.title}`}
      >
        <img
          src={service.image}
          alt={service.imageAlt}
          loading="lazy"
          width={service.imageWidth}
          height={service.imageHeight}
        />
      </a>
      <div className="service-card-content">
        <span>{service.category}</span>
        <h3>{service.title}</h3>
        <p>{service.summary}</p>
        <a href={`/services/${service.slug}`}>Explore service <span aria-hidden="true">→</span></a>
      </div>
    </article>
  );
}

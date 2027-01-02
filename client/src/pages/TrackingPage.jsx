import { useEffect, useState } from "react";
import TrackingMap from "../components/TrackingMap.jsx";
import HoldSupportAction from "../components/HoldSupportAction.jsx";
import WhatsAppContact from "../components/WhatsAppContact.jsx";
import "../customer-portal.css";

const EVENT_LABELS = {
  shipment_registered: "Shipment registered",
  pickup_completed: "Package picked up",
  origin_facility_arrival: "Arrived at origin facility",
  facility_processed: "Processed at facility",
  facility_departure: "Departed facility",
  transit_hub_arrival: "Arrived at transit hub",
  international_dispatch: "International dispatch",
  destination_country_arrival: "Arrived in destination country",
  customs_processing: "Customs clearance in progress",
  customs_released: "Released by customs",
  destination_facility_arrival: "Arrived at destination facility",
  delivery_preparation: "Preparing for delivery",
  out_for_delivery: "Out for delivery",
  delivery_attempted: "Delivery attempted",
  delivered: "Delivered to recipient",
  exception_placed: "Shipment exception recorded",
  exception_resolved: "Shipment exception resolved",
  return_initiated: "Return initiated",
  returned_to_sender: "Returned to sender"
};

const EVENT_ICONS = {
  shipment_registered: "◉",
  pickup_completed: "▣",
  origin_facility_arrival: "⌂",
  facility_processed: "⚙",
  facility_departure: "➜",
  transit_hub_arrival: "◇",
  international_dispatch: "✈",
  destination_country_arrival: "◎",
  customs_processing: "▤",
  customs_released: "✓",
  destination_facility_arrival: "⌂",
  delivery_preparation: "▣",
  out_for_delivery: "🚚",
  delivery_attempted: "!",
  delivered: "✓",
  exception_placed: "!",
  exception_resolved: "✓",
  return_initiated: "↶",
  returned_to_sender: "↶"
};

async function fetchShipment(trackingNumber) {
  const response = await fetch(
    `/api/shipments/track/${encodeURIComponent(trackingNumber)}`
  );
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Shipment not found.");
  }

  return data.shipment || data;
}

export default function TrackingPage() {
  const pathNumber = window.location.pathname
    .split("/")
    .filter(Boolean)
    .slice(1)
    .join("/");

  const queryNumber = new URLSearchParams(
    window.location.search
  ).get("number");

  const initialNumber = decodeURIComponent(
    pathNumber || queryNumber || ""
  );

  const [trackingNumber, setTrackingNumber] = useState(initialNumber);
  const [shipment, setShipment] = useState(null);
  const [loading, setLoading] = useState(Boolean(initialNumber));
  const [error, setError] = useState("");

  const searchShipment = async (number) => {
    const cleanNumber = number.trim().toUpperCase();

    if (!cleanNumber) {
      setError("Enter your RIHLA tracking number.");
      return;
    }

    setLoading(true);
    setError("");
    setShipment(null);

    try {
      setShipment(await fetchShipment(cleanNumber));
      setTrackingNumber(cleanNumber);

      window.history.replaceState(
        {},
        "",
        `/track/${encodeURIComponent(cleanNumber)}`
      );
    } catch (err) {
      setError(err.message || "Unable to retrieve shipment.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!initialNumber) return undefined;
    let active = true;

    const loadInitialShipment = async () => {
      try {
        const cleanNumber = initialNumber.trim().toUpperCase();
        const result = await fetchShipment(cleanNumber);
        if (!active) return;
        setShipment(result);
        setTrackingNumber(cleanNumber);
        window.history.replaceState(
          {},
          "",
          `/track/${encodeURIComponent(cleanNumber)}`
        );
      } catch (err) {
        if (active) setError(err.message || "Unable to retrieve shipment.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadInitialShipment();
    return () => {
      active = false;
    };
  }, [initialNumber]);

  const formatStatus = (value = "") =>
    value.replaceAll("_", " ").replace(/\b\w/g, (letter) =>
      letter.toUpperCase()
    );

  const formatDate = (value) => {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleDateString(undefined, {
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  };

  const formatTime = (value) => {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  const getEventTitle = (event) => {
    if (event.title?.trim()) return event.title;

    if (event.eventCode && EVENT_LABELS[event.eventCode]) {
      return EVENT_LABELS[event.eventCode];
    }

    return formatStatus(event.status || "Shipment update");
  };

  const getEventIcon = (event) => {
    return EVENT_ICONS[event.eventCode] || "●";
  };

  const getSortedEvents = () => {
    return [...(shipment?.trackingHistory || [])].sort(
      (a, b) =>
        new Date(a.timestamp || 0).getTime() -
        new Date(b.timestamp || 0).getTime()
    );
  };

  const sortedEvents = getSortedEvents();
  const latestEvent = sortedEvents[sortedEvents.length - 1];
  const journey = shipment?.journey || null;

  const isDelivered =
    shipment?.trackingHistory?.some((event) => event.eventCode === "delivered") ||
    shipment?.status?.toLowerCase() === "delivered";
  const isOnHold = Boolean(shipment?.onHold);
  const mapData = shipment?.map || null;
  const routeStops = journey?.stops || mapData?.route?.stops || [];
  const latestJourneyUpdate = journey?.lastUpdate || latestEvent;
  const routeStopBySequence = new Map(routeStops.map((stop) => [stop.sequence, stop]));

  return (
    <main className="rihla-tracking-page">
      <header className="customer-booking-header">
        <a href="/" className="customer-brand">
          <span className="customer-brand-mark">R</span>
          <span>
            RIHLA <small>GLOBAL</small>
          </span>
        </a>

        <a href="/account" className="customer-back-link">
          My account
        </a>
      </header>

      <section className="tracking-hero">
        <span className="customer-eyebrow">
          RIHLA SHIPMENT TRACKING
        </span>

        <h1>Every journey, accounted for.</h1>

        <p>
          Follow your shipment's recorded journey, from collection
          to its final destination.
        </p>

        <form
          className="tracking-search"
          onSubmit={(event) => {
            event.preventDefault();
            searchShipment(trackingNumber);
          }}
        >
          <input
            value={trackingNumber}
            onChange={(event) => setTrackingNumber(event.target.value)}
            placeholder="Enter RIHLA tracking number"
            aria-label="Tracking number"
          />

          <button type="submit" disabled={loading}>
            {loading ? "Searching..." : "Track shipment"}
          </button>
        </form>

        {error && (
          <div className="tracking-error" role="alert">
            {error}
          </div>
        )}
      </section>

      {shipment && (
        <section className="tracking-result">
          {/* SHIPMENT OVERVIEW */}

          <div className="tracking-result-heading">
            <div>
              <span className="customer-eyebrow">
                SHIPMENT OVERVIEW
              </span>

              <h2>{shipment.trackingNumber}</h2>
            </div>

            <WhatsAppContact
              className="customer-secondary-button tracking-whatsapp-link"
              label="Ask about this shipment on WhatsApp"
              message={`Hello RIHLA Global, I need assistance with shipment ${shipment.trackingNumber}.`}
            />

            <span className={`tracking-status ${isOnHold ? "is-on-hold" : ""}`}>
              {formatStatus(shipment.status)}
            </span>
          </div>

          {/* CURRENT SHIPMENT UPDATE */}

          {latestJourneyUpdate && (
            <div className="tracking-current-update">
              <div className="tracking-current-icon">
                {getEventIcon(latestJourneyUpdate)}
              </div>

              <div>
                <span className="tracking-current-label">
                  LATEST RECORDED UPDATE
                </span>

                <h3>{getEventTitle(latestJourneyUpdate)}</h3>

                <p>{latestJourneyUpdate.description}</p>

                {latestJourneyUpdate.location && (
                  <span className="tracking-current-location">
                    {latestJourneyUpdate.location}
                  </span>
                )}

                <small>
                  {formatDate(latestJourneyUpdate.timestamp)}
                  {latestJourneyUpdate.timestamp && " · "}
                  {formatTime(latestJourneyUpdate.timestamp)}
                </small>
              </div>
            </div>
          )}

          {/* ROUTE */}

          <div className="tracking-route">
            <div>
              <span>ORIGIN</span>

              <strong>
                {shipment.origin?.city || "Origin pending"}
              </strong>

              <small>
                {shipment.origin?.country || ""}
              </small>
            </div>

            <div className="tracking-route-line">
              <span>✦</span>
            </div>

            <div>
              <span>DESTINATION</span>

              <strong>
                {shipment.destination?.city || "Destination pending"}
              </strong>

              <small>
                {shipment.destination?.country || ""}
              </small>
            </div>
          </div>

          {/* DISTRICT-SAFE GEOAPIFY MAP */}

          {mapData && (
            <div className="tracking-map">
              <div className="tracking-map-heading">
                <div>
                  <span className="customer-eyebrow">
                    {routeStops.length ? "SHIPMENT JOURNEY" : "DISTRICT-LEVEL ROUTE OVERVIEW"}
                  </span>
                  <h3>
                    {mapData.current?.district || "Recorded route"}
                  </h3>
                </div>
                <span>
                  {routeStops.length ? "Confirmed route" : "District-level view"}
                </span>
              </div>

              <TrackingMap mapData={mapData} />

              {routeStops.length > 0 && (
                <ol className="tracking-route-stops" aria-label="Confirmed shipment route">
                  {routeStops.map((stop) => {
                    const isLatest = journey?.currentStop?.sequence === stop.sequence
                      || (!journey?.currentStop && journey?.lastConfirmedLocation?.sequence === stop.sequence);
                    return (
                    <li key={`${stop.sequence}-${stop.code}`} className={`tracking-route-stop is-${stop.status}${isLatest ? " is-latest" : ""}`}>
                      <span className="tracking-route-stop-number">{stop.sequence}</span>
                      <div className="tracking-route-stop-content">
                        <div className="tracking-route-stop-heading">
                          <div>
                            <strong>{stop.name}</strong>
                            <span>{stop.city}{stop.state ? `, ${stop.state}` : ""}, {stop.country}</span>
                          </div>
                          <div className="tracking-route-stop-badges">
                            {isLatest && <b className="tracking-route-stop-latest">Latest</b>}
                            <b className={`tracking-route-stop-status is-${stop.status}`}>
                              {formatStatus(stop.status || "upcoming")}
                            </b>
                          </div>
                        </div>
                        <p className="tracking-route-stop-meta">
                          {stop.transportMode ? formatStatus(stop.transportMode) : "Route stop"}
                          {stop.customs ? ` · ${formatStatus(stop.customs)} customs` : ""}
                        </p>
                        {stop.events?.length > 0 && (
                          <ul className="tracking-route-stop-events">
                            {stop.events.map((event) => (
                              <li key={event.id || `${stop.sequence}-${event.timestamp}`}>
                                <span className="tracking-route-stop-event-icon" aria-hidden="true">{getEventIcon(event)}</span>
                                <div>
                                  <strong>{event.title}</strong>
                                  <span>{event.description}</span>
                                  <small>{formatDate(event.timestamp)} · {formatTime(event.timestamp)}</small>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                        {isOnHold && isLatest && shipment.activeHold && (
                          <div className="tracking-hold-event">
                            <strong>Shipment on hold at this location</strong>
                            <span>{shipment.activeHold.description}</span>
                            {shipment.activeHold.requiredAction && <small>{shipment.activeHold.requiredAction}</small>}
                            <time>{formatDate(shipment.activeHold.placedAt)} · {formatTime(shipment.activeHold.placedAt)}</time>
                            <HoldSupportAction trackingNumber={shipment.trackingNumber} activeHold={shipment.activeHold} />
                          </div>
                        )}
                        {stop.status === "upcoming" && stop.events?.length === 0 && (
                          <p className="tracking-route-stop-upcoming">Upcoming location</p>
                        )}
                      </div>
                    </li>
                    );
                  })}
                </ol>
              )}

              <div className="tracking-map-footer">
                <div>
                  <small>CURRENT JOURNEY LOCATION</small>
                  <strong>
                    {journey?.currentStop?.name || journey?.lastConfirmedLocation?.name || journey?.nextExpectedLocation?.name || "Route awaiting progress"}
                  </strong>
                </div>
                {journey?.nextExpectedLocation && (
                  <p>
                    Next expected: {journey.nextExpectedLocation.name}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* SHIPPING INFORMATION */}

          <div className="tracking-info-grid">
            <div>
              <span>Shipping service</span>
              <strong>{formatStatus(shipment.service)}</strong>
            </div>

            <div>
              <span>Estimated delivery</span>

              <strong>
                {shipment.estimatedDelivery
                  ? formatDate(shipment.estimatedDelivery)
                  : "To be confirmed"}
              </strong>
            </div>
          </div>

          {/* COMPLETE TRACKING TIMELINE */}

          {!journey && (
          <div className="tracking-history">
            <div className="tracking-history-heading">
              <div>
                <span className="customer-eyebrow">
                  SHIPMENT JOURNEY
                </span>

                <h3>Tracking history</h3>
              </div>

              <span className="tracking-event-count">
                {sortedEvents.length}{" "}
                {sortedEvents.length === 1 ? "update" : "updates"}
              </span>
            </div>

            {sortedEvents.length > 0 ? (
              <div className="tracking-timeline">
                {sortedEvents.map((event, index) => {
                  const isLatest = index === sortedEvents.length - 1;
                  const eventTitle = getEventTitle(event);
                  const routeStop = routeStopBySequence.get(event.routeStopSequence);

                  return (
                    <article
                      className={`tracking-timeline-event ${
                        isLatest ? "is-latest" : "is-completed"
                      }`}
                      key={`${event.timestamp}-${index}`}
                    >
                      <div className="tracking-timeline-marker">
                        <span>
                          {getEventIcon(event)}
                        </span>
                      </div>

                      <div className="tracking-timeline-content">
                        <div className="tracking-event-heading">
                          <h4>{eventTitle}</h4>

                          {isLatest && (
                            <span className="tracking-latest-tag">
                              Latest
                            </span>
                          )}
                        </div>

                        <p>{event.description}</p>

                        {routeStop && (
                          <div className="tracking-event-route-stop">
                            <strong>Stop {routeStop.sequence}: {routeStop.name}</strong>
                            <span>{routeStop.city}{routeStop.state ? `, ${routeStop.state}` : ""}, {routeStop.country}</span>
                            <small>Route status: {formatStatus(routeStop.status)}</small>
                          </div>
                        )}

                        {event.location && (
                          <div className="tracking-event-location">
                            <span>⌖</span>
                            {event.location}
                          </div>
                        )}

                        <div className="tracking-event-datetime">
                          <span>{formatDate(event.timestamp)}</span>
                          <span>{formatTime(event.timestamp)}</span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p>
                No tracking events have been recorded yet.
              </p>
            )}
          </div>
          )}

          {/* DELIVERY COMPLETION */}

          {isDelivered && (
            <div className="tracking-delivered-notice">
              <strong>Shipment delivered</strong>

              <p>
                This shipment has been marked as delivered.
                Thank you for choosing RIHLA Global.
              </p>
            </div>
          )}
        </section>
      )}

      <footer className="customer-footer">
        <span>RIHLA GLOBAL</span>
        <span>Moving what matters.</span>
      </footer>
    </main>
  );
}
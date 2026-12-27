import TrackingMap from "./TrackingMap.jsx";
import HoldSupportAction from "./HoldSupportAction.jsx";

const formatStatus = (value = "") => value
  .replaceAll("_", " ")
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

const formatDate = (value) => {
  if (!value) return "To be confirmed";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "To be confirmed" : date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const formatDateTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
};

export default function ShipmentTrackingView({ shipment, compact = false }) {
  const journey = shipment?.journey;
  const stops = journey?.stops || shipment?.map?.route?.stops || [];
  const latest = journey?.lastUpdate;
  const currentLocation = journey?.currentStop?.name
    || journey?.lastConfirmedLocation?.name
    || "No confirmed location yet";

  return (
    <div className={`account-tracking-view${compact ? " is-compact" : ""}`}>
      <div className="account-tracking-summary">
        <div>
          <span className="account-kicker">CURRENT STATUS</span>
          <strong>{formatStatus(shipment.status)}</strong>
          <small>{currentLocation}</small>
        </div>
        <div>
          <span className="account-kicker">ESTIMATED DELIVERY</span>
          <strong>{formatDate(shipment.estimatedDelivery)}</strong>
          <small>{shipment.estimatedDelivery ? "Recorded by RIHLA operations" : "Awaiting a confirmed estimate"}</small>
        </div>
        {latest && (
          <div className="account-tracking-latest">
            <span className="account-kicker">LATEST UPDATE</span>
            <strong>{latest.title || formatStatus(latest.eventCode)}</strong>
            <small>{formatDateTime(latest.timestamp)}</small>
          </div>
        )}
      </div>

      {shipment.map && (
        <section className="account-map-card">
          <div className="account-map-heading">
            <div>
              <span className="account-kicker">{stops.length ? "CONFIRMED SHIPMENT ROUTE" : "DISTRICT-LEVEL ROUTE"}</span>
              <h3>{currentLocation}</h3>
            </div>
            <span>Route v{journey?.routeVersion || 1} · {stops.length} {stops.length === 1 ? "location" : "locations"}</span>
          </div>
          <TrackingMap mapData={shipment.map} />
        </section>
      )}

      {stops.length > 0 && (
        <section className="account-route-timeline">
          <div className="account-section-title">
            <div>
              <span className="account-kicker">UNIFIED ROUTE TIMELINE</span>
              <h3>Journey by confirmed location</h3>
            </div>
            <span>{stops.filter((stop) => ["departed", "completed"].includes(stop.status)).length}/{stops.length} completed</span>
          </div>
          <ol className="account-stop-list">
            {stops.map((stop) => {
              const isLatest = journey?.currentStop?.sequence === stop.sequence
                || (!journey?.currentStop && journey?.lastConfirmedLocation?.sequence === stop.sequence);
              return (
                <li key={`${stop.routePlanId || shipment.journey?.routePlanId}-${stop.locationId || stop.code}-${stop.sequence}`} className={`account-stop is-${stop.status}${isLatest ? " is-latest" : ""}`}>
                  <span className="account-stop-number">{stop.sequence}</span>
                  <div>
                    <div className="account-stop-heading">
                      <div>
                        <strong>{stop.name}</strong>
                        <span>{[stop.city, stop.state, stop.country].filter(Boolean).join(", ")}</span>
                      </div>
                      <span className={`account-stop-status is-${stop.status}`}>{formatStatus(stop.status)}</span>
                    </div>
                    <p>
                      {stop.transportMode ? formatStatus(stop.transportMode) : "Route location"}
                      {stop.customs ? ` · ${formatStatus(stop.customs)} customs` : ""}
                    </p>
                    {stop.customsStatus && <small>Customs: {formatStatus(stop.customsStatus)}</small>}
                    {stop.arrivalAt && <small>Arrived {formatDateTime(stop.arrivalAt)}</small>}
                    {stop.departureAt && <small>Departed {formatDateTime(stop.departureAt)}</small>}
                    {shipment.status === "on_hold" && isLatest && shipment.activeHold && (
                      <div className="account-hold-event">
                        <strong>Shipment on hold at this location</strong>
                        <span>{shipment.activeHold.description}</span>
                        {shipment.activeHold.requiredAction && <small>{shipment.activeHold.requiredAction}</small>}
                        <time>{formatDateTime(shipment.activeHold.placedAt)}</time>
                        <div className="account-hold-actions">
                          <HoldSupportAction trackingNumber={shipment.trackingNumber} activeHold={shipment.activeHold} />
                          <p>Need help with this hold? Contact RIHLA Support about this location.</p>
                        </div>
                      </div>
                    )}
                    {stop.events?.length > 0 && (
                      <ul className="account-stop-events">
                        {stop.events.map((event) => (
                          <li key={event.id || `${event.eventCode}-${event.timestamp}`}>
                            <strong>{event.title || formatStatus(event.eventCode)}</strong>
                            <span>{event.description}</span>
                            <time>{formatDateTime(event.timestamp)}</time>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}

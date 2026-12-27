import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

const apiKey = import.meta.env.VITE_GEOAPIFY_API_KEY;

const safePoint = (location) => {
  const { lat, lng } = location?.coordinates || {};
  return Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
    ? [lat, lng]
    : null;
};

const placeName = (location) =>
  [location?.district, location?.city, location?.country].filter(Boolean).join(", ");
const fromStopSequence = (stop) => stop.sequence || Number(stop.letter) || 0;

// Use the saved coordinates, or look up the district or city if there are none.
const findPoint = async (location, signal) => {
  const saved = safePoint(location);
  const text = placeName(location);
  if (saved || !text || !apiKey) return saved;
  const query = new URLSearchParams({ text, limit: "1", apiKey });
  const response = await fetch(`https://api.geoapify.com/v1/geocode/search?${query}`, { signal });
  if (!response.ok) return null;
  const [lng, lat] = (await response.json()).features?.[0]?.geometry?.coordinates || [];
  return safePoint({ coordinates: { lat, lng } });
};

const statusColors = {
  planned: "#6b7280",
  in_transit: "#c49a48",
  processing: "#b7791f",
  reached: "#2675a8",
  completed: "#237a57",
  exception: "#b42318",
  skipped: "#98a2b3",
  arrived: "#2675a8",
  ready_for_dispatch: "#c49a48",
  dispatched: "#c49a48",
  delayed: "#b7791f",
  on_hold: "#b42318",
  cancelled: "#b42318",
};

const pinIcon = (letter, label, status = "planned") => {
  const element = document.createElement("div");
  element.className = "tracking-map-marker";
  element.setAttribute("role", "img");
  element.setAttribute("aria-label", `${label}: district-level location`);
  element.textContent = letter;
  element.style.cssText =
    "width:30px;height:30px;box-sizing:border-box;border-radius:50%;border:2px solid #fff;" +
    `background:${statusColors[status] || statusColors.planned};color:#fff;font:bold 14px/26px sans-serif;text-align:center;` +
    "box-shadow:0 2px 6px rgba(0,0,0,.4)";
  return L.divIcon({ className: "custom-div-icon", html: element, iconSize: [30, 30], iconAnchor: [15, 15] });
};

// showDiagnostics: set only on operations screens. Customers see no setup or error messages.
export default function TrackingMap({ mapData, showDiagnostics = false }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    if (!containerRef.current) return undefined;
    const map = L.map(containerRef.current, { center: [20, 0], zoom: 2 });
    const tileUrl = apiKey
      ? `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${apiKey}`
      : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
    L.tileLayer(tileUrl, {
      attribution: apiKey
        ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://www.geoapify.com/">Geoapify</a>'
        : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 18,
    }).addTo(map);
    mapRef.current = map;
    setMapReady(true);
    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return undefined;
    const controller = new AbortController();
    const markers = L.layerGroup().addTo(map);
    // Show the hub route when there is one, otherwise just origin and destination.
    const confirmedRoute = mapData?.journey || mapData?.route;
    const hasRoute = confirmedRoute?.stops?.length > 0 || mapData?.stops?.length > 0;
    const stops = hasRoute
      ? (confirmedRoute?.stops || mapData.stops).map((hub, index) => ({
          letter: String(index + 1),
          label: `Stop ${index + 1}${hub.customs ? ` (${hub.customs} customs)` : ""}`,
          location: { ...hub, district: hub.name },
          lookup: { coordinates: hub.coordinates },
          reached: hub.reached,
          status: hub.status || (hub.reached ? "completed" : "planned"),
          sequence: hub.sequence || index + 1,
        }))
      : [
          { letter: "O", label: "Origin", location: mapData?.origin },
          { letter: "D", label: "Destination", location: mapData?.destination },
        ];

    Promise.all(stops.map(async (stop) => ({
      ...stop,
      point: await findPoint(stop.lookup || stop.location, controller.signal).catch(() => null),
    }))).then((results) => {
      if (controller.signal.aborted) return;
      const placed = results.filter((stop) => stop.point);
      // Planned legs are dashed; legs already travelled are solid.
      if (hasRoute) {
        results.slice(1).forEach((stop, index) => {
          const from = results[index].point;
          if (!from || !stop.point) return;
          const segment = confirmedRoute?.segments?.find((item) =>
            item.fromSequence === fromStopSequence(results[index])
            && item.toSequence === stop.sequence
          );
          const segmentStatus = segment?.status || (stop.reached ? "completed" : "planned");
          L.polyline([from, stop.point], {
            color: statusColors[segmentStatus] || "#183047",
            weight: segmentStatus === "completed" ? 4 : 3,
            dashArray: ["planned"].includes(segmentStatus) ? "6 8" : null,
          }).addTo(markers);
        });
      }

      placed.forEach(({ letter, label, location, point, status }) => {
        const popup = document.createElement("span");
        popup.textContent = `${label}: ${placeName(location)} — ${String(status).replaceAll("_", " ")}`;
        L.marker(point, { icon: pinIcon(letter, label, status) }).bindPopup(popup).addTo(markers);
      });

      map.invalidateSize();
      if (placed.length === 1) {
        map.setView(placed[0].point, 9);
      } else if (placed.length > 1) {
        map.fitBounds(placed.map((stop) => stop.point), { padding: [72, 72], maxZoom: 9, animate: false });
      }

      const missing = results.filter((stop) => !stop.point).map((stop) => stop.label);
      setProblem(missing.length ? `No map location found for: ${missing.join(", ")}.` : "");
    });

    return () => {
      controller.abort();
      markers.remove();
    };
  }, [mapData, mapReady]);

  return (
    <>
      <div className="tracking-map-canvas" style={{ minHeight: 320 }} ref={containerRef} aria-label="Interactive district-level route map" />
      {showDiagnostics && problem && (
        <div className="tracking-map-unavailable" role="status">{problem}</div>
      )}
    </>
  );
}
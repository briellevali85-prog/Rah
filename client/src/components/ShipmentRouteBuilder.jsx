import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { authFetch } from "../utils/authClient.js";

const operationsFetch = (url, options = {}) => authFetch(url, options, "operations");
import HubSelector from "./HubSelector.jsx";
import LocationCatalogue from "./LocationCatalogue.jsx";

const stopDefaults = (hub, index, length) => ({
  location: hub?._id || "",
  locationCode: hub?.code || "",
  stopType: index === 0 ? "origin" : index === length - 1 ? "destination" : "transit",
  transportMode: "multimodal",
  estimatedArrival: "",
  estimatedDeparture: "",
  customsRequired: false,
  customsProcess: null,
  operationalNotes: "",
});

export default function ShipmentRouteBuilder({ shipment, authHeaders, isAdmin, onClose, onSaved }) {
  const [hubs, setHubs] = useState([]);
  const [stops, setStops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [existingPlanId, setExistingPlanId] = useState(null);
  const [planStatus, setPlanStatus] = useState("draft");
  const [activePlanId, setActivePlanId] = useState(null);
  const [creatingVersion, setCreatingVersion] = useState(false);
  const [changeReason, setChangeReason] = useState("");
  const [templates, setTemplates] = useState([]);
  const [routeHistory, setRouteHistory] = useState([]);
  const mapRef = useRef(null);
  const mapElementRef = useRef(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [hubResponse, planResponse, templateResponse, historyResponse] = await Promise.all([
          operationsFetch("/api/hubs?eligible=true&all=true", { headers: authHeaders() }),
          operationsFetch(`/api/route-plans/shipment/${shipment._id}`, { headers: authHeaders() }),
          operationsFetch("/api/route-templates", { headers: authHeaders() }),
          operationsFetch(`/api/route-plans/shipment/${shipment._id}/history`, { headers: authHeaders() }),
        ]);
        const hubData = await hubResponse.json();
        if (!hubResponse.ok) throw new Error(hubData.message || "Unable to load locations.");
        if (!active) return;
        setHubs(hubData.hubs || []);

        if (planResponse.ok) {
          const planData = await planResponse.json();
          setExistingPlanId(planData.routePlan?._id || null);
          setActivePlanId(planData.routePlan?._id || null);
          setPlanStatus(planData.routePlan?.status || "draft");
          setStops((planData.routePlan?.stops || []).map((stop, index, list) => ({
            ...stopDefaults(null, index, list.length),
            ...stop,
            location: stop.location?._id || stop.location || "",
          })));
        } else {
          setStops([stopDefaults(null, 0, 2), stopDefaults(null, 1, 2)]);
        }
        if (templateResponse.ok) {
          const templateData = await templateResponse.json();
          setTemplates(templateData.templates || []);
        }
        if (historyResponse.ok) {
          const historyData = await historyResponse.json();
          setRouteHistory(historyData.routes || []);
        }
      } catch (error) {
        if (active) setMessage(error.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [authHeaders, shipment._id]);

  const selectedHubs = useMemo(
    () => stops.map((stop) => hubs.find((hub) => hub._id === stop.location)).filter(Boolean),
    [hubs, stops]
  );
  const confirmed = ["confirmed", "in_progress", "completed"].includes(planStatus);
  const controlsLocked = confirmed && !creatingVersion;
  const selectedLocationIds = useMemo(
    () => stops.map((stop) => stop.location).filter(Boolean),
    [stops]
  );

  const addLocationToRoute = useCallback((hub) => {
    if (controlsLocked || selectedLocationIds.includes(hub._id)) return;
    setStops((current) => {
      const next = [...current];
      const emptyIndex = next.findIndex((stop) => !stop.location);
      if (emptyIndex !== -1) {
        next[emptyIndex] = {
          ...next[emptyIndex],
          location: hub._id,
          locationCode: hub.code,
        };
      } else {
        next.splice(Math.max(1, next.length - 1), 0,
          stopDefaults(hub, next.length - 1, next.length + 1)
        );
      }
      return next.map((stop, index) => ({
        ...stop,
        stopType: index === 0
          ? "origin"
          : index === next.length - 1
            ? "destination"
            : stop.stopType === "origin" || stop.stopType === "destination"
              ? "transit"
              : stop.stopType,
      }));
    });
  }, [controlsLocked, selectedLocationIds]);

  const applyTemplate = (templateId) => {
    const template = templates.find((item) => item._id === templateId);
    if (!template) return;
    setStops(template.stops.map((stop) => ({
      ...stopDefaults(null, stop.sequence - 1, template.stops.length),
      ...stop,
      location: stop.location?._id || stop.location,
    })));
    setMessage(`Template "${template.name}" applied. Review and edit before saving.`);
  };

  const saveTemplate = async () => {
    if (!isAdmin) return;
    const name = window.prompt("Name this route template");
    if (!name?.trim()) return;
    const response = await operationsFetch("/api/route-templates", {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ name, description: "Saved from the manual shipment route builder.", stops }),
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.message || "Unable to save route template.");
      return;
    }
    setTemplates((current) => [data.template, ...current]);
    setMessage(`Template "${data.template.name}" saved.`);
  };

  useEffect(() => {
    let active = true;
    let leaflet;
    let layer;
    import("leaflet").then((module) => {
      if (!active || !mapElementRef.current) return;
      leaflet = module.default;
      if (mapRef.current) mapRef.current.remove();
      const map = leaflet.map(mapElementRef.current).setView([20, 20], 2);
      mapRef.current = map;
      const geoapifyKey = import.meta.env.VITE_GEOAPIFY_API_KEY;
      leaflet.tileLayer(
        geoapifyKey
          ? `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${geoapifyKey}`
          : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution: geoapifyKey
            ? '&copy; OpenStreetMap contributors &copy; Geoapify'
            : "&copy; OpenStreetMap contributors",
          maxZoom: 18,
        }
      ).addTo(map);

      layer = leaflet.layerGroup().addTo(map);
      const points = selectedHubs
        .map((hub) => [hub.coordinates?.lat, hub.coordinates?.lng])
        .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
      const selectedIds = new Set(selectedHubs.map((hub) => hub._id));
      hubs.forEach((hub) => {
        const point = [hub.coordinates?.lat, hub.coordinates?.lng];
        if (!point.every(Number.isFinite)) return;
        const selectedIndex = selectedLocationIds.indexOf(hub._id);
        const marker = leaflet.circleMarker(point, {
          radius: selectedIds.has(hub._id) ? 9 : 5,
          color: selectedIds.has(hub._id) ? "#071a31" : "#6b7280",
          fillColor: selectedIds.has(hub._id) ? "#c6a15b" : "#ffffff",
          fillOpacity: 1,
          weight: selectedIds.has(hub._id) ? 3 : 1,
        });
        const popup = document.createElement("div");
        popup.innerHTML = `
          <strong></strong>
          <p></p>
          <small></small>
          <button type="button"></button>
        `;
        popup.querySelector("strong").textContent = hub.name;
        popup.querySelector("p").textContent = [hub.city, hub.state, hub.country].filter(Boolean).join(", ");
        popup.querySelector("small").textContent = `${String(hub.locationCategory || hub.role || "location").replaceAll("_", " ")} · ${hub.code}`;
        const action = popup.querySelector("button");
        action.textContent = selectedIndex >= 0 ? `Selected as stop ${selectedIndex + 1}` : "Add to route";
        action.disabled = controlsLocked || selectedIndex >= 0;
        action.addEventListener("click", () => {
          addLocationToRoute(hub);
          map.closePopup();
        });
        marker.bindPopup(popup);
        marker.bindTooltip(
          `${hub.name}<br>${[hub.city, hub.state, hub.country].filter(Boolean).join(", ")}`,
          { direction: "top", opacity: 0.9 }
        );
        marker.addTo(layer);
      });
      if (points.length > 1) leaflet.polyline(points, { color: "#c6a15b", weight: 3 }).addTo(layer);
      if (points.length) map.fitBounds(points, { padding: [30, 30], maxZoom: 7 });
    });
    return () => {
      active = false;
      layer?.clearLayers();
    };
  }, [addLocationToRoute, selectedHubs, hubs, controlsLocked, selectedLocationIds]);

  const updateStop = (index, patch) => {
    setStops((current) => current.map((stop, stopIndex) =>
      stopIndex === index ? { ...stop, ...patch } : stop
    ));
  };

  const addStop = () => {
    setStops((current) => {
      const next = [...current];
      next.splice(Math.max(1, next.length - 1), 0, stopDefaults(null, next.length - 1, next.length + 1));
      return next.map((stop, index) => ({
        ...stop,
        stopType: index === 0 ? "origin" : index === next.length - 1 ? "destination" : stop.stopType === "origin" ? "transit" : stop.stopType,
      }));
    });
  };

  const moveStop = (index, direction) => {
    const target = index + direction;
    if (index === 0 || index === stops.length - 1 || target <= 0 || target >= stops.length - 1) return;
    setStops((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const removeStop = (index) => {
    if (index === 0 || index === stops.length - 1) return;
    setStops((current) => current.filter((_, stopIndex) => stopIndex !== index));
  };

  const submitRoute = async (confirm = false) => {
    setSaving(true);
    setMessage("");
    try {
      const createNewVersion = confirmed && creatingVersion;
      const payload = {
        shipmentId: shipment._id,
        stops,
        ...(createNewVersion && { baseRouteId: activePlanId, changeReason }),
      };
      const endpoint = existingPlanId && !createNewVersion
        ? `/api/route-plans/${existingPlanId}`
        : "/api/route-plans";
      const response = await operationsFetch(endpoint, {
        method: existingPlanId && !createNewVersion ? "PATCH" : "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to save route.");
      const routePlanId = data.routePlan._id;
      setExistingPlanId(routePlanId);
      setActivePlanId(routePlanId);

      if (confirm) {
        const confirmResponse = await operationsFetch(`/api/route-plans/${routePlanId}/confirm`, {
          method: "POST",
          headers: authHeaders(),
        });
        const confirmData = await confirmResponse.json();
        if (!confirmResponse.ok) throw new Error(confirmData.message || "Unable to confirm route.");
        setPlanStatus(confirmData.routePlan.status);
        setCreatingVersion(false);
      } else {
        setPlanStatus(data.routePlan.status);
      }
      await onSaved?.();
      setMessage(confirm ? "Route confirmed successfully." : "Route draft saved.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ops-route-builder-backdrop">
      <section className="ops-route-builder" aria-label="Manual shipment route builder">
        <header className="ops-route-builder__header">
          <div>
            <span className="ops-eyebrow">MANUAL ROUTE BUILDER</span>
            <h2>{shipment.trackingNumber}</h2>
          </div>
          <button type="button" className="ops-close-button" onClick={onClose} aria-label="Close route builder">×</button>
        </header>
        <div className="ops-route-builder__layout">
          <div className="ops-route-builder__panel">
            <LocationCatalogue
              hubs={hubs}
              selectedIds={selectedLocationIds}
              onAdd={addLocationToRoute}
              disabled={controlsLocked || loading}
            />
            <div className="ops-route-builder__intro">
              <h3>Route sequence</h3>
              <p>Operators choose every location. RIHLA does not automatically assign this route.</p>
            </div>
            {templates.length > 0 && (
              <label className="ops-route-template-select">
                Route template
                <select defaultValue="" disabled={controlsLocked} onChange={(event) => applyTemplate(event.target.value)}>
                  <option value="">Choose an editable template</option>
                  {templates.map((template) => <option value={template._id} key={template._id}>{template.name}</option>)}
                </select>
              </label>
            )}
            {confirmed && !creatingVersion && (
              <button type="button" className="ops-route-add-stop" onClick={() => setCreatingVersion(true)}>
                Create new route version
              </button>
            )}
            {creatingVersion && (
              <label className="ops-route-change-reason">
                Route change reason *
                <textarea minLength={5} required value={changeReason} onChange={(event) => setChangeReason(event.target.value)} rows={2} />
              </label>
            )}
            {routeHistory.length > 0 && (
              <section className="ops-route-history">
                <h3>Route versions</h3>
                {routeHistory.map((route, index) => (
                  <div key={route._id}>
                    <strong>Version {route.version || routeHistory.length - index}</strong>
                    <span>{route.isActive === false ? "Archived" : route.status}</span>
                    {route.changeReason && <small>{route.changeReason}</small>}
                  </div>
                ))}
              </section>
            )}
            {loading ? <p>Loading active locations...</p> : stops.map((stop, index) => (
              <article className="ops-route-stop" key={`${index}-${stop.location}`}>
                <div className="ops-route-stop__number">{index + 1}</div>
                <div className="ops-route-stop__fields">
                  <div className="ops-route-stop__heading">
                    <strong>{index === 0 ? "Origin" : index === stops.length - 1 ? "Destination" : "Transit stop"}</strong>
                    {index > 0 && index < stops.length - 1 && (
                      <div>
                        <button type="button" onClick={() => moveStop(index, -1)} aria-label="Move stop earlier">↑</button>
                        <button type="button" onClick={() => moveStop(index, 1)} aria-label="Move stop later">↓</button>
                        <button type="button" onClick={() => removeStop(index)} aria-label="Remove stop">×</button>
                      </div>
                    )}
                  </div>
                  <HubSelector
                    hubs={hubs}
                    value={stop.location}
                    excludedIds={stops.map((item) => item.location).filter(Boolean)}
                    label="Location"
                    required
                    disabled={controlsLocked}
                    onChange={(hub) => updateStop(index, {
                      location: hub?._id || "",
                      locationCode: hub?.code || "",
                    })}
                  />
                  {index < stops.length - 1 && (
                    <label>
                      Transport to next stop
                      <select disabled={controlsLocked} value={stop.transportMode} onChange={(event) => updateStop(index, { transportMode: event.target.value })}>
                        <option value="air">Air</option>
                        <option value="sea">Sea</option>
                        <option value="road">Road</option>
                        <option value="rail">Rail</option>
                        <option value="multimodal">Multimodal</option>
                        <option value="other">Other</option>
                      </select>
                    </label>
                  )}
                  <div className="ops-route-stop__customs">
                    <label>
                      <input disabled={controlsLocked} type="checkbox" checked={stop.customsRequired} onChange={(event) => updateStop(index, {
                        customsRequired: event.target.checked,
                        stopType: event.target.checked && index > 0 && index < stops.length - 1 ? "customs_checkpoint" : stopDefaults(null, index, stops.length).stopType,
                        customsProcess: event.target.checked ? (stop.customsProcess || "transit") : null,
                      })} />
                      Customs checkpoint
                    </label>
                    {stop.customsRequired && (
                      <select disabled={controlsLocked} aria-label="Customs process" value={stop.customsProcess || "transit"} onChange={(event) => updateStop(index, { customsProcess: event.target.value })}>
                        <option value="export">Export</option>
                        <option value="import">Import</option>
                        <option value="transit">Transit</option>
                      </select>
                    )}
                  </div>
                  <label>
                    Operational notes
                    <textarea disabled={controlsLocked} value={stop.operationalNotes} onChange={(event) => updateStop(index, { operationalNotes: event.target.value })} rows={2} />
                  </label>
                </div>
              </article>
            ))}
            <button type="button" className="ops-route-add-stop" onClick={addStop} disabled={controlsLocked || loading}>+ Add transit stop</button>
            {selectedHubs.length >= 2 && isAdmin && (
              <button type="button" className="ops-route-add-stop" onClick={saveTemplate} disabled={loading}>Save as admin template</button>
            )}
          </div>
          <div className="ops-route-builder__map" ref={mapElementRef} aria-label="Selected manual route map" />
        </div>
        <footer className="ops-route-builder__footer">
          <p role="status">{message}</p>
          <div>
            <button type="button" className="ops-secondary-button" onClick={() => submitRoute(false)} disabled={saving || controlsLocked || (creatingVersion && changeReason.trim().length < 5)}>Save draft</button>
            <button type="button" className="ops-view-button" onClick={() => submitRoute(true)} disabled={saving || controlsLocked || (creatingVersion && changeReason.trim().length < 5)}>Confirm route</button>
          </div>
        </footer>
      </section>
    </div>
  );
}

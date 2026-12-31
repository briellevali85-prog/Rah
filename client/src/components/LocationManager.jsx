import { useCallback, useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { countries } from "../content/countries.js";
import { authFetch } from "../utils/authClient.js";

const operationsFetch = (url, options = {}) => authFetch(url, options, "operations");

const blankLocation = {
  code: "", name: "", city: "", state: "", country: "", countryCode: "", region: "",
  role: "distribution_center", locationCategory: "logistics_hub",
  ownershipType: "rihla_operated", coordinateStatus: "unverified",
  operationalStatus: "planned", capabilities: ["international", "parcel"],
  acceptsInbound: false, acceptsOutbound: false, fullAddress: "",
  description: "", timezone: "UTC",
  contact: { address: "", phone: "", email: "" },
  coordinates: { lat: "", lng: "" },
};

const cloneLocation = (location) => ({
  ...blankLocation,
  ...location,
  capabilities: location.capabilities || blankLocation.capabilities,
  coordinates: {
    lat: location.coordinates?.lat ?? "",
    lng: location.coordinates?.lng ?? "",
  },
  contact: {
    address: location.contact?.address || "",
    phone: location.contact?.phone || "",
    email: location.contact?.email || "",
  },
});

export default function LocationManager({ authHeaders, isAdmin }) {
  const [hubs, setHubs] = useState([]);
  const [search, setSearch] = useState("");
  const [country, setCountry] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(blankLocation);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const mapElementRef = useRef(null);
  const mapRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ all: "true" });
      if (search.trim()) params.set("search", search.trim());
      if (country) params.set("country", country);
      if (status) params.set("operationalStatus", status);
      const response = await operationsFetch(`/api/hubs?${params}`, { headers: authHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to load locations.");
      setHubs(data.hubs || []);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [authHeaders, country, search, status]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const lat = Number(form.coordinates.lat);
    const lng = Number(form.coordinates.lng);
    if (!mapElementRef.current || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    let active = true;
    import("leaflet").then(({ default: leaflet }) => {
      if (!active || !mapElementRef.current) return;
      if (mapRef.current) mapRef.current.remove();
      const map = leaflet.map(mapElementRef.current).setView([lat, lng], 13);
      mapRef.current = map;
      leaflet.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);
      leaflet.circleMarker([lat, lng], {
        radius: 9,
        color: "#071a31",
        fillColor: "#c6a15b",
        fillOpacity: 1,
        weight: 3,
      }).addTo(map);
    });
    return () => { active = false; };
  }, [form.coordinates.lat, form.coordinates.lng]);

  const editHub = (hub) => {
    setSelected(hub);
    setForm(cloneLocation(hub));
    setEditing(true);
    setMessage("");
  };

  const resetForm = () => {
    setSelected(null);
    setForm(blankLocation);
    setEditing(false);
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const payload = {
        ...form,
        code: form.code.trim().toUpperCase(),
        coordinates: {
          lat: form.coordinates.lat === "" ? undefined : Number(form.coordinates.lat),
          lng: form.coordinates.lng === "" ? undefined : Number(form.coordinates.lng),
        },
      };
      const response = await operationsFetch(editing ? `/api/hubs/${selected.code}` : "/api/hubs", {
        method: editing ? "PATCH" : "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to save location.");
      setMessage(editing ? "Location updated." : "Location created.");
      setSelected(data.hub);
      setEditing(true);
      setForm(cloneLocation(data.hub));
      await load();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (hub) => {
    const activate = hub.operationalStatus !== "active";
    if (activate && (!Number.isFinite(hub.coordinates?.lat) || !Number.isFinite(hub.coordinates?.lng))) {
      setError("Add valid latitude and longitude before activating this location.");
      editHub(hub);
      return;
    }
    setError("");
    const response = await operationsFetch(`/api/hubs/${hub.code}`, {
      method: "PATCH",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ operationalStatus: activate ? "active" : "inactive" }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.message || "Unable to update location status.");
      return;
    }
    setMessage(`${hub.name} is now ${activate ? "active" : "inactive"}.`);
    await load();
  };

  const geocode = async () => {
    if (!form.fullAddress.trim() || !form.city.trim() || !form.country) {
      setError("Enter the address, city and country before locating coordinates.");
      return;
    }
    setError("");
    setMessage("Locating address...");
    try {
      const response = await operationsFetch("/api/maps/geocode", {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          street: form.fullAddress,
          city: form.city,
          country: form.country,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to locate address.");
      setForm((current) => ({
        ...current,
        coordinates: data.result.coordinates,
        coordinateStatus: "facility_verified",
      }));
      setMessage(`Located: ${data.result.formattedAddress}`);
    } catch (geocodeError) {
      setError(geocodeError.message);
    }
  };

  const seedNetwork = async () => {
    const response = await operationsFetch("/api/hubs/seed/verified-network", {
      method: "POST",
      headers: authHeaders(),
    });
    const data = await response.json();
    if (!response.ok && data.results === undefined && data.failed === undefined) {
      setError(data.message || "Unable to seed proposed locations.");
      return;
    }
    if (data.failed?.length) {
      setError(`${data.failed.length} addresses could not be geocoded: ${data.failed.map((item) => item.code).join(", ")}`);
    }
    setMessage(`${data.created} created, ${data.updated} updated, ${data.failed?.length || 0} failed.`);
    await load();
  };

  const selectCountry = (event) => {
    const selectedCountry = countries.find((item) => item.name === event.target.value);
    setForm((current) => ({
      ...current,
      country: event.target.value,
      countryCode: selectedCountry?.region || current.countryCode,
    }));
  };

  return (
    <section className="location-manager">
      <div className="location-manager__toolbar">
        <div>
          <span className="ops-eyebrow">GLOBAL LOCATION NETWORK</span>
          <h1>Locations and hubs</h1>
          <p>Manage the independent facilities operators can select when building routes.</p>
        </div>
        <div className="location-manager__toolbar-actions">
          <button type="button" className="ops-secondary-button" onClick={resetForm}>+ Add location</button>
          {isAdmin && <button type="button" className="ops-view-button" onClick={seedNetwork}>Sync verified network</button>}
        </div>
      </div>

      <div className="location-manager__filters">
        <input aria-label="Search locations" placeholder="Search location, city, country or code" value={search} onChange={(event) => setSearch(event.target.value)} />
        <input aria-label="Filter country" placeholder="Filter country" value={country} onChange={(event) => setCountry(event.target.value)} />
        <select aria-label="Filter status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          <option value="planned">Planned</option>
          <option value="active">Active</option>
          <option value="temporarily_unavailable">Temporarily unavailable</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {(error || message) && <p className={error ? "location-manager__error" : "location-manager__message"} role="status">{error || message}</p>}

      <div className="location-manager__layout">
        <div className="location-manager__list">
          {loading ? <p>Loading locations...</p> : hubs.length === 0 ? <p>No locations match these filters.</p> : hubs.map((hub) => (
            <button type="button" className={`location-manager__item ${selected?._id === hub._id ? "is-active" : ""}`} key={hub._id} onClick={() => editHub(hub)}>
              <span className={`location-manager__status is-${hub.operationalStatus}`}>{hub.operationalStatus.replaceAll("_", " ")}</span>
              <strong>{hub.name}</strong>
              <small>{hub.city}, {hub.country} · {hub.code}</small>
              <span>{hub.locationCategory?.replaceAll("_", " ") || hub.role?.replaceAll("_", " ")} · {hub.ownershipType?.replaceAll("_", " ")}</span>
            </button>
          ))}
        </div>

        <form className="location-manager__form" onSubmit={save}>
          <div className="location-manager__form-heading">
            <div>
              <span className="ops-eyebrow">{editing ? "EDIT LOCATION" : "NEW LOCATION"}</span>
              <h2>{editing ? form.name : "Add logistics location"}</h2>
            </div>
            {editing && (
              <button type="button" className="ops-secondary-button" disabled={!isAdmin} onClick={() => toggleActive(selected)}>
                {isAdmin ? (selected.operationalStatus === "active" ? "Deactivate" : "Activate") : "Admin activation required"}
              </button>
            )}
          </div>
          <div className="location-manager__form-grid">
            <label>Location code *<input required disabled={editing} maxLength={10} value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} /></label>
            <label>Location name *<input required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
            <label>City *<input required value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} /></label>
            <label>State / Region<input value={form.state} onChange={(event) => setForm({ ...form, state: event.target.value })} placeholder="State, province or territory" /></label>
            <label>Country *<input required list="location-countries" value={form.country} onChange={selectCountry} /></label>
            <datalist id="location-countries">{countries.map((item) => <option value={item.name} key={item.region} />)}</datalist>
            <label>Region *<input required value={form.region} onChange={(event) => setForm({ ...form, region: event.target.value })} /></label>
            <label>Country code *<input required maxLength={3} value={form.countryCode} onChange={(event) => setForm({ ...form, countryCode: event.target.value.toUpperCase() })} /></label>
            <label>Location category
              <select value={form.locationCategory} onChange={(event) => setForm({ ...form, locationCategory: event.target.value })}>
                <option value="headquarters">Headquarters</option><option value="branch">Branch</option><option value="logistics_hub">Logistics hub</option><option value="warehouse">Warehouse</option><option value="distribution_center">Distribution centre</option><option value="airport_cargo">Airport cargo</option><option value="seaport">Seaport</option><option value="inland_terminal">Inland terminal</option><option value="customs_office">Customs office</option><option value="partner_facility">Partner facility</option><option value="checkpoint">Checkpoint</option>
              </select>
            </label>
            <label>Ownership / operation
              <select value={form.ownershipType} onChange={(event) => setForm({ ...form, ownershipType: event.target.value })}>
                <option value="rihla_owned">RIHLA owned</option><option value="rihla_operated">RIHLA operated</option><option value="partner">Partner</option><option value="external">External</option>
              </select>
            </label>
            <label className="location-manager__full">Full address<input value={form.fullAddress} onChange={(event) => setForm({ ...form, fullAddress: event.target.value })} /></label>
            <label>Latitude<input type="number" min="-90" max="90" step="any" value={form.coordinates.lat} onChange={(event) => setForm({ ...form, coordinates: { ...form.coordinates, lat: event.target.value } })} /></label>
            <label>Longitude<input type="number" min="-180" max="180" step="any" value={form.coordinates.lng} onChange={(event) => setForm({ ...form, coordinates: { ...form.coordinates, lng: event.target.value } })} /></label>
            <label>Coordinate status
              <select value={form.coordinateStatus} onChange={(event) => setForm({ ...form, coordinateStatus: event.target.value })}>
                <option value="unverified">Unverified</option><option value="city_level">City level</option><option value="facility_verified">Facility verified</option>
              </select>
            </label>
            <label>Operational status
              <select value={form.operationalStatus} onChange={(event) => setForm({ ...form, operationalStatus: event.target.value })}>
                <option value="planned">Planned</option><option value="active">Active</option><option value="temporarily_unavailable">Temporarily unavailable</option><option value="inactive">Inactive</option>
              </select>
            </label>
            <label className="location-manager__full">Description<textarea rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
            <label className="location-manager__full">Contact address<input value={form.contact.address} onChange={(event) => setForm({ ...form, contact: { ...form.contact, address: event.target.value } })} /></label>
            <label>Contact phone<input type="tel" value={form.contact.phone} onChange={(event) => setForm({ ...form, contact: { ...form.contact, phone: event.target.value } })} /></label>
            <label>Contact email<input type="email" value={form.contact.email} onChange={(event) => setForm({ ...form, contact: { ...form.contact, email: event.target.value } })} /></label>
          </div>
          <div className="location-manager__capabilities">
            {["domestic", "international", "air_cargo", "sea_cargo", "road_transport", "parcel", "bulk_goods", "documents", "express", "customs_clearance", "warehousing", "fulfilment"].map((capability) => (
              <label key={capability}>
                <input type="checkbox" checked={form.capabilities.includes(capability)} onChange={(event) => setForm({
                  ...form,
                  capabilities: event.target.checked
                    ? [...form.capabilities, capability]
                    : form.capabilities.filter((item) => item !== capability),
                })} />
                {capability.replaceAll("_", " ")}
              </label>
            ))}
          </div>
          <div className="location-manager__toggles">
            <label><input type="checkbox" checked={form.acceptsInbound} onChange={(event) => setForm({ ...form, acceptsInbound: event.target.checked })} /> Accepts inbound</label>
            <label><input type="checkbox" checked={form.acceptsOutbound} onChange={(event) => setForm({ ...form, acceptsOutbound: event.target.checked })} /> Accepts outbound</label>
          </div>
          <div className="location-manager__actions">
            <button type="button" className="ops-secondary-button" onClick={geocode}>Locate address</button>
            <button type="submit" className="ops-view-button" disabled={saving}>{saving ? "Saving..." : "Save location"}</button>
          </div>
          <div className="location-manager__map" ref={mapElementRef} aria-label="Location map preview">
            {(!Number.isFinite(Number(form.coordinates.lat)) || !Number.isFinite(Number(form.coordinates.lng))) && (
              <p>Enter or locate valid coordinates to preview this location.</p>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}

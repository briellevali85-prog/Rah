import { useMemo, useState } from "react";

export default function LocationCatalogue({
  hubs,
  selectedIds,
  onAdd,
  disabled = false,
}) {
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("");
  const [state, setState] = useState("");
  const [category, setCategory] = useState("");
  const selected = new Set(selectedIds);

  const countries = useMemo(
    () => [...new Set(hubs.map((hub) => hub.country).filter(Boolean))].sort(),
    [hubs]
  );
  const states = useMemo(
    () => [...new Set(hubs
      .filter((hub) => !country || hub.country === country)
      .map((hub) => hub.state)
      .filter(Boolean))].sort(),
    [country, hubs]
  );
  const categories = useMemo(
    () => [...new Set(hubs.map((hub) => hub.locationCategory || hub.role).filter(Boolean))].sort(),
    [hubs]
  );
  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return hubs.filter((hub) =>
      (!country || hub.country === country)
      && (!state || hub.state === state)
      && (!category || (hub.locationCategory || hub.role) === category)
      && (!text || [
        hub.name, hub.city, hub.state, hub.country, hub.code,
        hub.locationCategory, hub.role,
      ].some((value) => String(value || "").toLowerCase().includes(text)))
    );
  }, [category, country, hubs, query, state]);

  return (
    <section className="location-catalogue" aria-labelledby="location-catalogue-title">
      <div className="location-catalogue__heading">
        <div>
          <span className="ops-eyebrow">GLOBAL LOCATION CATALOGUE</span>
          <h3 id="location-catalogue-title">Select from registered locations</h3>
        </div>
        <small>{filtered.length} of {hubs.length}</small>
      </div>
      <div className="location-catalogue__filters">
        <input
          aria-label="Search registered locations"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, city, country, type or code"
        />
        <select aria-label="Filter catalogue country" value={country} onChange={(event) => {
          setCountry(event.target.value);
          setState("");
        }}>
          <option value="">All countries</option>
          {countries.map((item) => <option key={item}>{item}</option>)}
        </select>
        <select aria-label="Filter catalogue state" value={state} disabled={!states.length} onChange={(event) => setState(event.target.value)}>
          <option value="">All states / regions</option>
          {states.map((item) => <option key={item}>{item}</option>)}
        </select>
        <select aria-label="Filter catalogue category" value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">All categories</option>
          {categories.map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
        </select>
      </div>
      <div className="location-catalogue__list">
        {filtered.map((hub) => {
          const stopNumber = selectedIds.indexOf(hub._id) + 1;
          return (
            <article className={selected.has(hub._id) ? "is-selected" : ""} key={hub._id}>
              <div>
                <strong>{hub.name}</strong>
                <span>{[hub.city, hub.state, hub.country].filter(Boolean).join(", ")}</span>
                <small>{String(hub.locationCategory || hub.role || "location").replaceAll("_", " ")} · {hub.code}</small>
              </div>
              <button
                type="button"
                onClick={() => onAdd(hub)}
                disabled={disabled || selected.has(hub._id)}
              >
                {selected.has(hub._id) ? `Stop ${stopNumber}` : "Add to route"}
              </button>
            </article>
          );
        })}
        {filtered.length === 0 && <p>No registered locations match these filters.</p>}
      </div>
    </section>
  );
}

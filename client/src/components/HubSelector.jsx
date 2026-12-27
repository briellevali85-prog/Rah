import { useId, useMemo, useState } from "react";

export default function HubSelector({
  hubs,
  value,
  onChange,
  label,
  excludedIds = [],
  required = false,
  disabled = false,
}) {
  const listId = useId();
  const [query, setQuery] = useState(() =>
    hubs.find((hub) => hub._id === value)?.name || ""
  );
  const [open, setOpen] = useState(false);
  const [country, setCountry] = useState("");
  const [state, setState] = useState("");
  const [category, setCategory] = useState("");
  const selected = hubs.find((hub) => hub._id === value) || null;
  const countryOptions = [...new Set(hubs.map((hub) => hub.country).filter(Boolean))].sort();
  const stateOptions = [...new Set(hubs
    .filter((hub) => !country || hub.country === country)
    .map((hub) => hub.state)
    .filter(Boolean))].sort();
  const categoryOptions = [...new Set(hubs
    .filter((hub) => (!country || hub.country === country) && (!state || hub.state === state))
    .map((hub) => hub.locationCategory || hub.role)
    .filter(Boolean))].sort();
  const available = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return hubs.filter((hub) =>
      (!country || hub.country === country)
      && (!state || hub.state === state)
      && (!category || (hub.locationCategory || hub.role) === category)
      && (!normalized || [
        hub.name,
        hub.city,
        hub.state,
        hub.country,
        hub.code,
      ].some((field) => String(field || "").toLowerCase().includes(normalized)))
    );
  }, [category, country, hubs, query, state]);

  const choose = (hub) => {
    onChange(hub);
    setQuery(hub.name);
    setOpen(false);
  };

  return (
    <div className="hub-selector">
      <div className="hub-selector__filters" aria-label={`Filter ${label.toLowerCase()}`}>
        <select aria-label="Filter by country" value={country} disabled={disabled} onChange={(event) => {
          setCountry(event.target.value);
          setState("");
          setOpen(true);
        }}>
          <option value="">All countries</option>
          {countryOptions.map((item) => <option key={item}>{item}</option>)}
        </select>
        <select aria-label="Filter by state or region" value={state} disabled={disabled || stateOptions.length === 0} onChange={(event) => {
          setState(event.target.value);
          setOpen(true);
        }}>
          <option value="">All states / regions</option>
          {stateOptions.map((item) => <option key={item}>{item}</option>)}
        </select>
        <select aria-label="Filter by location category" value={category} disabled={disabled} onChange={(event) => {
          setCategory(event.target.value);
          setOpen(true);
        }}>
          <option value="">All location types</option>
          {categoryOptions.map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
        </select>
      </div>
      <label>
        {label}
        <input
          required={required}
          disabled={disabled}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          value={query}
          placeholder="Search location, city, country or code"
          onFocus={() => {
            setOpen(true);
            if (selected) setQuery("");
          }}
          onClick={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 100)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            onChange(null);
          }}
        />
      </label>
      {open && (
        <div id={listId} className="hub-selector__menu" role="listbox">
          {available.length === 0 ? (
            <p>No matching active location.</p>
          ) : available.map((hub) => (
            <button
              type="button"
              role="option"
              aria-selected={hub._id === value}
              data-selected-stop={excludedIds.includes(hub._id)}
              key={hub._id}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(hub)}
            >
              <span>
                <strong>{hub.name}</strong>
                <small>{[hub.city, hub.state, hub.country].filter(Boolean).join(", ")} · {hub.code}</small>
              </span>
              <span className="hub-selector__badges">
                {excludedIds.includes(hub._id) && <small>Selected in route</small>}
                <small>{String(hub.locationCategory || hub.role || "location").replaceAll("_", " ")}</small>
                {hub.coordinateStatus === "city_level" && <small>City level</small>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

import { useId, useMemo, useRef, useState } from "react";
import { countries, findCountryByName } from "../content/countries.js";

export default function CountrySelect({ value, onChange, required = false }) {
  const listId = useId();
  const [query, setQuery] = useState(value || "");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  const matches = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized || findCountryByName(query)) return countries;
    return countries.filter((country) =>
      country.name.toLowerCase().includes(normalized)
      || country.region.toLowerCase().startsWith(normalized)
    );
  }, [query]);

  const selectCountry = (country) => {
    inputRef.current?.setCustomValidity("");
    setQuery(country.name);
    setOpen(false);
    setActiveIndex(0);
    onChange(country.name);
  };

  const handleKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.min(index + 1, Math.max(matches.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && open && matches[activeIndex]) {
      event.preventDefault();
      selectCountry(matches[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
    } else if (event.key === "Tab" && open && matches.length === 1) {
      selectCountry(matches[0]);
    }
  };

  return (
    <div className="country-select">
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && matches[activeIndex] ? `${listId}-${activeIndex}` : undefined}
        autoComplete="country-name"
        required={required}
        value={query}
        placeholder="Search or select a country"
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          const nextQuery = event.target.value;
          setQuery(nextQuery);
          setOpen(true);
          setActiveIndex(0);
          const exact = findCountryByName(nextQuery);
          event.target.setCustomValidity(exact ? "" : "Select a country from the list.");
          onChange(exact?.name || "");
        }}
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 100);
          if (!findCountryByName(query)) {
            inputRef.current?.setCustomValidity("Select a country from the list.");
            setQuery(value || "");
          }
        }}
        onKeyDown={handleKeyDown}
      />
      {open && (
        <ul id={listId} className="country-select__list" role="listbox">
          {matches.length === 0 ? (
            <li className="country-select__empty" role="option" aria-disabled="true">
              No matching country
            </li>
          ) : matches.map((country, index) => (
            <li
              id={`${listId}-${index}`}
              key={country.region}
              role="option"
              aria-selected={index === activeIndex}
              className={index === activeIndex ? "is-active" : ""}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => selectCountry(country)}
            >
              <span>{country.name}</span>
              <small>+{country.callingCode}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

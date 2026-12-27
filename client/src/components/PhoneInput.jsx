import { useRef, useState } from "react";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { countries, defaultCountry } from "../content/countries.js";

const getInitialParts = (value) => {
  const parsed = typeof value === "string" && value.startsWith("+")
    ? parsePhoneNumberFromString(value)
    : null;
  const region = parsed?.country || defaultCountry.region;
  const nationalNumber = parsed?.nationalNumber
    || String(value || "").replace(/\D/g, "");

  return { region, nationalNumber };
};

export default function PhoneInput({ label = "", value = "", onChange, required = false }) {
  const [initialParts] = useState(() => getInitialParts(value));
  const [regionCode, setRegionCode] = useState(initialParts.region);
  const [nationalNumber, setNationalNumber] = useState(initialParts.nationalNumber);
  const inputRef = useRef(null);
  const country = countries.find((entry) => entry.region === regionCode) || defaultCountry;
  const e164 = nationalNumber ? `+${country.callingCode}${nationalNumber}` : "";
  const parsed = e164 ? parsePhoneNumberFromString(e164, country.region) : null;
  const valid = Boolean(parsed?.isValid());

  const updateValidity = (number) => {
    if (!inputRef.current) return;
    const nextValue = parsePhoneNumberFromString(number, country.region);
    const message = number && !nextValue?.isValid()
      ? `Enter a valid ${country.name} phone number.`
      : "";
    inputRef.current.setCustomValidity(message);
  };

  const updateNumber = (nextNumber) => {
    setNationalNumber(nextNumber);
    const nextE164 = nextNumber ? `+${country.callingCode}${nextNumber}` : "";
    updateValidity(nextE164);
    onChange(nextE164);
  };

  return (
    <>
      {label && <span className="phone-input-label-text">{label}</span>}
      <div className={`phone-input-control ${e164 && !valid ? "is-invalid" : ""}`}>
        <select
          aria-label="Country calling code"
          autoComplete="tel-country-code"
          value={regionCode}
          onChange={(event) => {
            setRegionCode(event.target.value);
            updateNumber("");
          }}
        >
          {countries.map((entry) => (
            <option key={entry.region} value={entry.region}>
              {entry.name} (+{entry.callingCode})
            </option>
          ))}
        </select>
        <input
          ref={inputRef}
          aria-label={label || "Phone number"}
          autoComplete="tel-national"
          inputMode="tel"
          maxLength={17}
          placeholder="National number"
          required={required}
          title={`Enter a valid ${country.name} phone number without the country code.`}
          type="tel"
          value={nationalNumber}
          aria-invalid={Boolean(e164) && !valid}
          onChange={(event) => updateNumber(event.target.value.replace(/\D/g, "").replace(/^0/, ""))}
          onBlur={() => updateValidity(e164)}
        />
      </div>
      <small className={`phone-input-help ${e164 && !valid ? "error" : ""}`}>
        {e164 && !valid
          ? `Enter a valid ${country.name} number with ${country.callingCode} selected.`
          : `Number will be saved as +${country.callingCode}${nationalNumber || "..."}.`}
      </small>
    </>
  );
}

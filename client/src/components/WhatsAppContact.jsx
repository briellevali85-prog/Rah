import { useEffect, useState } from "react";

let cachedNumber = null;
let loadPromise = null;

function loadNumber() {
  if (cachedNumber !== null) return Promise.resolve(cachedNumber);
  if (!loadPromise) {
    loadPromise = fetch("/api/system/whatsapp-contact")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "WhatsApp contact unavailable.");
        cachedNumber = String(data.number || "").replace(/[^\d]/g, "");
        return cachedNumber;
      })
      .catch(() => "");
  }
  return loadPromise;
}

export default function WhatsAppContact({
  message = "Hello RIHLA Global, I need assistance.",
  label = "Contact on WhatsApp",
  className = "",
}) {
  const [number, setNumber] = useState(cachedNumber);

  useEffect(() => {
    let active = true;
    loadNumber().then((value) => active && setNumber(value));
    return () => { active = false; };
  }, []);

  if (number === null || !number) return null;
  const url = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
  return (
    <a className={className} href={url} target="_blank" rel="noreferrer">
      {label} <span aria-hidden="true">↗</span>
    </a>
  );
}

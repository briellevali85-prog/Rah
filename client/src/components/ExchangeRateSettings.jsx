import { useCallback, useEffect, useState } from "react";
import { authFetch } from "../utils/authClient.js";

const operationsFetch = (url, options = {}) => authFetch(url, options, "operations");

export default function ExchangeRateSettings({ authHeaders, isAdmin }) {
  const [settings, setSettings] = useState(null);
  const [aedPerUsd, setAedPerUsd] = useState("");
  const [sourceNote, setSourceNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await operationsFetch("/api/system/fx-settings", { headers: authHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to load exchange settings.");
      setSettings(data);
      setAedPerUsd(data.anchor?.aedPerUsd ? String(data.anchor.aedPerUsd) : "");
      setSourceNote(data.anchor?.sourceNote || "");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await operationsFetch("/api/system/fx-settings", {
        method: "PATCH",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ aedPerUsd: Number(aedPerUsd), sourceNote }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to save exchange settings.");
      setMessage("AED/USD anchor updated. New quotes will use this value.");
      await load();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const refresh = async () => {
    setError("");
    const response = await operationsFetch("/api/system/fx-settings/refresh", {
      method: "POST",
      headers: authHeaders(),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.message || "Unable to refresh Frankfurter rates.");
      return;
    }
    setMessage("Frankfurter rates refreshed.");
    await load();
  };

  return (
    <section className="fx-settings">
      <div className="location-manager__toolbar">
        <div>
          <span className="ops-eyebrow">CURRENCY MANAGEMENT</span>
          <h1>Exchange rates</h1>
          <p>RIHLA’s AED tariff remains unchanged. This page controls only the AED/USD bridge and Frankfurter display currencies.</p>
        </div>
        <button type="button" className="ops-view-button" onClick={refresh} disabled={loading}>
          Refresh Frankfurter rates
        </button>
      </div>
      {(error || message) && <p className={error ? "location-manager__error" : "location-manager__message"} role="status">{error || message}</p>}
      {loading ? <p>Loading exchange settings...</p> : (
        <div className="fx-settings__grid">
          <form className="fx-settings__card" onSubmit={save}>
            <span className="ops-eyebrow">ADMIN CONTROLLED BRIDGE</span>
            <h2>AED per 1 USD</h2>
            <p>Approved by RIHLA operations and required because Frankfurter does not publish AED.</p>
            <label>
              AED / USD
              <input
                required
                type="number"
                min="0.000001"
                max="20"
                step="any"
                value={aedPerUsd}
                disabled={!isAdmin}
                onChange={(event) => setAedPerUsd(event.target.value)}
              />
            </label>
            <label>
              Source / approval note
              <textarea
                required
                rows="4"
                minLength={3}
                maxLength={500}
                value={sourceNote}
                disabled={!isAdmin}
                onChange={(event) => setSourceNote(event.target.value)}
              />
            </label>
            <button type="submit" className="ops-view-button" disabled={!isAdmin || saving}>
              {saving ? "Saving..." : "Save AED/USD anchor"}
            </button>
          </form>

          <section className="fx-settings__card">
            <span className="ops-eyebrow">FRANKFURTER SNAPSHOT</span>
            <h2>{settings?.fresh ? "Rates available" : "Rates unavailable or stale"}</h2>
            <dl className="fx-settings__details">
              <div><dt>Provider date</dt><dd>{settings?.frankfurter?.providerDate || "Not available"}</dd></div>
              <div><dt>Retrieved</dt><dd>{settings?.frankfurter?.retrievedAt ? new Date(settings.frankfurter.retrievedAt).toLocaleString() : "Not available"}</dd></div>
              <div><dt>Base</dt><dd>{settings?.frankfurter?.base || "USD"}</dd></div>
            </dl>
            <div className="fx-settings__rates">
              {Object.entries(settings?.frankfurter?.rates || {}).map(([currency, rate]) => (
                <div key={currency}><strong>{currency}</strong><span>{Number(rate).toFixed(6)}</span></div>
              ))}
            </div>
          </section>

          <section className="fx-settings__card fx-settings__history">
            <span className="ops-eyebrow">ANCHOR HISTORY</span>
            <h2>Recent changes</h2>
            {(settings?.history || []).length === 0 ? <p>No previous anchor changes recorded.</p> : (
              <ul>
                {[...settings.history].reverse().map((item, index) => (
                  <li key={`${item.changedAt}-${index}`}>
                    <strong>{item.aedPerUsd || "Initial setup"} AED / USD</strong>
                    <span>{item.sourceNote}</span>
                    <small>{item.changedAt ? new Date(item.changedAt).toLocaleString() : ""}</small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

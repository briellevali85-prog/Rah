import { useState, useEffect } from "react";

const CryptoRatesForm = () => {
  const [rates, setRates] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // fetch current rates on mount
  useEffect(() => {
    fetch("/api/system/crypto-rates", {
      headers: {
        Authorization: `Bearer ${localStorage.getItem("rihla_customer_token")}`,
      },
    })
      .then((r) => {
        if (!r.ok) throw new Error("Failed to load rates");
        return r.json();
      })
      .then((data) => {
        setRates(data);
        setLoading(false);
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await fetch("/api/system/crypto-rates", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("rihla_customer_token")}`,
        },
        body: JSON.stringify(rates),
      });
      setError("");
      // re‑fetch after save
      await new Promise((r) => setTimeout(r, 200));
      fetch("/api/system/crypto-rates", {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("rihla_customer_token")}`,
        },
      })
        .then((r) => r.json())
        .then((data) => {
          setRates(data);
          setLoading(false);
        });
    } catch (e) {
      setError(e.message);
      setLoading(false);
    }
  };

  return (
    <div className="admin-page">
      <h1>Crypto conversion rates (AED per 1 crypto)</h1>
      {error && <p className="error">{error}</p>}
      {loading ? (
        <p>Loading…</p>
      ) : (
        <form onSubmit={handleSave}>
          <textarea
            rows={15}
            cols={80}
            value={JSON.stringify(rates, null, 2)}
            onChange={(e) => {
              try {
                const parsed = JSON.parse(e.target.value);
                setRates(parsed);
              } catch {
                // keep old state until valid JSON is entered
              }
            }}
            placeholder='Paste valid JSON, e.g.:
{
  "AED": { "BTC": "1500000", "ETH": "200000", "USDC": "3.67", "USDT": "3.67" },
  "USD":   { "BTC": "1", "ETH": "1", "USDC": "1", "USDT": "1 }
}' />
          <p>
            <strong>Required keys:</strong> <code>"AED"</code> and <code>"USD"</code>.
            Each must contain the four crypto assets (BTC, ETH, USDC, USDT).
          </p>
          <button type="submit" disabled={loading}>Save rates</button>
        </form>
      )}
    </div>
  );
};

export default CryptoRatesForm;
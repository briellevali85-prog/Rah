
import { useState } from "react";
import { setAuthToken } from "../utils/authClient.js";

export default function OperationsLogin() {
  const [email, setEmail] = useState("valientbrielle@gmail.com");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);

    try {
      const response = await fetch("/api/auth/operations-login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        signal: controller.signal,
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to sign in.");
      }

      if (!["admin", "staff"].includes(data.user?.role)) {
        throw new Error("This account does not have operations access.");
      }

      setAuthToken("operations", data.token);
      window.location.replace("/operations");
    } catch (err) {
      setError(err.name === "AbortError"
        ? "The operations API did not respond. Verify that the Render service and MongoDB database are online."
        : err.message || "Unable to sign in.");
    } finally {
      window.clearTimeout(timeout);
      setLoading(false);
    }
  }

  return (
    <main style={styles.page}>
      <section style={styles.card}>
        <a href="/" style={styles.brand}>
          <span style={styles.mark}>R</span>
          <span>
            <strong>RIHLA GLOBAL</strong>
            <small>OPERATIONS</small>
          </span>
        </a>

        <div style={styles.eyebrow}>SECURE OPERATIONS ACCESS</div>
        <h1 style={styles.heading}>Welcome back</h1>
        <p style={styles.description}>
          Sign in to manage shipments and RIHLA operations.
        </p>

        <form onSubmit={handleLogin} style={styles.form}>
          <label style={styles.label}>
            Email address
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={e => setEmail(e.target.value)}
              style={styles.input}
            />
          </label>

          <label style={styles.label}>
            Password
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              style={styles.input}
              placeholder="Enter your password"
            />
          </label>

          {error && <div style={styles.error}>{error}</div>}

          <button type="submit" disabled={loading} style={styles.button}>
            {loading ? "Signing in..." : "Sign in to operations"}
          </button>
        </form>

        <p style={styles.footer}>Authorized RIHLA Global personnel only.</p>
      </section>
    </main>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    padding: 24,
    background: "#f5f6f8",
    fontFamily: "Inter, Arial, sans-serif"
  },
  card: {
    width: "100%",
    maxWidth: 440,
    padding: "42px 38px",
    borderRadius: 16,
    background: "#fff",
    boxShadow: "0 18px 60px rgba(15, 29, 55, 0.09)"
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    textDecoration: "none",
    color: "#101d36",
    marginBottom: 48
  },
  mark: {
    width: 42,
    height: 42,
    display: "grid",
    placeItems: "center",
    background: "#101d36",
    color: "#d8b66a",
    borderRadius: 9,
    fontSize: 23,
    fontWeight: 800
  },
  eyebrow: {
    color: "#a27d36",
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: 1.5
  },
  heading: {
    color: "#101d36",
    fontSize: 30,
    margin: "12px 0 8px"
  },
  description: {
    color: "#687386",
    fontSize: 14,
    lineHeight: 1.6,
    marginBottom: 30
  },
  form: {
    display: "grid",
    gap: 20
  },
  label: {
    display: "grid",
    gap: 9,
    color: "#27364e",
    fontSize: 13,
    fontWeight: 700
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: "14px 13px",
    border: "1px solid #dce1e8",
    borderRadius: 7,
    outlineColor: "#b28c45",
    fontSize: 14
  },
  button: {
    padding: 15,
    border: 0,
    borderRadius: 7,
    background: "#101d36",
    color: "#fff",
    fontWeight: 700,
    fontSize: 14,
    cursor: "pointer"
  },
  error: {
    padding: 12,
    borderRadius: 7,
    background: "#fff0f0",
    color: "#a52a2a",
    fontSize: 13
  },
  footer: {
    marginTop: 28,
    color: "#87909e",
    fontSize: 12,
    textAlign: "center"
  }
};

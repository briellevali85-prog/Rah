import { useEffect, useState } from "react";
import CustomerAccountPortal from "../components/CustomerAccountPortal.jsx";
import PhoneInput from "../components/PhoneInput.jsx";
import { isValidEmail } from "../utils/contactValidation.js";
import { authFetch, clearAuthToken, getAuthToken, logoutAuth, refreshAuth, setAuthToken } from "../utils/authClient.js";
import "../customer-portal.css";

const API_URL = "/api/auth";
const initialMode = () => {
  if (window.location.pathname === "/account/reset-password") return "reset";
  return new URLSearchParams(window.location.search).get("mode") === "register" ? "register" : "login";
};

async function readJson(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return { message: text || "The server returned an invalid response." };
  }
}

export default function CustomerPortal() {
  const [mode, setMode] = useState(initialMode);
  const [token, setToken] = useState(() => getAuthToken("customer"));
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [resetToken] = useState(() => new URLSearchParams(window.location.search).get("token") || "");
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", password: "" });
  const [twoFactor, setTwoFactor] = useState(null);
  const [twoFactorCode, setTwoFactorCode] = useState("");

  useEffect(() => {
    if (!token) {
      refreshAuth("customer")
        .then((nextToken) => setToken(nextToken))
        .catch((error) => {
          if (error.code === "SESSION_EXPIRED") setMessage("Your previous session expired. Sign in again to continue.");
          setCheckingSession(false);
        });
      return;
    }
    authFetch(`${API_URL}/me`, {}, "customer")
      .then(async (response) => {
        const data = await readJson(response);
        if (!response.ok) throw new Error(data.message);
        setUser(data.user);
      })
      .catch(() => {
        clearAuthToken("customer");
        setToken(null);
        setUser(null);
      })
      .finally(() => setCheckingSession(false));
  }, [token]);

  useEffect(() => {
    const verificationToken = new URLSearchParams(window.location.search).get("verifyEmail");
    if (!verificationToken) return;
    fetch("/api/account/verify-email/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: verificationToken }),
    })
      .then(async (response) => {
        const data = await readJson(response);
        if (!response.ok) throw new Error(data.message);
        setMessage(data.message);
        if (data.user) setUser((current) => current ? { ...current, ...data.user } : current);
        window.history.replaceState({}, "", "/account");
      })
      .catch((error) => setMessage(error.message));
  }, []);

  const updateForm = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const submitAccount = async (event) => {
    event.preventDefault();
    if (!isValidEmail(form.email)) {
      setMessage("Enter a valid email address.");
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/${mode === "register" ? "register" : "login"}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "register"
          ? { fullName: form.fullName, email: form.email.trim(), phone: form.phone, password: form.password }
          : { email: form.email.trim(), password: form.password }),
      });
      const data = await readJson(response);
      if (!response.ok) throw new Error(data.message || "Authentication failed.");
      if (data.requiresTwoFactor) {
        setTwoFactor(data);
        setMessage(data.message);
        return;
      }
      setAuthToken("customer", data.token);
      setToken(data.token);
      setUser(data.user);
      window.history.replaceState({}, "", "/account");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const submitTwoFactor = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/two-factor`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeToken: twoFactor.challengeToken, code: twoFactorCode }),
      });
      const data = await readJson(response);
      if (!response.ok) throw new Error(data.message);
      setAuthToken("customer", data.token);
      setToken(data.token);
      setUser(data.user);
      setTwoFactor(null);
      setTwoFactorCode("");
      window.history.replaceState({}, "", "/account");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const submitRecovery = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const requestReset = mode === "forgot";
      const response = await fetch(`${API_URL}/${requestReset ? "forgot-password" : "reset-password"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestReset ? { email: form.email.trim() } : { token: resetToken, password: form.password }),
      });
      const data = await readJson(response);
      if (!response.ok) throw new Error(data.message);
      setMessage(data.message);
      if (!requestReset) setMode("login");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    await logoutAuth("customer");
    setToken(null);
    setUser(null);
    setForm({ fullName: "", email: "", phone: "", password: "" });
    setMessage("");
    window.location.assign("/account");
  };

  if (checkingSession) {
    return <main className="customer-loading"><div className="customer-spinner" /><p>Preparing your RIHLA account...</p></main>;
  }
  if (user && token) return <CustomerAccountPortal user={user} token={token} setUser={setUser} onLogout={logout} />;

  const recovery = ["forgot", "reset"].includes(mode);
  return (
    <main className="customer-auth-page">
      <header className="customer-booking-header">
        <a href="/" className="customer-brand"><span className="customer-brand-mark">R</span><span>RIHLA <small>GLOBAL</small></span></a>
        <a href="/" className="customer-back-link">← Back to home</a>
      </header>
      <section className="customer-auth-layout">
        <div className="customer-auth-intro"><span className="customer-eyebrow">RIHLA CUSTOMER PORTAL</span><h1>One account.<br /><em>Every shipment.</em></h1><p>Book, follow, manage and support every RIHLA shipment from a secure customer account.</p><div className="customer-auth-benefits"><span>Confirmed route tracking</span><span>Saved shipping addresses</span><span>Quotes and payment records</span><span>Conversational support</span></div></div>
        <div className="customer-auth-card">
          <div className="customer-auth-tabs" role="tablist">
            {!recovery && <><button className={mode === "login" ? "is-active" : ""} onClick={() => { setMode("login"); setMessage(""); }}>Sign in</button><button className={mode === "register" ? "is-active" : ""} onClick={() => { setMode("register"); setMessage(""); }}>Create account</button></>}
          </div>
          <h2>{mode === "register" ? "Create your RIHLA account" : mode === "forgot" ? "Recover your account" : mode === "reset" ? "Choose a new password" : "Welcome back"}</h2>
          {message && <div className="customer-message" role="status">{message}</div>}
          {twoFactor ? <form onSubmit={submitTwoFactor}>
            <p>{twoFactor.method === "sms" ? "Enter the SMS code sent to your verified phone, or use a recovery code." : "Enter the code from your authenticator app, or use a recovery code."}</p>
            <label>Verification code<input required value={twoFactorCode} onChange={(event) => setTwoFactorCode(event.target.value)} autoComplete="one-time-code" /></label>
            <button className="customer-primary-button" type="submit" disabled={loading}>{loading ? "Verifying..." : "Verify and sign in"}</button>
            <button className="customer-auth-forgot" type="button" onClick={() => { setTwoFactor(null); setTwoFactorCode(""); setMessage(""); }}>Back to sign in</button>
          </form> : <form onSubmit={recovery ? submitRecovery : submitAccount}>
            {mode === "register" && <label>Full name<input name="fullName" required minLength={2} maxLength={100} value={form.fullName} onChange={updateForm} /></label>}
            {mode !== "reset" && <label>Email address<input name="email" type="email" required value={form.email} onChange={updateForm} autoComplete="email" /></label>}
            {mode === "register" && <PhoneInput label="Phone number" value={form.phone} onChange={(phone) => setForm((current) => ({ ...current, phone }))} />}
            {mode !== "forgot" && <label>{mode === "reset" ? "New password" : "Password"}<input name="password" type="password" required minLength={8} maxLength={72} value={form.password} onChange={updateForm} autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>}
            {mode === "login" && <button className="customer-auth-forgot" type="button" onClick={() => setMode("forgot")}>Forgot password?</button>}
            <button className="customer-primary-button" type="submit" disabled={loading}>{loading ? "Please wait..." : mode === "register" ? "Create account" : mode === "forgot" ? "Send recovery instructions" : mode === "reset" ? "Reset password" : "Sign in"}</button>
            {recovery && <button className="customer-auth-forgot" type="button" onClick={() => setMode("login")}>Back to sign in</button>}
          </form>}
        </div>
      </section>
    </main>
  );
}

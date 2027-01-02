import { useEffect, useState } from "react";

async function readJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Communications request failed.");
  return data;
}

export default function CommunicationsCentre({ authHeaders }) {
  const [tab, setTab] = useState("templates");
  const [templates, setTemplates] = useState([]);
  const [logs, setLogs] = useState([]);
  const [configuration, setConfiguration] = useState(null);
  const [recipients, setRecipients] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [testEmail, setTestEmail] = useState("");
  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/notifications/admin/templates", { headers: authHeaders() }).then(readJson),
      fetch("/api/notifications/admin/configuration", { headers: authHeaders() }).then(readJson),
      fetch("/api/notifications/admin/recipients", { headers: authHeaders() }).then(readJson),
      fetch("/api/system/whatsapp-contact").then(readJson),
    ]).then(([templateData, configData, recipientData, whatsappData]) => {
      if (!active) return;
      setTemplates(templateData.templates || []);
      setConfiguration(configData);
      setRecipients((recipientData.recipients || []).join("\n"));
      setWhatsappNumber(whatsappData.number || "");
    }).catch((loadError) => active && setError(loadError.message));
    return () => { active = false; };
  }, [authHeaders]);

  useEffect(() => {
    if (tab !== "logs") return undefined;
    let active = true;
    const query = new URLSearchParams({ status: statusFilter, category: categoryFilter });
    fetch(`/api/notifications/admin/logs?${query}`, { headers: authHeaders() })
      .then(readJson)
      .then((data) => active && setLogs(data.logs || []))
      .catch((loadError) => active && setError(loadError.message));
    return () => { active = false; };
  }, [tab, authHeaders, statusFilter, categoryFilter]);

  const saveTemplate = async (event) => {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/notifications/admin/templates/${selected.key}`, {
        method: "PUT",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ subject: selected.subject, text: selected.text, enabled: selected.enabled }),
      });
      const data = await readJson(response);
      setTemplates((current) => current.map((item) => item.key === data.template.key ? data.template : item));
      setSelected(data.template);
      setMessage("Template saved.");
    } catch (saveError) { setError(saveError.message); } finally { setBusy(false); }
  };

  const testTemplate = async () => {
    setBusy(true); setError(""); setMessage("");
    try {
      await fetch(`/api/notifications/admin/templates/${selected.key}/test`, {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ email: testEmail }),
      }).then(readJson);
      setMessage("Test email accepted by Resend.");
    } catch (testError) { setError(testError.message); } finally { setBusy(false); }
  };

  const previewTemplate = async () => {
    setError("");
    try {
      const data = await fetch(`/api/notifications/admin/templates/${selected.key}/preview`, {
        method: "POST",
        headers: authHeaders(),
      }).then(readJson);
      setPreview(data.preview);
    } catch (previewError) { setError(previewError.message); }
  };

  const restoreTemplate = async () => {
    if (!window.confirm("Restore the default subject and content for this template?")) return;
    try {
      const data = await fetch(`/api/notifications/admin/templates/${selected.key}/restore`, { method: "POST", headers: authHeaders() }).then(readJson);
      setSelected(data.template);
      setTemplates((current) => current.map((item) => item.key === data.template.key ? data.template : item));
      setMessage("Default template restored.");
    } catch (restoreError) { setError(restoreError.message); }
  };

  const saveRecipients = async () => {
    setBusy(true); setError(""); setMessage("");
    try {
      const values = recipients.split(/[\n,]/).map((value) => value.trim()).filter(Boolean);
      const data = await fetch("/api/notifications/admin/recipients", {
        method: "PUT",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ recipients: values }),
      }).then(readJson);
      setRecipients(data.recipients.join("\n"));
      setMessage("Operations recipients saved.");
    } catch (saveError) { setError(saveError.message); } finally { setBusy(false); }
  };

  const saveWhatsappNumber = async () => {
    setBusy(true); setError(""); setMessage("");
    try {
      const data = await fetch("/api/system/whatsapp-contact", {
        method: "PUT",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ number: whatsappNumber }),
      }).then(readJson);
      setWhatsappNumber(data.number || "");
      setMessage("WhatsApp contact number saved.");
    } catch (saveError) { setError(saveError.message); } finally { setBusy(false); }
  };

  return (
    <section className="communications-centre ops-panel">
      <div className="ops-panel-heading">
        <div><div className="ops-eyebrow">COMMUNICATIONS</div><h2>Communications Centre</h2><p>Manage Resend templates, delivery status, test messages and operational recipients.</p></div>
      </div>
      {error && <div className="ops-error"><strong>Error</strong><span>{error}</span></div>}
      {message && <div className="ops-action-message">{message}</div>}
      <nav className="ops-tabs" aria-label="Communications sections">
        {[["templates", "Email templates"], ["logs", "Delivery logs"], ["configuration", "Configuration & recipients"]].map(([key, label]) => <button key={key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>{label}</button>)}
      </nav>

      {tab === "templates" && <div className="communications-centre__templates">
        <div className="communications-centre__list">
          {templates.map((template) => <button key={template.key} className={selected?.key === template.key ? "is-active" : ""} onClick={() => { setSelected({ ...template }); setPreview(null); }}><span>{template.category}</span><strong>{template.name}</strong><small>{template.essential ? "Essential" : template.enabled ? "Enabled" : "Disabled"}</small></button>)}
        </div>
        <div className="communications-centre__editor">
          {!selected ? <div className="ops-table-message">Select an email template.</div> : <form className="ops-update-form" onSubmit={saveTemplate}>
            <div><span className="ops-eyebrow">{selected.category.toUpperCase()}</span><h3>{selected.name}</h3></div>
            <label>Subject<input value={selected.subject} onChange={(event) => setSelected({ ...selected, subject: event.target.value })} maxLength={200} /></label>
            <label>Message<textarea rows={12} value={selected.text} onChange={(event) => setSelected({ ...selected, text: event.target.value })} maxLength={20000} /></label>
            <p className="account-muted">Allowed variables: {selected.variables.map((item) => `{{${item}}}`).join(", ") || "None"}</p>
            {!selected.essential && <label className="account-toggle"><input type="checkbox" checked={selected.enabled} onChange={(event) => setSelected({ ...selected, enabled: event.target.checked })} /> Enable this notification</label>}
            <div className="ops-form-actions">
              <button className="ops-submit-button" disabled={busy}>Save template</button>
              <button type="button" className="ops-secondary-button" onClick={previewTemplate}>Preview</button>
              <button type="button" className="ops-secondary-button" onClick={restoreTemplate}>Restore default</button>
            </div>
            <div className="communications-centre__test">
              <label>Send test to<input type="email" value={testEmail} onChange={(event) => setTestEmail(event.target.value)} placeholder="email@example.com" /></label>
              <button type="button" className="ops-secondary-button" onClick={testTemplate} disabled={busy || !testEmail}>Send test email</button>
            </div>
            {preview && <div className="communications-centre__preview"><strong>{preview.subject}</strong><p>{preview.text}</p></div>}
          </form>}
        </div>
      </div>}

      {tab === "logs" && <div className="communications-centre__logs">
        <div className="ops-toolbar">
          <select className="ops-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>{["all", "queued", "processing", "accepted", "delivered", "retry", "failed", "bounced", "complained", "disabled"].map((value) => <option key={value} value={value}>{value}</option>)}</select>
          <select className="ops-filter" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>{["all", "security", "booking", "shipment", "payment", "support", "operations"].map((value) => <option key={value} value={value}>{value}</option>)}</select>
        </div>
        <div className="ops-table-wrap"><table className="ops-table"><thead><tr><th>DATE</th><th>RECIPIENT</th><th>SUBJECT</th><th>CATEGORY</th><th>REFERENCE</th><th>STATUS</th><th>RESEND ID</th></tr></thead><tbody>{logs.map((log) => <tr key={log._id}><td>{new Date(log.createdAt).toLocaleString()}</td><td>{log.recipient}</td><td>{log.subject}</td><td>{log.category}</td><td>{log.reference || "—"}</td><td><span className={`ops-status ${log.status === "delivered" ? "status-delivered" : ""}`}>{log.status}</span></td><td className="ops-tx-hash">{log.providerId || log.failureReason || "—"}</td></tr>)}</tbody></table></div>
      </div>}

      {tab === "configuration" && <div className="communications-centre__configuration">
        <section className="fx-settings__card">
          <h2>Email provider</h2>
          <p>Resend is configured entirely on the server. API keys are never displayed.</p>
          <dl className="fx-settings__details"><div><dt>Provider</dt><dd>Resend</dd></div><div><dt>Configured</dt><dd>{configuration?.configured ? "Yes" : "No"}</dd></div><div><dt>Delivery enabled</dt><dd>{configuration?.enabled ? "Yes" : "No"}</dd></div>{Object.entries(configuration?.identities || {}).map(([key, ready]) => <div key={key}><dt>{key}</dt><dd>{ready ? "Configured" : "Missing sender"}</dd></div>)}</dl>
        </section>
        <section className="fx-settings__card">
          <h2>Operations recipients</h2>
          <p>Enter one email per line. These recipients receive important internal alerts.</p>
          <label>Recipients<textarea rows={5} value={recipients} onChange={(event) => setRecipients(event.target.value)} /></label>
          <button className="ops-submit-button" onClick={saveRecipients} disabled={busy}>Save recipients</button>
        </section>
        <section className="fx-settings__card">
          <h2>WhatsApp contact</h2>
          <p>Public company WhatsApp number. Enter digits only in international format, without the leading +.</p>
          <label>WhatsApp number<input inputMode="tel" value={whatsappNumber} onChange={(event) => setWhatsappNumber(event.target.value.replace(/[^\d]/g, ""))} maxLength={15} placeholder="971501234567" /></label>
          <button className="ops-submit-button" onClick={saveWhatsappNumber} disabled={busy}>Save WhatsApp number</button>
        </section>
      </div>}
    </section>
  );
}

import { useCallback, useEffect, useState } from "react";
import { authFetch } from "../utils/authClient.js";
import "../operations.css";

const API = "/api/payments";
const operationsFetch = (url, options = {}) => authFetch(url, options, "operations");

function PaymentConfigPanel({ authHeaders }) {
  const [activeTab, setActiveTab] = useState("bank-accounts");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Bank Accounts
  const [bankAccounts, setBankAccounts] = useState([]);
  const [bankAccountForm, setBankAccountForm] = useState({
    bankName: "",
    accountHolderName: "",
    accountNumber: "",
    iban: "",
    swiftBic: "",
    bankCountry: "",
    supportedCurrency: "AED",
    paymentInstructions: "",
    status: "active",
    availableCountries: [],
    minAmount: 0,
    maxAmount: "",
    displayOrder: 0,
  });
  const [editingBankAccount, setEditingBankAccount] = useState(null);

  // Crypto Configs
  const [cryptoConfigs, setCryptoConfigs] = useState([]);
  const [cryptoForm, setCryptoForm] = useState({
    asset: "BTC",
    network: "",
    receivingAddress: "",
    conversionRate: "",
    qrCodeUrl: "",
    supportedCurrency: "AED",
    minAmount: 0,
    maxAmount: "",
    requiredConfirmations: 1,
    paymentExpiryMinutes: 60,
    status: "active",
    availableCountries: [],
    customerInstructions: "",
    displayOrder: 0,
  });
  const [editingCryptoConfig, setEditingCryptoConfig] = useState(null);

  // Quick Banking Methods
  const [quickMethods, setQuickMethods] = useState([]);
  const [quickMethodForm, setQuickMethodForm] = useState({
    serviceName: "",
    countryAvailability: [],
    supportedCurrencies: [],
    accountDetails: "",
    customerInstructions: "",
    minAmount: 0,
    maxAmount: "",
    evidenceRequired: true,
    status: "active",
    displayOrder: 0,
  });
  const [editingQuickMethod, setEditingQuickMethod] = useState(null);

  // ATM Deposit Configs
  const [atmConfigs, setAtmConfigs] = useState([]);
  const [atmForm, setAtmForm] = useState({
    bankName: "",
    accountHolderName: "",
    accountNumber: "",
    bankCountry: "",
    supportedCurrency: "AED",
    depositInstructions: "",
    supportedAtmNetworks: [],
    minAmount: 0,
    maxAmount: "",
    status: "active",
    availableCountries: [],
    displayOrder: 0,
  });
  const [editingAtmConfig, setEditingAtmConfig] = useState(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [banks, cryptos, quicks, atms] = await Promise.all([
        operationsFetch(`${API}/config/bank-accounts`, { headers: authHeaders() }).then(r => r.json()),
        operationsFetch(`${API}/config/crypto`, { headers: authHeaders() }).then(r => r.json()),
        operationsFetch(`${API}/config/quick-banking`, { headers: authHeaders() }).then(r => r.json()),
        operationsFetch(`${API}/config/atm-deposit`, { headers: authHeaders() }).then(r => r.json()),
      ]);
      if (banks.success) setBankAccounts(banks.accounts);
      if (cryptos.success) setCryptoConfigs(cryptos.configs);
      if (quicks.success) setQuickMethods(quicks.methods);
      if (atms.success) setAtmConfigs(atms.configs);
    } catch (err) {
      setError(err.message || "Failed to load payment configurations.");
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      if (!mounted) return;
      await fetchAll();
    };
    load();
    return () => { mounted = false; };
  }, [fetchAll]);

  const handleSubmit = async (endpoint, data, isEdit, id, formState, setFormState, setEditing) => {
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const url = isEdit ? `${API}/config/${endpoint}/${id}` : `${API}/config/${endpoint}`;
      const method = isEdit ? "PUT" : "POST";
      const response = await operationsFetch(url, {
        method,
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Operation failed");
      setSuccess(isEdit ? "Updated successfully" : "Created successfully");
      fetchAll();
      setFormState(getInitialFormState(endpoint));
      setEditing(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (endpoint, id) => {
    if (!window.confirm("Are you sure you want to delete this configuration?")) return;
    setLoading(true);
    setError("");
    try {
      const response = await operationsFetch(`${API}/config/${endpoint}/${id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Delete failed");
      setSuccess("Deleted successfully");
      fetchAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const getInitialFormState = (endpoint) => {
    switch (endpoint) {
      case "bank-accounts":
        return {
          bankName: "",
          accountHolderName: "",
          accountNumber: "",
          iban: "",
          swiftBic: "",
          bankCountry: "",
          supportedCurrency: "AED",
          paymentInstructions: "",
          status: "active",
          availableCountries: [],
          minAmount: 0,
          maxAmount: "",
          displayOrder: 0,
        };
      case "crypto":
        return {
          asset: "BTC",
          network: "",
          receivingAddress: "",
          conversionRate: "",
          qrCodeUrl: "",
          supportedCurrency: "AED",
          minAmount: 0,
          maxAmount: "",
          requiredConfirmations: 1,
          paymentExpiryMinutes: 60,
          status: "active",
          availableCountries: [],
          customerInstructions: "",
          displayOrder: 0,
        };
      case "quick-banking":
        return {
          serviceName: "",
          countryAvailability: [],
          supportedCurrencies: [],
          accountDetails: "",
          customerInstructions: "",
          minAmount: 0,
          maxAmount: "",
          evidenceRequired: true,
          status: "active",
          displayOrder: 0,
        };
      case "atm-deposit":
        return {
          bankName: "",
          accountHolderName: "",
          accountNumber: "",
          bankCountry: "",
          supportedCurrency: "AED",
          depositInstructions: "",
          supportedAtmNetworks: [],
          minAmount: 0,
          maxAmount: "",
          status: "active",
          availableCountries: [],
          displayOrder: 0,
        };
      default:
        return {};
    }
  };

  const startEdit = (item, formState, setFormState, setEditing) => {
    setFormState({ ...item });
    setEditing(item._id);
  };

  const cancelEdit = (setFormState, setEditing, endpoint) => {
    setFormState(getInitialFormState(endpoint));
    setEditing(null);
  };

  const renderBankAccounts = () => (
    <div className="ops-panel">
      <div className="ops-panel-heading">
        <div>
          <div className="ops-eyebrow">BANK ACCOUNTS</div>
          <h2>RIHLA Bank Accounts</h2>
          <p>Configure bank accounts for customer bank transfer payments.</p>
        </div>
        <button className="ops-refresh-button" onClick={fetchAll} disabled={loading}>
          ↻ Refresh
        </button>
      </div>

      {editingBankAccount || bankAccounts.length === 0 ? (
        <form className="ops-update-form" onSubmit={e => { e.preventDefault(); handleSubmit("bank-accounts", bankAccountForm, !!editingBankAccount, editingBankAccount, bankAccountForm, setBankAccountForm, setEditingBankAccount); }}>
          <div className="ops-form-grid">
            <label>
              <span>Bank Name *</span>
              <input required value={bankAccountForm.bankName} onChange={e => setBankAccountForm({ ...bankAccountForm, bankName: e.target.value })} />
            </label>
            <label>
              <span>Account Holder Name *</span>
              <input required value={bankAccountForm.accountHolderName} onChange={e => setBankAccountForm({ ...bankAccountForm, accountHolderName: e.target.value })} />
            </label>
            <label>
              <span>Account Number *</span>
              <input required value={bankAccountForm.accountNumber} onChange={e => setBankAccountForm({ ...bankAccountForm, accountNumber: e.target.value })} />
            </label>
            <label>
              <span>IBAN</span>
              <input value={bankAccountForm.iban} onChange={e => setBankAccountForm({ ...bankAccountForm, iban: e.target.value })} />
            </label>
            <label>
              <span>SWIFT/BIC</span>
              <input value={bankAccountForm.swiftBic} onChange={e => setBankAccountForm({ ...bankAccountForm, swiftBic: e.target.value })} />
            </label>
            <label>
              <span>Bank Country *</span>
              <input required value={bankAccountForm.bankCountry} onChange={e => setBankAccountForm({ ...bankAccountForm, bankCountry: e.target.value.toUpperCase() })} placeholder="AE, US, GB" />
            </label>
            <label>
              <span>Supported Currency *</span>
              <input required value={bankAccountForm.supportedCurrency} onChange={e => setBankAccountForm({ ...bankAccountForm, supportedCurrency: e.target.value.toUpperCase() })} placeholder="AED, USD, EUR" />
            </label>
            <label>
              <span>Payment Instructions</span>
              <textarea value={bankAccountForm.paymentInstructions} onChange={e => setBankAccountForm({ ...bankAccountForm, paymentInstructions: e.target.value })} rows={3} />
            </label>
            <label>
              <span>Status</span>
              <select value={bankAccountForm.status} onChange={e => setBankAccountForm({ ...bankAccountForm, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label>
              <span>Available Countries (comma-separated)</span>
              <input value={bankAccountForm.availableCountries.join(", ")} onChange={e => setBankAccountForm({ ...bankAccountForm, availableCountries: e.target.value.split(",").map(c => c.trim().toUpperCase()).filter(Boolean) })} placeholder="AE, US, GB" />
            </label>
            <label>
              <span>Min Amount</span>
              <input type="number" min="0" step="0.01" value={bankAccountForm.minAmount} onChange={e => setBankAccountForm({ ...bankAccountForm, minAmount: Number(e.target.value) || 0 })} />
            </label>
            <label>
              <span>Max Amount</span>
              <input type="number" min="0" step="0.01" value={bankAccountForm.maxAmount} onChange={e => setBankAccountForm({ ...bankAccountForm, maxAmount: e.target.value })} placeholder="Optional" />
            </label>
            <label>
              <span>Display Order</span>
              <input type="number" min="0" value={bankAccountForm.displayOrder} onChange={e => setBankAccountForm({ ...bankAccountForm, displayOrder: Number(e.target.value) || 0 })} />
            </label>
          </div>
          <div className="ops-form-actions">
            <button type="submit" className="ops-submit-button" disabled={loading}>
              {editingBankAccount ? "Update" : "Create"} Bank Account
            </button>
            {editingBankAccount && (
              <button type="button" className="ops-secondary-button" onClick={() => cancelEdit(setBankAccountForm, setEditingBankAccount, "bank-accounts")}>
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>BANK</th>
                <th>ACCOUNT</th>
                <th>COUNTRY</th>
                <th>CURRENCY</th>
                <th>STATUS</th>
                <th>COUNTRIES</th>
                <th>LIMITS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {bankAccounts.map(account => (
                <tr key={account._id}>
                  <td>{account.bankName}</td>
                  <td>{account.accountHolderName} · {account.accountNumber.slice(-4)}</td>
                  <td>{account.bankCountry}</td>
                  <td>{account.supportedCurrency}</td>
                  <td><span className={`ops-status ${account.status === "active" ? "status-confirmed" : "status-cancelled"}`}>{account.status}</span></td>
                  <td>{account.availableCountries.join(", ") || "—"}</td>
                  <td>{account.minAmount} – {account.maxAmount || "∞"} {account.supportedCurrency}</td>
                  <td>
                    <button className="ops-view-button" onClick={() => startEdit(account, setBankAccountForm, setEditingBankAccount)}>Edit</button>
                    <button className="ops-view-button" style={{marginLeft: "8px", color: "#c03939"}} onClick={() => handleDelete("bank-accounts", account._id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const renderCryptoConfigs = () => (
    <div className="ops-panel">
      <div className="ops-panel-heading">
        <div>
          <div className="ops-eyebrow">CRYPTO PAYMENTS</div>
          <h2>Cryptocurrency Configurations</h2>
          <p>Configure receiving addresses per asset and network.</p>
        </div>
        <button className="ops-refresh-button" onClick={fetchAll} disabled={loading}>↻ Refresh</button>
      </div>

      {editingCryptoConfig || cryptoConfigs.length === 0 ? (
        <form className="ops-update-form" onSubmit={e => { e.preventDefault(); handleSubmit("crypto", cryptoForm, !!editingCryptoConfig, editingCryptoConfig, cryptoForm, setCryptoForm, setEditingCryptoConfig); }}>
          <div className="ops-form-grid">
            <label>
              <span>Asset *</span>
              <select required value={cryptoForm.asset} onChange={e => setCryptoForm({ ...cryptoForm, asset: e.target.value })}>
                <option value="BTC">Bitcoin (BTC)</option>
                <option value="ETH">Ethereum (ETH)</option>
                <option value="USDC">USDC (ERC-20)</option>
                <option value="USDT">USDT (TRC-20)</option>
              </select>
            </label>
            <label>
              <span>Network *</span>
              <input required value={cryptoForm.network} onChange={e => setCryptoForm({ ...cryptoForm, network: e.target.value })} placeholder="Bitcoin mainnet, Ethereum mainnet, Tron mainnet" />
            </label>
            <label>
              <span>Receiving Address *</span>
              <input required value={cryptoForm.receivingAddress} onChange={e => setCryptoForm({ ...cryptoForm, receivingAddress: e.target.value })} />
            </label>
            <label>
              <span>QR Code URL</span>
              <input value={cryptoForm.qrCodeUrl} onChange={e => setCryptoForm({ ...cryptoForm, qrCodeUrl: e.target.value })} />
            </label>
            <label>
              <span>Quote currency value per coin</span>
              <input type="number" min="0.00000001" step="any" value={cryptoForm.conversionRate} onChange={e => setCryptoForm({ ...cryptoForm, conversionRate: e.target.value })} placeholder="For example AED value of 1 USDT" />
            </label>
            <label>
              <span>Supported Currency *</span>
              <input required value={cryptoForm.supportedCurrency} onChange={e => setCryptoForm({ ...cryptoForm, supportedCurrency: e.target.value.toUpperCase() })} placeholder="AED, USD" />
            </label>
            <label>
              <span>Min Amount</span>
              <input type="number" min="0" step="0.01" value={cryptoForm.minAmount} onChange={e => setCryptoForm({ ...cryptoForm, minAmount: Number(e.target.value) || 0 })} />
            </label>
            <label>
              <span>Max Amount</span>
              <input type="number" min="0" step="0.01" value={cryptoForm.maxAmount} onChange={e => setCryptoForm({ ...cryptoForm, maxAmount: e.target.value })} placeholder="Optional" />
            </label>
            <label>
              <span>Required Confirmations</span>
              <input type="number" min="0" value={cryptoForm.requiredConfirmations} onChange={e => setCryptoForm({ ...cryptoForm, requiredConfirmations: Number(e.target.value) || 1 })} />
            </label>
            <label>
              <span>Payment Expiry (minutes)</span>
              <input type="number" min="1" value={cryptoForm.paymentExpiryMinutes} onChange={e => setCryptoForm({ ...cryptoForm, paymentExpiryMinutes: Number(e.target.value) || 60 })} />
            </label>
            <label>
              <span>Status</span>
              <select value={cryptoForm.status} onChange={e => setCryptoForm({ ...cryptoForm, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label>
              <span>Available Countries (comma-separated)</span>
              <input value={cryptoForm.availableCountries.join(", ")} onChange={e => setCryptoForm({ ...cryptoForm, availableCountries: e.target.value.split(",").map(c => c.trim().toUpperCase()).filter(Boolean) })} placeholder="AE, US, GB" />
            </label>
            <label>
              <span>Customer Instructions</span>
              <textarea value={cryptoForm.customerInstructions} onChange={e => setCryptoForm({ ...cryptoForm, customerInstructions: e.target.value })} rows={3} />
            </label>
            <label>
              <span>Display Order</span>
              <input type="number" min="0" value={cryptoForm.displayOrder} onChange={e => setCryptoForm({ ...cryptoForm, displayOrder: Number(e.target.value) || 0 })} />
            </label>
          </div>
          <div className="ops-form-actions">
            <button type="submit" className="ops-submit-button" disabled={loading}>
              {editingCryptoConfig ? "Update" : "Create"} Crypto Config
            </button>
            {editingCryptoConfig && (
              <button type="button" className="ops-secondary-button" onClick={() => cancelEdit(setCryptoForm, setEditingCryptoConfig, "crypto")}>
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>ASSET</th>
                <th>NETWORK</th>
                <th>ADDRESS</th>
                <th>CURRENCY</th>
                <th>CONFIRMATIONS</th>
                <th>EXPIRY</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {cryptoConfigs.map(config => (
                <tr key={config._id}>
                  <td>{config.asset}</td>
                  <td>{config.network}</td>
                  <td className="ops-tx-hash">{config.receivingAddress}</td>
                  <td>{config.supportedCurrency}</td>
                  <td>{config.requiredConfirmations}</td>
                  <td>{config.paymentExpiryMinutes} min</td>
                  <td><span className={`ops-status ${config.status === "active" ? "status-confirmed" : "status-cancelled"}`}>{config.status}</span></td>
                  <td>
                    <button className="ops-view-button" onClick={() => startEdit(config, setCryptoForm, setEditingCryptoConfig)}>Edit</button>
                    <button className="ops-view-button" style={{marginLeft: "8px", color: "#c03939"}} onClick={() => handleDelete("crypto", config._id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const renderQuickMethods = () => (
    <div className="ops-panel">
      <div className="ops-panel-heading">
        <div>
          <div className="ops-eyebrow">QUICK BANKING</div>
          <h2>Quick Banking Methods</h2>
          <p>Configure Cash App, Chime, PayPal, and other services.</p>
        </div>
        <button className="ops-refresh-button" onClick={fetchAll} disabled={loading}>↻ Refresh</button>
      </div>

      {editingQuickMethod || quickMethods.length === 0 ? (
        <form className="ops-update-form" onSubmit={e => { e.preventDefault(); handleSubmit("quick-banking", quickMethodForm, !!editingQuickMethod, editingQuickMethod, quickMethodForm, setQuickMethodForm, setEditingQuickMethod); }}>
          <div className="ops-form-grid">
            <label>
              <span>Service Name *</span>
              <input required value={quickMethodForm.serviceName} onChange={e => setQuickMethodForm({ ...quickMethodForm, serviceName: e.target.value })} placeholder="Cash App, Chime, PayPal" />
            </label>
            <label>
              <span>Country Availability (comma-separated)</span>
              <input value={quickMethodForm.countryAvailability.join(", ")} onChange={e => setQuickMethodForm({ ...quickMethodForm, countryAvailability: e.target.value.split(",").map(c => c.trim().toUpperCase()).filter(Boolean) })} placeholder="US, AE, GB" />
            </label>
            <label>
              <span>Supported Currencies (comma-separated)</span>
              <input value={quickMethodForm.supportedCurrencies.join(", ")} onChange={e => setQuickMethodForm({ ...quickMethodForm, supportedCurrencies: e.target.value.split(",").map(c => c.trim().toUpperCase()).filter(Boolean) })} placeholder="USD, AED, EUR" />
            </label>
            <label>
              <span>Account Details</span>
              <input value={quickMethodForm.accountDetails} onChange={e => setQuickMethodForm({ ...quickMethodForm, accountDetails: e.target.value })} placeholder="Username, handle, or receiving details" />
            </label>
            <label>
              <span>Customer Instructions</span>
              <textarea value={quickMethodForm.customerInstructions} onChange={e => setQuickMethodForm({ ...quickMethodForm, customerInstructions: e.target.value })} rows={3} />
            </label>
            <label>
              <span>Min Amount</span>
              <input type="number" min="0" step="0.01" value={quickMethodForm.minAmount} onChange={e => setQuickMethodForm({ ...quickMethodForm, minAmount: Number(e.target.value) || 0 })} />
            </label>
            <label>
              <span>Max Amount</span>
              <input type="number" min="0" step="0.01" value={quickMethodForm.maxAmount} onChange={e => setQuickMethodForm({ ...quickMethodForm, maxAmount: e.target.value })} placeholder="Optional" />
            </label>
            <label>
              <span>Evidence Required</span>
              <select value={quickMethodForm.evidenceRequired} onChange={e => setQuickMethodForm({ ...quickMethodForm, evidenceRequired: e.target.value === "true" })}>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </label>
            <label>
              <span>Status</span>
              <select value={quickMethodForm.status} onChange={e => setQuickMethodForm({ ...quickMethodForm, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label>
              <span>Display Order</span>
              <input type="number" min="0" value={quickMethodForm.displayOrder} onChange={e => setQuickMethodForm({ ...quickMethodForm, displayOrder: Number(e.target.value) || 0 })} />
            </label>
          </div>
          <div className="ops-form-actions">
            <button type="submit" className="ops-submit-button" disabled={loading}>
              {editingQuickMethod ? "Update" : "Create"} Quick Banking Method
            </button>
            {editingQuickMethod && (
              <button type="button" className="ops-secondary-button" onClick={() => cancelEdit(setQuickMethodForm, setEditingQuickMethod, "quick-banking")}>
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>SERVICE</th>
                <th>COUNTRIES</th>
                <th>CURRENCIES</th>
                <th>DETAILS</th>
                <th>EVIDENCE</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {quickMethods.map(method => (
                <tr key={method._id}>
                  <td>{method.serviceName}</td>
                  <td>{method.countryAvailability.join(", ") || "—"}</td>
                  <td>{method.supportedCurrencies.join(", ") || "—"}</td>
                  <td>{method.accountDetails || "—"}</td>
                  <td>{method.evidenceRequired ? "Required" : "Optional"}</td>
                  <td><span className={`ops-status ${method.status === "active" ? "status-confirmed" : "status-cancelled"}`}>{method.status}</span></td>
                  <td>
                    <button className="ops-view-button" onClick={() => startEdit(method, setQuickMethodForm, setEditingQuickMethod)}>Edit</button>
                    <button className="ops-view-button" style={{marginLeft: "8px", color: "#c03939"}} onClick={() => handleDelete("quick-banking", method._id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const renderAtmConfigs = () => (
    <div className="ops-panel">
      <div className="ops-panel-heading">
        <div>
          <div className="ops-eyebrow">ATM DEPOSITS</div>
          <h2>ATM Cash Deposit Configurations</h2>
          <p>Configure bank accounts for cash deposits via ATM.</p>
        </div>
        <button className="ops-refresh-button" onClick={fetchAll} disabled={loading}>↻ Refresh</button>
      </div>

      {editingAtmConfig || atmConfigs.length === 0 ? (
        <form className="ops-update-form" onSubmit={e => { e.preventDefault(); handleSubmit("atm-deposit", atmForm, !!editingAtmConfig, editingAtmConfig, atmForm, setAtmForm, setEditingAtmConfig); }}>
          <div className="ops-form-grid">
            <label>
              <span>Bank Name *</span>
              <input required value={atmForm.bankName} onChange={e => setAtmForm({ ...atmForm, bankName: e.target.value })} />
            </label>
            <label>
              <span>Account Holder Name *</span>
              <input required value={atmForm.accountHolderName} onChange={e => setAtmForm({ ...atmForm, accountHolderName: e.target.value })} />
            </label>
            <label>
              <span>Account Number *</span>
              <input required value={atmForm.accountNumber} onChange={e => setAtmForm({ ...atmForm, accountNumber: e.target.value })} />
            </label>
            <label>
              <span>Bank Country *</span>
              <input required value={atmForm.bankCountry} onChange={e => setAtmForm({ ...atmForm, bankCountry: e.target.value.toUpperCase() })} placeholder="AE, US, GB" />
            </label>
            <label>
              <span>Supported Currency *</span>
              <input required value={atmForm.supportedCurrency} onChange={e => setAtmForm({ ...atmForm, supportedCurrency: e.target.value.toUpperCase() })} placeholder="AED, USD" />
            </label>
            <label>
              <span>Deposit Instructions</span>
              <textarea value={atmForm.depositInstructions} onChange={e => setAtmForm({ ...atmForm, depositInstructions: e.target.value })} rows={3} />
            </label>
            <label>
              <span>Supported ATM Networks (comma-separated)</span>
              <input value={atmForm.supportedAtmNetworks.join(", ")} onChange={e => setAtmForm({ ...atmForm, supportedAtmNetworks: e.target.value.split(",").map(c => c.trim()).filter(Boolean) })} placeholder="Visa, Mastercard, UnionPay" />
            </label>
            <label>
              <span>Min Amount</span>
              <input type="number" min="0" step="0.01" value={atmForm.minAmount} onChange={e => setAtmForm({ ...atmForm, minAmount: Number(e.target.value) || 0 })} />
            </label>
            <label>
              <span>Max Amount</span>
              <input type="number" min="0" step="0.01" value={atmForm.maxAmount} onChange={e => setAtmForm({ ...atmForm, maxAmount: e.target.value })} placeholder="Optional" />
            </label>
            <label>
              <span>Status</span>
              <select value={atmForm.status} onChange={e => setAtmForm({ ...atmForm, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label>
              <span>Available Countries (comma-separated)</span>
              <input value={atmForm.availableCountries.join(", ")} onChange={e => setAtmForm({ ...atmForm, availableCountries: e.target.value.split(",").map(c => c.trim().toUpperCase()).filter(Boolean) })} placeholder="AE, US, GB" />
            </label>
            <label>
              <span>Display Order</span>
              <input type="number" min="0" value={atmForm.displayOrder} onChange={e => setAtmForm({ ...atmForm, displayOrder: Number(e.target.value) || 0 })} />
            </label>
          </div>
          <div className="ops-form-actions">
            <button type="submit" className="ops-submit-button" disabled={loading}>
              {editingAtmConfig ? "Update" : "Create"} ATM Config
            </button>
            {editingAtmConfig && (
              <button type="button" className="ops-secondary-button" onClick={() => cancelEdit(setAtmForm, setEditingAtmConfig, "atm-deposit")}>
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>BANK</th>
                <th>ACCOUNT</th>
                <th>COUNTRY</th>
                <th>CURRENCY</th>
                <th>NETWORKS</th>
                <th>LIMITS</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {atmConfigs.map(config => (
                <tr key={config._id}>
                  <td>{config.bankName}</td>
                  <td>{config.accountHolderName} · {config.accountNumber.slice(-4)}</td>
                  <td>{config.bankCountry}</td>
                  <td>{config.supportedCurrency}</td>
                  <td>{config.supportedAtmNetworks.join(", ") || "—"}</td>
                  <td>{config.minAmount} – {config.maxAmount || "∞"} {config.supportedCurrency}</td>
                  <td><span className={`ops-status ${config.status === "active" ? "status-confirmed" : "status-cancelled"}`}>{config.status}</span></td>
                  <td>
                    <button className="ops-view-button" onClick={() => startEdit(config, setAtmForm, setEditingAtmConfig)}>Edit</button>
                    <button className="ops-view-button" style={{marginLeft: "8px", color: "#c03939"}} onClick={() => handleDelete("atm-deposit", config._id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  return (
    <section className="ops-panel">
      <div className="ops-panel-heading">
        <div>
          <div className="ops-eyebrow">PAYMENT CONFIGURATION</div>
          <h2>Manage Payment Methods</h2>
          <p>Configure bank accounts, crypto, quick banking, and ATM deposits available to customers.</p>
        </div>
      </div>

      {error && <div className="ops-error"><strong>Error</strong><span>{error}</span></div>}
      {success && <div className="ops-action-message">{success}</div>}

      <div className="ops-tabs">
        <button className={activeTab === "bank-accounts" ? "active" : ""} onClick={() => setActiveTab("bank-accounts")}>
          <span>▣</span> Bank Accounts
        </button>
        <button className={activeTab === "crypto" ? "active" : ""} onClick={() => setActiveTab("crypto")}>
          <span>₿</span> Crypto
        </button>
        <button className={activeTab === "quick-banking" ? "active" : ""} onClick={() => setActiveTab("quick-banking")}>
          <span>⚡</span> Quick Banking
        </button>
        <button className={activeTab === "atm-deposit" ? "active" : ""} onClick={() => setActiveTab("atm-deposit")}>
          <span>🏧</span> ATM Deposits
        </button>
      </div>

      {activeTab === "bank-accounts" && renderBankAccounts()}
      {activeTab === "crypto" && renderCryptoConfigs()}
      {activeTab === "quick-banking" && renderQuickMethods()}
      {activeTab === "atm-deposit" && renderAtmConfigs()}
    </section>
  );
}

export default PaymentConfigPanel;
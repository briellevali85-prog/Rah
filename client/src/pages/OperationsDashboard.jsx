import { useCallback, useEffect, useRef, useState } from "react";
import ShipmentRouteBuilder from "../components/ShipmentRouteBuilder.jsx";
import LocationManager from "../components/LocationManager.jsx";
import ExchangeRateSettings from "../components/ExchangeRateSettings.jsx";
import SupportInbox from "../components/SupportInbox.jsx";
import "../operations.css";

const API = "/api/shipments";
const AUTH_API = "/api/auth";
const TOKEN_KEY = "rihla_operations_token";

const STATUS_OPTIONS = [
  "pending",
  "confirmed",
  "picked_up",
  "in_transit",
  "customs_clearance",
  "out_for_delivery",
  "delivered",
  "failed_delivery",
  "on_hold",
  "cancelled"
];

// One entry per box in the shipment flow. Several share an eventCode, because
// the database accepts only a fixed list of codes.
const step = (value, eventCode, nextStatus, label, description) => ({
  value, eventCode, nextStatus, label, title: label, description
});

const STEPS = Object.fromEntries([
  step("confirm", "shipment_confirmed", "confirmed", "Booking confirmed", "Your booking is confirmed and awaiting pickup."),
  step("pickup", "pickup_completed", "picked_up", "Pickup completed", "Your shipment has been collected."),
  step("origin", "origin_facility_arrival", "in_transit", "Arrived at origin branch", "Your shipment has arrived at our origin branch."),

  // Domestic
  step("distribution", "facility_departure", "in_transit", "In domestic distribution", "Your shipment is moving through our domestic network."),
  step("local_facility", "destination_facility_arrival", "in_transit", "Arrived at local delivery facility", "Your shipment has arrived at the local delivery facility."),

  // Export
  step("export_customs", "customs_processing", "customs_clearance", "Export customs processing", "Your shipment is going through export customs."),
  step("export_released", "customs_released", "in_transit", "Cleared export customs", "Your shipment has cleared export customs."),
  step("terminal", "international_dispatch", "in_transit", "At international cargo terminal", "Your shipment is at the international cargo terminal."),

  // Transit (optional)
  step("transit_customs", "customs_processing", "customs_clearance", "Transit customs processing", "Your shipment is going through transit customs."),
  step("transit_released", "customs_released", "in_transit", "Cleared transit customs", "Your shipment has cleared transit customs."),

  // Import
  step("gateway", "destination_country_arrival", "in_transit", "Arrived at destination gateway", "Your shipment has arrived in the destination country."),
  step("import_customs", "customs_processing", "customs_clearance", "Import customs processing", "Your shipment is going through import customs."),
  step("import_released", "customs_released", "in_transit", "Cleared import customs", "Your shipment has cleared import customs."),
  step("destination_facility", "destination_facility_arrival", "in_transit", "Arrived at destination RIHLA facility", "Your shipment has arrived at our destination facility."),

  // Delivery
  step("out", "out_for_delivery", "out_for_delivery", "Out for delivery", "Your shipment is out for delivery."),
  step("attempted", "delivery_attempted", "failed_delivery", "Delivery attempted", "We attempted delivery but could not complete it."),
  step("delivered", "delivered", "delivered", "Delivered to recipient", "Your shipment has been delivered."),
  step("cancel", "shipment_cancelled", "cancelled", "Shipment cancelled", "Your shipment has been cancelled."),
  step("hold", "hold_placed", "on_hold", "Place shipment on hold", "Your shipment is temporarily on hold. Further updates will be provided after review.")
].map(item => [item.value, item]));

// Where a shipment is when its history has no matching event.
const EVENT_FOR_STATUS = {
  confirmed: "shipment_confirmed",
  picked_up: "pickup_completed",
  in_transit: "facility_departure",
  customs_clearance: "customs_processing",
  out_for_delivery: "out_for_delivery",
  failed_delivery: "delivery_attempted"
};

// The possible next steps. The first is the normal one; the rest are branches.
function getNextMilestones(shipment) {
  const { status, activeHold, trackingHistory = [], route } = shipment;
  if (activeHold || ["delivered", "cancelled", "on_hold"].includes(status)) {
    return [];
  }

  const country = place => String(place?.country || "").trim().toLowerCase();
  const international = country(route?.origin) !== country(route?.destination);
  const published = new Set(trackingHistory.map(event => event.eventCode));

  // Which customs checkpoint the shipment is at, or heading to.
  const leg = published.has("destination_country_arrival")
    ? "import"
    : published.has("international_dispatch")
    ? "transit"
    : "export";

  const latest = [...trackingHistory]
    .reverse()
    .find(event =>
      Object.values(STEPS).some(
        item => item.eventCode === event.eventCode && item.nextStatus === status
      )
    );
  const stage = latest?.eventCode || EVENT_FOR_STATUS[status];

  const afterBranch = !international
    ? ["distribution"]
    : leg === "export"
    ? ["export_customs"]
    : leg === "transit"
    ? ["gateway"]
    : ["import_customs"];

  const next = {
    shipment_confirmed: ["pickup"],
    pickup_completed: ["origin"],
    origin_facility_arrival: afterBranch,
    facility_processed: afterBranch,
    facility_departure: international ? afterBranch : ["local_facility"],
    transit_hub_arrival: international ? afterBranch : ["local_facility"],
    customs_processing: [`${leg}_released`],
    customs_released:
      leg === "export" ? ["terminal"]
      : leg === "transit" ? ["gateway"]
      : ["destination_facility"],
    international_dispatch: ["gateway", "transit_customs"],
    destination_country_arrival: ["import_customs"],
    destination_facility_arrival: ["out"],
    delivery_preparation: ["out"],
    out_for_delivery: ["delivered", "attempted"],
    delivery_attempted: ["out"]
  };

  const ids = stage ? next[stage] || [] : ["confirm"];
  if (["pending", "confirmed"].includes(status)) ids.push("cancel");

  const options = ids.map(id => STEPS[id]);
  options.push(STEPS.hold);
  return options;
}

// Next steps along the saved hub route. Falls back to the country rules without one.
function getRouteMilestones(shipment) {
  const { status, activeHold, trackingHistory = [], plannedStops: stops = [] } = shipment;
  if (stops.length < 2) return getNextMilestones(shipment);
  if (activeHold || ["delivered", "cancelled", "on_hold"].includes(status)) return [];

  const clean = text => String(text || "").trim().toLowerCase();
  const sequence = [];
  const add = (base, key, title, stop, extra) => {
    sequence.push({
      ...STEPS[base], value: key, label: title, title,
      city: stop?.city || "",
      routePlanId: shipment.activeRoutePlanId || shipment.routePlanId || null,
      routeStopSequence: stop?.sequence || null,
      ...extra
    });
  };
  const addCustoms = (stop, index, kind, optional) => {
    const word = { export: "Export", transit: "Transit", import: "Import" }[kind];
    const group = `${index}-customs`;
    add(`${kind}_customs`, group, `${word} customs processing, ${stop.city}`, stop, { group, optional });
    add(`${kind}_released`, `${group}-released`, `Cleared ${kind} customs, ${stop.city}`, stop, { group, optional });
  };

  add("confirm", "confirm", "Booking confirmed", stops[0]);
  add("pickup", "pickup", "Pickup completed", stops[0]);

  stops.forEach((stop, index) => {
    const last = index === stops.length - 1;
    const base = index === 0 ? "origin"
      : last ? "destination_facility"
      : stop.customs === "import" ? "gateway"
      : "origin";
    add(base, `${index}-arrive`, `Arrived at ${stop.name}`, stop, {
      description: `Your shipment has arrived at ${stop.name}.`,
      ...(index > 0 && base === "origin" && { eventCode: "transit_hub_arrival" })
    });

    if (stop.customs) addCustoms(stop, index, stop.customs, stop.customs === "transit");

    if (!last) {
      const abroad = clean(stops[index + 1].country) !== clean(stop.country);
      add(abroad ? "terminal" : "distribution", `${index}-depart`, `Departed ${stop.name}`, stop,
        { description: `Your shipment has departed ${stop.name}.` });
    }
  });
  add("out", "out", "Out for delivery", stops[stops.length - 1]);

  // Find how far along the route the published history has reached.
  let position = -1;
  for (const event of trackingHistory) {
    const found = sequence.findIndex((item, index) =>
      index > position &&
      item.eventCode === event.eventCode &&
      (
        (event.routePlanId === undefined && event.routeStopSequence === undefined)
          ? (!event.mapDistrict || !item.city || clean(item.city) === clean(event.mapDistrict))
          : (
              (!event.routePlanId || event.routePlanId === item.routePlanId)
              && Number(event.routeStopSequence) === Number(item.routeStopSequence)
            )
      )
    );
    if (found !== -1) position = found;
  }
  const atLeast = key => {
    position = Math.max(position, sequence.findIndex(item => item.value === key));
  };
  if (status === "confirmed") atLeast("confirm");
  if (["picked_up", "in_transit", "customs_clearance"].includes(status)) atLeast("pickup");

  const end = sequence[sequence.length - 1];
  const finish = id => ({
    ...STEPS[id],
    city: end.city,
    routePlanId: shipment.activeRoutePlanId || null,
    routeStopSequence: stops.at(-1)?.sequence || null
  });

  if (status === "out_for_delivery") return [
    finish("delivered"),
    finish("attempted"),
    { ...STEPS.hold, ...finish("hold") },
  ];
  if (status === "failed_delivery") return [end, { ...STEPS.hold, ...finish("hold") }];

  const current = sequence[position];
  if (status === "customs_clearance" && current?.group) {
    const released = sequence.find(item => item.value === `${current.group}-released`);
    return [released, { ...STEPS.hold, city: current.city, routePlanId: current.routePlanId, routeStopSequence: current.routeStopSequence }];
  }

  const next = sequence[position + 1];
  const options = next ? [next] : [];
  // Transit customs only applies sometimes, so also offer carrying on without it.
  if (next?.optional) {
    options.unshift(sequence.slice(position + 1).find(item => !item.optional));
  }
  if (["pending", "confirmed"].includes(status)) options.push(STEPS.cancel);
  options.push({
    ...STEPS.hold,
    city: current?.city || stops[0]?.city || "",
    routePlanId: current?.routePlanId || shipment.activeRoutePlanId || null,
    routeStopSequence: current?.routeStopSequence || stops[0]?.sequence || null,
  });
  return options;
}

const formatStatus = (status = "") =>
  String(status)
    .replaceAll("_", " ")
    .replace(/\b\w/g, letter => letter.toUpperCase());

const formatDate = date => {
  if (!date) return "Not available";

  return new Date(date).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short"
  });
};

const getStatusClass = status =>
  `status-${(status || "").replaceAll("_", "-")}`;

// Crypto needs a submitted hash first; other methods are confirmed while pending.
const canConfirmPayment = (provider, status) =>
  provider === "crypto" ? status === "manual_review" : status === "pending";

// Returns false if staff cancel the prompt.
async function confirmPayment(authHeaders, trackingNumber, provider, txHash) {
  const notes = window.prompt(
    `Confirm payment for ${trackingNumber}.\nDescribe how you verified it (at least 10 characters):`
  );
  if (notes === null) return false;

  const response = await fetch(`/api/payments/${encodeURIComponent(trackingNumber)}/confirm`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({
      confirm: true,
      verificationNotes: notes.trim(),
      ...(provider === "crypto" ? { txHash: txHash || "" } : {})
    })
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || "Failed to confirm payment.");
  }
  return true;
}

function PaymentsPanel({ authHeaders, refreshKey }) {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState("");
  const [notice, setNotice] = useState("");

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API.replace("/shipments", "/payments")}/pending`, {
        headers: authHeaders()
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load pending payments.");
      }
      setPayments(data.payments || []);
    } catch (err) {
      setError(err.message || "Failed to load pending payments.");
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`${API.replace("/shipments", "/payments")}/pending`, {
          headers: authHeaders()
        });
        const data = await response.json();
        if (!mounted) return;
        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to load pending payments.");
        }
        setPayments(data.payments || []);
      } catch (err) {
        if (mounted) setError(err.message || "Failed to load pending payments.");
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, [authHeaders, refreshKey]);

  const handleConfirmPayment = async (payment) => {
    setConfirming(payment.trackingNumber);
    setError("");
    setNotice("");
    const removeRow = () =>
      setPayments(current =>
        current.filter(item => item.trackingNumber !== payment.trackingNumber)
      );
    try {
      const confirmed = await confirmPayment(
        authHeaders,
        payment.trackingNumber,
        payment.paymentProvider,
        payment.cryptoTransactionHash
      );
      if (confirmed) {
        removeRow();
        setNotice(`${payment.trackingNumber} marked as paid.`);
      }
    } catch (err) {
      // Someone already completed it, so it no longer belongs in this list.
      if (err.message?.includes("already has a completed payment")) {
        removeRow();
        setNotice(`${payment.trackingNumber} was already completed and has been removed.`);
      } else {
        setError(err.message || "Failed to confirm payment.");
      }
    } finally {
      setConfirming("");
    }
  };

  const formatPaymentStatus = (status) => {
    if (!status) return "—";
    return status.replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase());
  };

  if (loading) {
    return (
      <section className="ops-panel">
        <div className="ops-panel-heading">
          <div>
            <div className="ops-eyebrow">PAYMENTS</div>
            <h2>Pending Payments</h2>
            <p>Shipments awaiting payment confirmation (all methods).</p>
          </div>

        </div>
        <div className="ops-table-message">Loading pending payments...</div>
      </section>
    );
  }

  return (
    <section className="ops-panel">
      <div className="ops-panel-heading">
        <div>
          <div className="ops-eyebrow">PAYMENTS</div>
          <h2>Pending Payments</h2>
          <p>Shipments awaiting payment confirmation (all methods).</p>
        </div>
        <button
          className="ops-refresh-button"
          onClick={fetchPayments}
          disabled={loading}
        >
          ↻ {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="ops-error">
          <strong>Error</strong>
          <span>{error}</span>
          <button onClick={fetchPayments}>Try again</button>
        </div>
      )}

      {notice && <div className="ops-action-message">{notice}</div>}

      {payments.length === 0 ? (
        <div className="ops-table-message">
          No shipments with pending payments found.
        </div>
      ) : (
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>TRACKING NUMBER</th>
                <th>SERVICE</th>
                <th>ORIGIN</th>
                <th>DESTINATION</th>
                <th>SHIPMENT STATUS</th>
                <th>PAYMENT STATUS</th>
                <th>PAYMENT METHOD</th>
                <th>AMOUNT</th>
                <th>CURRENCY</th>
                <th>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {payments.map(payment => (
                <tr key={payment.trackingNumber}>
                  <td>
                    <strong className="ops-tracking-number">{payment.trackingNumber}</strong>
                  </td>
                  <td>
                    <span className="ops-service">{formatStatus(payment.service)}</span>
                  </td>
                  <td>
                    {payment.route?.origin?.city}, {payment.route?.origin?.country}
                  </td>
                  <td>
                    {payment.route?.destination?.city}, {payment.route?.destination?.country}
                  </td>
                  <td>
                    <span className={`ops-status ${getStatusClass(payment.status)}`}>
                      {formatStatus(payment.status)}
                    </span>
                  </td>
                  <td>
                    <span className={`ops-status ${getStatusClass(payment.paymentStatus || "pending")}`}>
                      {formatPaymentStatus(payment.paymentStatus || "pending")}
                    </span>
                  </td>
                  <td>{payment.paymentProvider || "—"}</td>
                  <td>
                    {payment.cryptoAmount
                      ? `${payment.cryptoAmount} ${payment.cryptoAsset}`
                      : payment.quoteAmount
                      ? `${payment.quoteAmount} ${payment.quoteCurrency}`
                      : "—"}
                  </td>
                  <td>{payment.quoteCurrency || "—"}</td>
                  <td>
                    {canConfirmPayment(payment.paymentProvider, payment.paymentStatus) ? (
                      <button
                        className="ops-view-button"
                        onClick={() => handleConfirmPayment(payment)}
                        disabled={confirming === payment.trackingNumber}
                      >
                        {confirming === payment.trackingNumber ? "Confirming..." : "Confirm Payment"}
                      </button>
                    ) : payment.paymentStatus === "paid" ? (
                      <span className="ops-table-message">✓ Paid</span>
                    ) : (
                      <span className="ops-table-message">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}    </section>
  );
}

function OperationsDashboard() {
  const [user, setUser] = useState(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [activeSection, setActiveSection] = useState("overview");

  const [overview, setOverview] = useState(null);
  const [shipments, setShipments] = useState([]);

  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1
  });

  const [search, setSearch] = useState(
    () => new URLSearchParams(window.location.search).get("shipment") || ""
  );
  const requestedShipment = useRef(
    new URLSearchParams(window.location.search).get("shipment") || ""
  );
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const [selectedShipment, setSelectedShipment] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [routeBuilderOpen, setRouteBuilderOpen] = useState(false);

  // Shipment progress form
  const [progressEventCode, setProgressEventCode] = useState("");
  const [progressTitle, setProgressTitle] = useState("");
  const [progressDescription, setProgressDescription] = useState("");
  const [holdCategory, setHoldCategory] = useState("customs");
  const [holdReason, setHoldReason] = useState("customs_inspection");
  const [holdRequiredAction, setHoldRequiredAction] = useState("");
  const [holdResponsibleParty, setHoldResponsibleParty] = useState("customs");
  const [holdInternalNotes, setHoldInternalNotes] = useState("");
  const [holdResolutionNotes, setHoldResolutionNotes] = useState("");
  const [holdReleaseTitle, setHoldReleaseTitle] = useState("Shipment released from hold");
  const [holdReleaseDescription, setHoldReleaseDescription] = useState("The outstanding requirement has been resolved. The shipment is ready for its next recorded movement.");
  const [publishingProgress, setPublishingProgress] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [confirmingPayment, setConfirmingPayment] = useState("");
  const [paymentsRefreshKey, setPaymentsRefreshKey] = useState(0);

  const authHeaders = useCallback(
    () => ({
      Authorization: `Bearer ${sessionStorage.getItem(TOKEN_KEY)}`
    }),
    []
  );

  const logout = () => {
    sessionStorage.removeItem(TOKEN_KEY);
    window.location.replace("/operations/login");
  };

  // Verify operations session.
  useEffect(() => {
    let active = true;

    async function verifySession() {
      if (!sessionStorage.getItem(TOKEN_KEY)) {
        window.location.replace("/operations/login");
        return;
      }

      try {
        const response = await fetch(`${AUTH_API}/me`, {
          headers: authHeaders()
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error("Your operations session has expired.");
        }

        if (!["admin", "staff"].includes(data.user?.role)) {
          throw new Error("You are not authorized to access operations.");
        }

        if (active) {
          setUser(data.user);
          setAuthenticated(true);
        }
      } catch {
        sessionStorage.removeItem(TOKEN_KEY);
        window.location.replace("/operations/login");
      } finally {
        if (active) setAuthChecking(false);
      }
    }

    verifySession();

    return () => {
      active = false;
    };
  }, [authHeaders]);

  // Load overview and shipment records.
  const loadDashboard = useCallback(
    async (showRefresh = false) => {
      if (!authenticated) return;

      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "10"
        });

        if (search.trim()) {
          params.set("search", search.trim());
        }

        if (statusFilter !== "all") {
          params.set("status", statusFilter);
        }

        const headers = authHeaders();

        const [overviewResponse, shipmentsResponse] = await Promise.all([
          fetch(`${API}/overview`, { headers }),
          fetch(`${API}?${params.toString()}`, { headers })
        ]);

        const overviewData = await overviewResponse.json();
        const shipmentsData = await shipmentsResponse.json();

        if (
          overviewResponse.status === 401 ||
          shipmentsResponse.status === 401
        ) {
          logout();
          return;
        }

        if (!overviewResponse.ok || !overviewData.success) {
          throw new Error(
            overviewData.message || "Unable to load dashboard statistics."
          );
        }

        if (!shipmentsResponse.ok || !shipmentsData.success) {
          throw new Error(
            shipmentsData.message || "Unable to load shipments."
          );
        }

        setOverview(overviewData.overview);
        setShipments(shipmentsData.shipments || []);

        if (requestedShipment.current) {
          const detailsResponse = await fetch(
            `${API}/${encodeURIComponent(requestedShipment.current)}/details`,
            { headers }
          );
          const detailsData = await detailsResponse.json();
          if (detailsResponse.ok && detailsData.success) {
            setSelectedShipment(detailsData.shipment);
            requestedShipment.current = "";
          }
        }

        setPagination(
          shipmentsData.pagination || {
            total: 0,
            page: 1,
            limit: 10,
            totalPages: 1
          }
        );
      } catch (err) {
        setError(err.message || "Something went wrong.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authenticated, page, search, statusFilter, authHeaders]
  );

  useEffect(() => {
    if (!authenticated) return;

    const timer = setTimeout(
      () => loadDashboard(),
      search ? 350 : 0
    );

    return () => clearTimeout(timer);
  }, [authenticated, loadDashboard, search]);

  // Open private shipment details.
  const openShipment = async trackingNumber => {
    setDetailLoading(true);
    setSelectedShipment(null);
    setRouteBuilderOpen(false);
    setActionMessage("");

    setProgressEventCode("");
    setProgressTitle("");
    setProgressDescription("");

    try {
      const response = await fetch(
        `${API}/${encodeURIComponent(trackingNumber)}/details`,
        { headers: authHeaders() }
      );

      const data = await response.json();

      if (response.status === 401) {
        logout();
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load shipment.");
      }

      // This assignment is essential: it opens the shipment details.
      setSelectedShipment(data.shipment);
      const next = getRouteMilestones(data.shipment)[0];
      if (next && next.value !== "cancel") {
        setProgressEventCode(next.value);
        setProgressTitle(next.title || "");
        setProgressDescription(next.description || "");
      }
    } catch (err) {
      setActionMessage(err.message || "Unable to load shipment.");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleConfirmPaymentFromDetail = async shipment => {
    setConfirmingPayment(shipment.trackingNumber);
    setActionMessage("");

    try {
      const confirmed = await confirmPayment(
        authHeaders,
        shipment.trackingNumber,
        shipment.payment?.provider,
        shipment.payment?.cryptoTransactionHash
      );

      if (confirmed) {
        setPaymentsRefreshKey(current => current + 1);
        await openShipment(shipment.trackingNumber);
        setActionMessage("Payment confirmed.");
      }
    } catch (err) {
      setActionMessage(err.message || "Failed to confirm payment.");
    } finally {
      setConfirmingPayment("");
    }
  };

  // Close shipment details.
  const closeShipment = () => {
    if (publishingProgress) return;

    setSelectedShipment(null);
    setActionMessage("");

    setProgressEventCode("");
    setProgressTitle("");
    setProgressDescription("");
  };

  // Determine which milestones can come next for the current shipment.
  const allowedMilestones = selectedShipment
    ? getRouteMilestones(selectedShipment)
    : [];

  const selectMilestone = code => {
    const option = allowedMilestones.find(item => item.value === code);

    setProgressEventCode(code);
    setProgressTitle(option?.title || "");
    setProgressDescription(option?.description || "");
    if (option?.value === "hold") {
      setHoldCategory("customs");
      setHoldReason("customs_inspection");
      setHoldRequiredAction("");
      setHoldResponsibleParty("customs");
      setHoldInternalNotes("");
    }
  };

  // Publish customer milestone and internal status in one operation.
  const publishShipmentProgress = async event => {
    event.preventDefault();

    if (
      !selectedShipment ||
      !progressEventCode ||
      !progressTitle.trim() ||
      !progressDescription.trim() ||
      publishingProgress
    ) {
      return;
    }

    setPublishingProgress(true);
    setActionMessage("");

    try {
      const milestone = allowedMilestones.find(item => item.value === progressEventCode);
      const isHold = milestone?.value === "hold";
      const response = await fetch(
        `${API}/${encodeURIComponent(
          selectedShipment.trackingNumber
        )}/${isHold ? "hold" : "status"}`,
        {
          method: isHold ? "POST" : "PATCH",
          headers: {
            ...authHeaders(),
            "Content-Type": "application/json"
          },
          body: JSON.stringify(isHold ? {
            category: holdCategory,
            reason: holdReason,
            description: progressDescription.trim(),
            requiredAction: holdRequiredAction.trim(),
            responsibleParty: holdResponsibleParty,
            resolutionStatus: "open",
            internalNotes: holdInternalNotes.trim(),
          } : {
            eventCode: milestone?.eventCode,
            routePlanId: milestone?.routePlanId,
            routeStopSequence: milestone?.routeStopSequence,
            title: progressTitle.trim(),
            description: progressDescription.trim()
          })
        }
      );

      const data = await response.json();

      if (response.status === 401) {
        logout();
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to publish shipment progress."
        );
      }

      const trackingNumber = selectedShipment.trackingNumber;

      setProgressEventCode("");
      setProgressTitle("");
      setProgressDescription("");
      setHoldRequiredAction("");
      setHoldInternalNotes("");

      await loadDashboard(true);
      await openShipment(trackingNumber);

      setActionMessage(isHold ? "Shipment placed on hold successfully." : "Shipment progress published successfully.");
    } catch (err) {
      setActionMessage(
        err.message || "Shipment progress could not be published."
      );
    } finally {
      setPublishingProgress(false);
    }
  };

  const resolveCurrentHold = async (event) => {
    event.preventDefault();
    if (!selectedShipment?.activeHold || publishingProgress) return;
    setPublishingProgress(true);
    setActionMessage("");
    try {
      const response = await fetch(
        `${API}/${encodeURIComponent(selectedShipment.trackingNumber)}/hold/resolve`,
        {
          method: "PATCH",
          headers: { ...authHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            resolutionNotes: holdResolutionNotes.trim(),
            title: holdReleaseTitle.trim(),
            description: holdReleaseDescription.trim(),
          }),
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to release this shipment hold.");
      }
      const trackingNumber = selectedShipment.trackingNumber;
      setHoldResolutionNotes("");
      await loadDashboard(true);
      await openShipment(trackingNumber);
      setActionMessage("Shipment released from hold. Record the next movement when it occurs.");
    } catch (error) {
      setActionMessage(error.message || "Unable to release this shipment hold.");
    } finally {
      setPublishingProgress(false);
    }
  };

  if (authChecking) {
    return (
      <div className="ops-loading-screen">
        <p>Verifying operations access...</p>
      </div>
    );
  }

  if (!authenticated) {
    return null;
  }

  return (
    <div className="ops-layout">
      <aside id="ops-sidebar" className={`ops-sidebar${sidebarOpen ? " is-open" : ""}`}>
        <a href="/" className="ops-brand">
          <span className="ops-brand-mark">R</span>
          <span>
            <strong>RIHLA GLOBAL</strong>
            <small>OPERATIONS</small>
          </span>
        </a>

        <div className="ops-nav-label">WORKSPACE</div>

        <nav className="ops-nav">
          <button
            type="button"
            className={activeSection === "overview" ? "active" : ""}
            onClick={() => setActiveSection("overview")}
          >
            <span>▦</span> Overview
          </button>

          <button
            type="button"
            className={activeSection === "bookings" ? "active" : ""}
            onClick={() => setActiveSection("bookings")}
          >
            <span>▣</span> Bookings
          </button>

          <button
            type="button"
            className={activeSection === "shipments" ? "active" : ""}
            onClick={() => setActiveSection("shipments")}
          >
            <span>▤</span> Shipments
          </button>

          <button
            type="button"
            className={activeSection === "tracking" ? "active" : ""}
            onClick={() => setActiveSection("tracking")}
          >
            <span>⇄</span> Tracking
          </button>

          <button
            type="button"
            className={activeSection === "payments" ? "active" : ""}
            onClick={() => setActiveSection("payments")}
          >
            <span>₿</span> Payments
          </button>
        </nav>

        <div className="ops-nav-label">MANAGEMENT</div>

        <nav className="ops-nav">
          <button
            type="button"
            className={activeSection === "locations" ? "active" : ""}
            onClick={() => setActiveSection("locations")}
          >
            <span>⌖</span> Locations & Hubs
          </button>
          <button
            type="button"
            className={activeSection === "exchange-rates" ? "active" : ""}
            onClick={() => setActiveSection("exchange-rates")}
          >
            <span>$</span> Exchange Rates
          </button>
          <button
            type="button"
            className={activeSection === "support" ? "active" : ""}
            onClick={() => setActiveSection("support")}
          >
            <span>✉</span> Support
          </button>

          <button type="button" disabled>
            <span>♧</span> Riders <small>SOON</small>
          </button>

          <button type="button" disabled>
            <span>▣</span> Warehouses <small>SOON</small>
          </button>
        </nav>

        <div className="ops-sidebar-bottom">
          <div className="ops-user-avatar">
            {(user?.fullName || "RG").slice(0, 2).toUpperCase()}
          </div>

          <div>
            <strong>{user?.fullName || "Operations user"}</strong>
            <small>{formatStatus(user?.role)}</small>
          </div>
        </div>
      </aside>

      <main className="ops-main">
        <header className="ops-topbar">
          <button
            type="button"
            className="ops-sidebar-toggle"
            aria-label="Open navigation"
            aria-expanded={sidebarOpen}
            aria-controls="ops-sidebar"
            onClick={() => setSidebarOpen(true)}
          >
            <span />
          </button>

          <div className="ops-breadcrumb">
            RIHLA <span>/</span> Operations
          </div>

          <div className="ops-top-actions">
            <span className="ops-live-indicator">
              <i /> Secure session
            </span>

            <a href="/" className="ops-site-link">
              View website ↗
            </a>

            <button className="ops-logout-button" onClick={logout}>
              Sign out
            </button>
          </div>
        </header>

        <button
          type="button"
          className="ops-backdrop"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />

        <div className="ops-content">
          {activeSection === "support" ? (
            <SupportInbox authHeaders={authHeaders} />
          ) : activeSection === "exchange-rates" ? (
            <ExchangeRateSettings authHeaders={authHeaders} isAdmin={user?.role === "admin"} />
          ) : activeSection === "locations" ? (
            <LocationManager authHeaders={authHeaders} isAdmin={user?.role === "admin"} />
          ) : activeSection === "bookings" ? (
            <BookingQueue authHeaders={authHeaders} />
          ) : (
            <>
              <section className="ops-heading">
                <div>
                  <div className="ops-eyebrow">
                    OPERATIONS CONTROL CENTRE
                  </div>

                  <h1>
                    {activeSection === "overview"
                      ? "Overview"
                      : activeSection === "tracking"
                      ? "Tracking"
                      : activeSection === "payments"
                      ? "Payments"
                      : "Shipments"}
                  </h1>

                  <p>
                    {activeSection === "overview"
                      ? "Monitor shipment activity and manage your logistics network."
                      : activeSection === "payments"
                      ? "Review and confirm shipment payments."
                      : activeSection === "tracking"
                      ? "Inspect shipment records and follow their movement through the network."
                      : "Search, inspect and manage shipment records."}
                  </p>
                </div>

                <button
                  className="ops-refresh-button"
                  onClick={() => loadDashboard(true)}
                  disabled={loading || refreshing}
                >
                  ↻ {refreshing ? "Refreshing..." : "Refresh data"}
                </button>
              </section>

              {error && (
                <div className="ops-error">
                  <strong>Unable to load dashboard</strong>
                  <span>{error}</span>
                  <button onClick={() => loadDashboard()}>
                    Try again
                  </button>
                </div>
              )}

              {activeSection === "overview" && (
                <section className="ops-stat-grid">
                  <StatCard
                    label="Total shipments"
                    value={overview?.totalShipments}
                    icon="▤"
                    detail="All recorded shipments"
                  />

                  <StatCard
                    label="Pending"
                    value={overview?.pending}
                    icon="◷"
                    detail="Awaiting confirmation"
                  />

                  <StatCard
                    label="In transit"
                    value={overview?.inTransit}
                    icon="⇄"
                    detail="Moving through the network"
                  />

                  <StatCard
                    label="Delivered"
                    value={overview?.delivered}
                    icon="✓"
                    detail="Successfully completed"
                  />
                </section>
              )}

              {activeSection === "payments" && (
                <PaymentsPanel
                  authHeaders={authHeaders}
                  refreshKey={paymentsRefreshKey}
                />
              )}

              <section className="ops-panel" id="shipments">
                <div className="ops-panel-heading">
                  <div>
                    <div className="ops-eyebrow">
                      SHIPMENT MANAGEMENT
                    </div>

                    <h2>All shipments</h2>

                    <p>
                      Search, inspect and manage shipment records.
                    </p>
                  </div>

                  <span className="ops-record-count">
                    {pagination.total} records
                  </span>
                </div>

                <div className="ops-toolbar">
                  <div className="ops-search">
                    <span>⌕</span>

                    <input
                      type="search"
                      placeholder="Search tracking number..."
                      value={search}
                      onChange={event => {
                        setSearch(event.target.value);
                        setPage(1);
                      }}
                    />
                  </div>

                  <select
                    className="ops-filter"
                    value={statusFilter}
                    onChange={event => {
                      setStatusFilter(event.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="all">All statuses</option>

                    {STATUS_OPTIONS.map(status => (
                      <option key={status} value={status}>
                        {formatStatus(status)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ops-table-wrap">
                  <table className="ops-table">
                    <thead>
                      <tr>
                        <th>TRACKING NUMBER</th>
                        <th>SERVICE</th>
                        <th>ORIGIN</th>
                        <th>DESTINATION</th>
                        <th>STATUS</th>
                        <th>CREATED</th>
                        <th></th>
                      </tr>
                    </thead>

                    <tbody>
                      {loading ? (
                        <tr>
                          <td colSpan="7" className="ops-table-message">
                            Loading shipment records...
                          </td>
                        </tr>
                      ) : shipments.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="ops-table-message">
                            No shipments found. Try changing your search or filter.
                          </td>
                        </tr>
                      ) : (
                        shipments.map(shipment => (
                          <tr
                            key={shipment.trackingNumber}
                            onClick={() =>
                              openShipment(shipment.trackingNumber)
                            }
                          >
                            <td>
                              <strong className="ops-tracking-number">
                                {shipment.trackingNumber}
                              </strong>
                            </td>

                            <td>
                              <span className="ops-service">
                                {formatStatus(shipment.service)}
                              </span>
                            </td>

                            <td>
                              {shipment.route?.origin?.city},{" "}
                              {shipment.route?.origin?.country}
                            </td>

                            <td>
                              {shipment.route?.destination?.city},{" "}
                              {shipment.route?.destination?.country}
                            </td>

                            <td>
                              <span
                                className={`ops-status ${getStatusClass(
                                  shipment.status
                                )}`}
                              >
                                {formatStatus(shipment.status)}
                              </span>
                            </td>

                            <td>{formatDate(shipment.createdAt)}</td>

                            <td>
                              <button
                                className="ops-view-button"
                                onClick={event => {
                                  event.stopPropagation();
                                  openShipment(shipment.trackingNumber);
                                }}
                              >
                                View →
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="ops-pagination">
                  <span>
                    Showing {shipments.length} of {pagination.total} shipments
                  </span>

                  <div>
                    <button
                      disabled={page <= 1 || loading}
                      onClick={() => setPage(current => current - 1)}
                    >
                      Previous
                    </button>

                    <span>
                      Page {pagination.page || 1} of{" "}
                      {pagination.totalPages || 1}
                    </span>

                    <button
                      disabled={
                        page >= (pagination.totalPages || 1) || loading
                      }
                      onClick={() => setPage(current => current + 1)}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </section>

              <footer className="ops-footer">
                <span>RIHLA GLOBAL · OPERATIONS PLATFORM</span>
                <span>Authorized operations access</span>
              </footer>
            </>
          )}
        </div>
      </main>

      {(selectedShipment || detailLoading) && (
        <div className="ops-modal-backdrop" onClick={closeShipment}>
          <section
            className="ops-detail-panel"
            onClick={event => event.stopPropagation()}
          >
            <div className="ops-detail-header">
              <div>
                <div className="ops-eyebrow">SHIPMENT RECORD</div>
                <h2>Shipment details</h2>
              </div>

              <button
                className="ops-close-button"
                onClick={closeShipment}
                disabled={publishingProgress}
                aria-label="Close shipment details"
              >
                ×
              </button>
            </div>

            {detailLoading ? (
              <div className="ops-detail-loading">
                Loading shipment details...
              </div>
            ) : (
              selectedShipment && (
                <div className="ops-detail-body">
                  <div className="ops-detail-tracking">
                    <small>TRACKING NUMBER</small>
                    <strong>{selectedShipment.trackingNumber}</strong>

                    <span
                      className={`ops-status ${getStatusClass(
                        selectedShipment.status
                      )}`}
                    >
                      {formatStatus(selectedShipment.status)}
                    </span>
                  </div>

                  <div className="ops-route-card">
                    <div>
                      <small>ORIGIN</small>
                      <strong>
                        {selectedShipment.route?.origin?.city || "—"}
                      </strong>
                      <span>
                        {selectedShipment.route?.origin?.country || ""}
                      </span>
                    </div>

                    <span className="ops-route-arrow">→</span>

                    <div>
                      <small>DESTINATION</small>
                      <strong>
                        {selectedShipment.route?.destination?.city || "—"}
                      </strong>
                      <span>
                        {selectedShipment.route?.destination?.country || ""}
                      </span>
                    </div>
                  </div>

                  <div className="ops-detail-route-action">
                    <div>
                      <h3>Manual shipment route</h3>
                      <p>Choose and confirm every origin, transit, customs and destination stop.</p>
                    </div>
                    <button
                      type="button"
                      className="ops-view-button"
                      onClick={() => setRouteBuilderOpen(true)}
                    >
                      {selectedShipment.plannedStops?.length ? "View shipment route" : "Build shipment route"}
                    </button>
                  </div>

                  <WorkflowGuidance guidance={selectedShipment.nextAction} />

                  {selectedShipment.customer && (
                    <div className="ops-detail-section">
                      <h3>Customer</h3>
                      <p>{selectedShipment.customer.fullName}</p>
                      <p>{selectedShipment.customer.email}</p>
                      <p>{selectedShipment.customer.phone}</p>
                    </div>
                  )}

                  <div className="ops-detail-section">
                    <h3>Tracking history</h3>

                    <div className="ops-timeline">
                      {[...(selectedShipment.trackingHistory || [])]
                        .reverse()
                        .map((event, index) => (
                          <div
                            className="ops-timeline-item"
                            key={`${event.timestamp}-${index}`}
                          >
                            <div className="ops-timeline-marker" />

                            <div>
                              <strong>
                                {event.title || formatStatus(event.status)}
                              </strong>

                              <p>{event.description}</p>

                              {event.location && (
                                <span>⌖ {event.location}</span>
                              )}

                              <small>{formatDate(event.timestamp)}</small>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* Payment Status Section */}
                  {selectedShipment.payment && (
                    <div className="ops-detail-section">
                      <h3>Payment Status</h3>
                      <div className="ops-payment-info">
                        <div className="ops-payment-row">
                          <span className="ops-payment-label">Status:</span>
                          <span className={`ops-status ${getStatusClass(selectedShipment.payment?.status || "pending")}`}>
                            {formatStatus(selectedShipment.payment?.status || "pending")}
                          </span>
                        </div>
                        <div className="ops-payment-row">
                          <span className="ops-payment-label">Method:</span>
                          <span>{selectedShipment.payment?.provider || "—"}</span>
                        </div>
                        <div className="ops-payment-row">
                          <span className="ops-payment-label">Amount:</span>
                          <span>
                            {selectedShipment.payment?.cryptoAmount
                              ? `${selectedShipment.payment.cryptoAmount} ${selectedShipment.payment.cryptoAsset}`
                              : selectedShipment.payment?.amount
                              ? `${selectedShipment.payment.amount} ${selectedShipment.payment.currency || selectedShipment.quote?.currency || "AED"}`
                              : selectedShipment.quote?.amount
                              ? `${selectedShipment.quote?.amount} ${selectedShipment.quote?.currency || "AED"}`
                              : "—"}
                          </span>
                        </div>
                        <div className="ops-payment-row">
                          <span className="ops-payment-label">Currency:</span>
                          <span>{selectedShipment.payment?.currency || selectedShipment.quote?.currency || "AED"}</span>
                        </div>
                        {selectedShipment.payment?.provider === "crypto" && selectedShipment.payment?.cryptoTransactionHash && (
                          <div className="ops-payment-row">
                            <span className="ops-payment-label">Transaction Hash:</span>
                            <span className="ops-tx-hash">{selectedShipment.payment.cryptoTransactionHash}</span>
                          </div>
                        )}
                        {selectedShipment.payment?.paidAt && (
                          <div className="ops-payment-row">
                            <span className="ops-payment-label">Paid At:</span>
                            <span>{formatDate(selectedShipment.payment.paidAt)}</span>
                          </div>
                        )}
                        {selectedShipment.payment?.cryptoConfirmedAt && (
                          <div className="ops-payment-row">
                            <span className="ops-payment-label">Confirmed At:</span>
                            <span>{formatDate(selectedShipment.payment.cryptoConfirmedAt)}</span>
                          </div>
                        )}
                        {selectedShipment.payment?.cryptoConfirmationNotes && (
                          <div className="ops-payment-row">
                            <span className="ops-payment-label">Confirmation Notes:</span>
                            <span>{selectedShipment.payment.cryptoConfirmationNotes}</span>
                          </div>
                        )}
                        {selectedShipment.payment?.stripeConfirmationNotes && (
                          <div className="ops-payment-row">
                            <span className="ops-payment-label">Confirmation Notes:</span>
                            <span>{selectedShipment.payment.stripeConfirmationNotes}</span>
                          </div>
                        )}
                        {selectedShipment.payment?.status === "paid" && (
                          <div className="ops-payment-actions">
                            <span className="ops-table-message">✓ Paid</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Single unified progress form */}
                  <div className="ops-detail-section">
                    <h3>Shipment progress</h3>

                    {["delivered", "cancelled"].includes(
                      selectedShipment.status
                    ) ? (
                      <p className="ops-no-transitions">
                        This shipment is closed. No further progress updates
                        are available.
                      </p>
                    ) : selectedShipment.status === "on_hold" ||
                      selectedShipment.activeHold ? (
                      <form className="ops-update-form ops-hold-release-form" onSubmit={resolveCurrentHold}>
                        <div className="ops-hold-summary">
                          <strong>{formatStatus(selectedShipment.activeHold.category)} hold</strong>
                          <p>{selectedShipment.activeHold.description}</p>
                          <small>Required action: {selectedShipment.activeHold.requiredAction}</small>
                        </div>
                        {canConfirmPayment(selectedShipment.payment?.provider, selectedShipment.payment?.status) && (
                          <button
                            type="button"
                            className="ops-view-button"
                            onClick={() => handleConfirmPaymentFromDetail(selectedShipment)}
                            disabled={confirmingPayment === selectedShipment.trackingNumber}
                          >
                            {confirmingPayment === selectedShipment.trackingNumber ? "Confirming..." : "Confirm Payment"}
                          </button>
                        )}
                        <label>
                          Customer-facing release title
                          <input required maxLength="120" value={holdReleaseTitle} onChange={(event) => setHoldReleaseTitle(event.target.value)} disabled={publishingProgress} />
                        </label>
                        <label>
                          Customer-facing release description
                          <textarea required rows="3" maxLength="2000" value={holdReleaseDescription} onChange={(event) => setHoldReleaseDescription(event.target.value)} disabled={publishingProgress} />
                        </label>
                        <label>
                          Internal resolution notes
                          <textarea required rows="3" maxLength="2000" value={holdResolutionNotes} onChange={(event) => setHoldResolutionNotes(event.target.value)} placeholder="Record how the requirement was verified or resolved." disabled={publishingProgress} />
                        </label>
                        <p className="ops-no-transitions">Releasing the hold does not record departure. Select the next shipment movement separately after release.</p>
                        <button className="ops-submit-button" type="submit" disabled={publishingProgress || !holdResolutionNotes.trim() || !holdReleaseTitle.trim() || !holdReleaseDescription.trim()}>
                          {publishingProgress ? "Releasing hold..." : "Release shipment from hold"}
                        </button>
                      </form>
                    ) : allowedMilestones.length === 0 ? (
                      <p className="ops-no-transitions">
                        No progress milestones are currently available for
                        this shipment.
                      </p>
                    ) : (
                      <form
                        className="ops-update-form"
                        onSubmit={publishShipmentProgress}
                      >
                        <label>
                          Next step (choose a hold only if one applies)

                          <select
                            required
                            value={progressEventCode}
                            disabled={publishingProgress}
                            onChange={event => selectMilestone(event.target.value)}
                          >
                            <option value="">
                              Select shipment milestone
                            </option>

                            {allowedMilestones.map(option => (
                              <option
                                key={option.value}
                                value={option.value}
                              >
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label>
                          Customer-facing title

                          <input
                            required
                            maxLength="120"
                            value={progressTitle}
                            onChange={event =>
                              setProgressTitle(event.target.value)
                            }
                            placeholder="e.g. Arrived at destination facility"
                            disabled={publishingProgress}
                          />
                        </label>

                        <label>
                          Customer-facing description

                          <textarea
                            required
                            rows="3"
                            maxLength="2000"
                            value={progressDescription}
                            onChange={event =>
                              setProgressDescription(event.target.value)
                            }
                            placeholder="Explain what happened to the shipment..."
                            disabled={publishingProgress}
                          />
                        </label>

                        {progressEventCode === "hold" && (
                          <div className="ops-hold-fields">
                            <label>
                              Hold category
                              <select value={holdCategory} onChange={(event) => setHoldCategory(event.target.value)} disabled={publishingProgress}>
                                <option value="customs">Customs</option>
                                <option value="payment">Payment</option>
                                <option value="documentation">Documentation</option>
                                <option value="address">Address</option>
                                <option value="delivery">Delivery</option>
                                <option value="restricted_item">Restricted item</option>
                                <option value="operational">Operational</option>
                                <option value="other">Other</option>
                              </select>
                            </label>
                            <label>
                              Hold reason
                              <select value={holdReason} onChange={(event) => setHoldReason(event.target.value)} disabled={publishingProgress}>
                                <option value="customs_payment_required">Customs payment required</option>
                                <option value="customs_documentation_required">Customs documents required</option>
                                <option value="customs_inspection">Customs inspection</option>
                                <option value="customs_release_pending">Customs release pending</option>
                                <option value="outstanding_shipment_charges">Outstanding shipment charges</option>
                                <option value="address_confirmation_required">Address confirmation required</option>
                                <option value="recipient_unavailable">Recipient unavailable</option>
                                <option value="failed_delivery">Failed delivery</option>
                                <option value="restricted_item_review">Restricted item review</option>
                                <option value="operational_delay">Operational delay</option>
                                <option value="damaged_package_review">Damaged package review</option>
                                <option value="missing_information">Missing information</option>
                                <option value="other">Other</option>
                              </select>
                            </label>
                            <label>
                              Customer-required action
                              <textarea
                                required
                                rows="3"
                                maxLength="1000"
                                value={holdRequiredAction}
                                onChange={(event) => setHoldRequiredAction(event.target.value)}
                                placeholder="Tell the customer what they must do for the shipment to continue."
                                disabled={publishingProgress}
                              />
                            </label>
                            <label>
                              Responsible party
                              <select value={holdResponsibleParty} onChange={(event) => setHoldResponsibleParty(event.target.value)} disabled={publishingProgress}>
                                <option value="customer">Customer</option>
                                <option value="operations">Operations</option>
                                <option value="customs">Customs</option>
                                <option value="delivery_team">Delivery team</option>
                                <option value="carrier">Carrier</option>
                                <option value="recipient">Recipient</option>
                                <option value="other">Other</option>
                              </select>
                            </label>
                            <label>
                              Internal notes
                              <textarea
                                rows="3"
                                maxLength="5000"
                                value={holdInternalNotes}
                                onChange={(event) => setHoldInternalNotes(event.target.value)}
                                placeholder="Operations-only notes; never shown to the customer."
                                disabled={publishingProgress}
                              />
                            </label>
                          </div>
                        )}

                        <button
                          className="ops-submit-button"
                          type="submit"
                          disabled={
                            publishingProgress ||
                            !progressEventCode ||
                            !progressTitle.trim() ||
                            !progressDescription.trim() ||
                            (progressEventCode === "hold" && !holdRequiredAction.trim())
                          }
                        >
                          {publishingProgress
                            ? "Publishing progress..."
                            : "Publish shipment progress"}
                        </button>
                      </form>
                    )}

                    {actionMessage && (
                      <div className="ops-action-message">
                        {actionMessage}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
          </section>
        </div>
      )}
      {routeBuilderOpen && selectedShipment && (
        <ShipmentRouteBuilder
          shipment={selectedShipment}
          authHeaders={authHeaders}
          isAdmin={user?.role === "admin"}
          onClose={() => setRouteBuilderOpen(false)}
          onSaved={() => openShipment(selectedShipment.trackingNumber)}
        />
      )}
    </div>
  );
}

// Booking queue: review, approve and reject customer bookings.
function BookingQueue({ authHeaders }) {
  const [bookings, setBookings] = useState([]);

  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1
  });

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const [selectedBooking, setSelectedBooking] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [rejectReason, setRejectReason] = useState("");
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const loadBookings = useCallback(
    async (showRefresh = false) => {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "10"
        });

        if (search.trim()) {
          params.set("search", search.trim());
        }

        const response = await fetch(
          `${API}/bookings/pending?${params.toString()}`,
          { headers: authHeaders() }
        );

        const data = await response.json();

        if (response.status === 401) {
          sessionStorage.removeItem(TOKEN_KEY);
          window.location.replace("/operations/login");
          return;
        }

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to load pending bookings.");
        }

        setBookings(data.bookings || []);

        setPagination(
          data.pagination || {
            total: 0,
            page: 1,
            limit: 10,
            totalPages: 1
          }
        );
      } catch (err) {
        setError(err.message || "Unable to load bookings.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, search, authHeaders, refreshKey]
  );

  useEffect(() => {
    const timer = setTimeout(
      () => loadBookings(),
      search ? 350 : 0
    );

    return () => clearTimeout(timer);
  }, [loadBookings, search]);

  const openBooking = async trackingNumber => {
    setDetailLoading(true);
    setSelectedBooking(null);
    setMessage("");
    setRejectReason("");

    try {
      const response = await fetch(
        `${API}/bookings/${encodeURIComponent(trackingNumber)}`,
        { headers: authHeaders() }
      );

      const data = await response.json();

      if (response.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        window.location.replace("/operations/login");
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load booking details.");
      }

      setSelectedBooking(data.booking);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const processBooking = async decision => {
    if (!selectedBooking || processing) return;

    if (decision === "reject" && rejectReason.trim().length < 5) {
      setMessage(
        "Please provide a rejection reason of at least 5 characters."
      );
      return;
    }

    setProcessing(true);
    setMessage("");

    try {
      const response = await fetch(
        `${API}/bookings/${encodeURIComponent(
          selectedBooking.trackingNumber
        )}/${decision}`,
        {
          method: "PATCH",
          headers: {
            ...authHeaders(),
            "Content-Type": "application/json"
          },
          body: JSON.stringify(
            decision === "reject"
              ? { reason: rejectReason.trim() }
              : {}
          )
        }
      );

      const data = await response.json();

      if (response.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        window.location.replace("/operations/login");
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || `Unable to ${decision} this booking.`
        );
      }

      setSelectedBooking(null);
      setRejectReason("");

      setMessage(
        decision === "approve"
          ? "Booking approved successfully."
          : "Booking rejected successfully."
      );

      setRefreshKey(current => current + 1);
    } catch (err) {
      setMessage(err.message || "Booking action failed.");
    } finally {
      setProcessing(false);
    }
  };

  const closeBooking = () => {
    if (processing) return;

    setSelectedBooking(null);
    setRejectReason("");
    setMessage("");
  };

  return (
    <>
      <section className="ops-heading">
        <div>
          <div className="ops-eyebrow">BOOKING MANAGEMENT</div>

          <h1>Booking queue</h1>

          <p>
            Review customer shipment requests before they enter the
            operations workflow.
          </p>
        </div>

        <button
          className="ops-refresh-button"
          onClick={() => loadBookings(true)}
          disabled={loading || refreshing}
        >
          ↻ {refreshing ? "Refreshing..." : "Refresh bookings"}
        </button>
      </section>

      <section className="ops-stat-grid">
        <StatCard
          label="Awaiting review"
          value={pagination.total}
          icon="◷"
          detail="Bookings requiring an operations decision"
        />

        <StatCard
          label="Current page"
          value={bookings.length}
          icon="▤"
          detail="Bookings displayed below"
        />
      </section>

      {error && (
        <div className="ops-error">
          <strong>Unable to load bookings</strong>
          <span>{error}</span>
          <button onClick={() => loadBookings()}>
            Try again
          </button>
        </div>
      )}

      {message && !selectedBooking && (
        <div className="ops-action-message">{message}</div>
      )}

      <section className="ops-panel">
        <div className="ops-panel-heading">
          <div>
            <div className="ops-eyebrow">CUSTOMER REQUESTS</div>

            <h2>Pending bookings</h2>

            <p>
              Approve valid bookings or reject requests that cannot be
              accepted.
            </p>
          </div>

          <span className="ops-record-count">
            {pagination.total} pending
          </span>
        </div>

        <div className="ops-toolbar">
          <div className="ops-search">
            <span>⌕</span>

            <input
              type="search"
              placeholder="Search tracking number..."
              value={search}
              onChange={event => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>TRACKING NUMBER</th>
                <th>CUSTOMER</th>
                <th>SERVICE</th>
                <th>ORIGIN</th>
                <th>DESTINATION</th>
                <th>SUBMITTED</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="ops-table-message">
                    Loading pending bookings...
                  </td>
                </tr>
              ) : bookings.length === 0 ? (
                <tr>
                  <td colSpan="7" className="ops-table-message">
                    No pending bookings found.
                  </td>
                </tr>
              ) : (
                bookings.map(booking => (
                  <tr
                    key={booking.trackingNumber}
                    onClick={() => openBooking(booking.trackingNumber)}
                  >
                    <td>
                      <strong className="ops-tracking-number">
                        {booking.trackingNumber}
                      </strong>
                    </td>

                    <td>
                      {booking.customer?.fullName || "Customer"}
                    </td>

                    <td>
                      <span className="ops-service">
                        {formatStatus(booking.service)}
                      </span>
                    </td>

                    <td>
                      {booking.route?.origin?.city},{" "}
                      {booking.route?.origin?.country}
                    </td>

                    <td>
                      {booking.route?.destination?.city},{" "}
                      {booking.route?.destination?.country}
                    </td>

                    <td>{formatDate(booking.createdAt)}</td>

                    <td>
                      <button
                        className="ops-view-button"
                        onClick={event => {
                          event.stopPropagation();
                          openBooking(booking.trackingNumber);
                        }}
                      >
                        Review →
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="ops-pagination">
          <span>
            Showing {bookings.length} of {pagination.total} pending bookings
          </span>

          <div>
            <button
              disabled={page <= 1 || loading}
              onClick={() => setPage(current => current - 1)}
            >
              Previous
            </button>

            <span>
              Page {pagination.page || 1} of{" "}
              {pagination.totalPages || 1}
            </span>

            <button
              disabled={
                page >= (pagination.totalPages || 1) || loading
              }
              onClick={() => setPage(current => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      <footer className="ops-footer">
        <span>RIHLA GLOBAL · OPERATIONS PLATFORM</span>
        <span>Booking review and approval</span>
      </footer>

      {(selectedBooking || detailLoading) && (
        <div className="ops-modal-backdrop" onClick={closeBooking}>
          <section
            className="ops-detail-panel"
            onClick={event => event.stopPropagation()}
          >
            <div className="ops-detail-header">
              <div>
                <div className="ops-eyebrow">BOOKING REVIEW</div>

                <h2>Review customer booking</h2>
              </div>

              <button
                className="ops-close-button"
                onClick={closeBooking}
                disabled={processing}
                aria-label="Close booking details"
              >
                ×
              </button>
            </div>

            {detailLoading ? (
              <div className="ops-detail-loading">
                Loading booking details...
              </div>
            ) : (
              selectedBooking && (
                <div className="ops-detail-body">
                  <div className="ops-detail-tracking">
                    <small>TRACKING NUMBER</small>

                    <strong>{selectedBooking.trackingNumber}</strong>

                    <span className="ops-status status-pending">
                      Awaiting review
                    </span>
                  </div>

                  <div className="ops-route-card">
                    <div>
                      <small>ORIGIN</small>

                      <strong>
                        {selectedBooking.route?.origin?.city || "—"}
                      </strong>

                      <span>
                        {selectedBooking.route?.origin?.country || ""}
                      </span>
                    </div>

                    <span className="ops-route-arrow">→</span>

                    <div>
                      <small>DESTINATION</small>

                      <strong>
                        {selectedBooking.route?.destination?.city || "—"}
                      </strong>

                      <span>
                        {selectedBooking.route?.destination?.country || ""}
                      </span>
                    </div>
                  </div>

                  <WorkflowGuidance guidance={selectedBooking.nextAction} />

                  <div className="ops-detail-section">
                    <h3>Customer information</h3>

                    <p>
                      <strong>Name:</strong>{" "}
                      {selectedBooking.customer?.fullName || "Not available"}
                    </p>

                    <p>
                      <strong>Email:</strong>{" "}
                      {selectedBooking.customer?.email || "Not available"}
                    </p>

                    <p>
                      <strong>Phone:</strong>{" "}
                      {selectedBooking.customer?.phone || "Not available"}
                    </p>
                  </div>

                  <div className="ops-detail-section">
                    <h3>Sender information</h3>

                    <p>
                      <strong>Name:</strong>{" "}
                      {selectedBooking.sender?.contactName || selectedBooking.sender?.name || "Not available"}
                    </p>

                    <p>
                      <strong>Phone:</strong>{" "}
                      {selectedBooking.sender?.phone || "Not available"}
                    </p>

                    <p>
                      <strong>Email:</strong>{" "}
                      {selectedBooking.sender?.email || "Not available"}
                    </p>

                    <p>
                      <strong>Address:</strong>{" "}
                      {selectedBooking.sender?.address ||
                        [selectedBooking.sender?.street, selectedBooking.sender?.city, selectedBooking.sender?.country]
                          .filter(Boolean)
                          .join(", ") ||
                        "Not available"}
                    </p>
                  </div>

                  <div className="ops-detail-section">
                    <h3>Recipient information</h3>

                    <p>
                      <strong>Name:</strong>{" "}
                      {selectedBooking.recipient?.contactName || selectedBooking.recipient?.name || "Not available"}
                    </p>

                    <p>
                      <strong>Phone:</strong>{" "}
                      {selectedBooking.recipient?.phone || "Not available"}
                    </p>

                    <p>
                      <strong>Email:</strong>{" "}
                      {selectedBooking.recipient?.email || "Not available"}
                    </p>

                    <p>
                      <strong>Address:</strong>{" "}
                      {selectedBooking.recipient?.address ||
                        [selectedBooking.recipient?.street, selectedBooking.recipient?.city, selectedBooking.recipient?.country]
                          .filter(Boolean)
                          .join(", ") ||
                        "Not available"}
                    </p>
                  </div>

                  <div className="ops-detail-section">
                    <h3>Parcel information</h3>

                    <p>
                      <strong>Description:</strong>{" "}
                      {selectedBooking.parcel?.description || "Not provided"}
                    </p>

                    <p>
                      <strong>Category:</strong>{" "}
                      {selectedBooking.parcel?.category || "Not provided"}
                    </p>

                    <p>
                      <strong>Quantity:</strong>{" "}
                      {selectedBooking.parcel?.quantity ?? "Not provided"}
                    </p>

                    <p>
                      <strong>Weight:</strong>{" "}
                      {selectedBooking.parcel?.weightKg ?? selectedBooking.parcel?.weight ?? "Not provided"} kg
                    </p>
                  </div>

                  <div className="ops-detail-section">
                    <h3>Booking information</h3>

                    <p>
                      <strong>Service:</strong>{" "}
                      {formatStatus(selectedBooking.service)}
                    </p>

                    <p>
                      <strong>Submitted:</strong>{" "}
                      {formatDate(selectedBooking.createdAt)}
                    </p>
                  </div>

                  <div className="ops-detail-section">
                    <h3>Operations decision</h3>

                    <p>
                      Review the shipment information before approving or
                      rejecting this request.
                    </p>

                    <label className="ops-rejection-label">
                      Rejection reason (required when rejecting)

                      <textarea
                        rows="3"
                        value={rejectReason}
                        onChange={event =>
                          setRejectReason(event.target.value)
                        }
                        placeholder="Explain why this booking cannot be accepted..."
                        disabled={processing}
                      />
                    </label>

                    <div className="ops-booking-actions">
                      <button
                        type="button"
                        className="ops-submit-button"
                        onClick={() => processBooking("approve")}
                        disabled={processing}
                      >
                        {processing ? "Processing..." : "Approve booking"}
                      </button>

                      <button
                        type="button"
                        className="ops-reject-button"
                        onClick={() => processBooking("reject")}
                        disabled={
                          processing || rejectReason.trim().length < 5
                        }
                      >
                        {processing ? "Processing..." : "Reject booking"}
                      </button>
                    </div>

                    {message && (
                      <div className="ops-action-message">
                        {message}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
          </section>
        </div>
      )}
    </>
  );
}

function WorkflowGuidance({ guidance }) {
  if (!guidance) {
    return (
      <div className="ops-detail-section" style={workflowPanelStyle}>
        <h3>Workflow guidance</h3>
        <p>Workflow guidance is not available for this record yet.</p>
      </div>
    );
  }

  return (
    <section className="ops-detail-section" style={workflowPanelStyle}>
      <div style={workflowHeaderStyle}>
        <div>
          <div className="ops-eyebrow">RIHLA WORKFLOW</div>
          <h3 style={{ marginBottom: "6px" }}>{guidance.title}</h3>
        </div>

        <span
          style={{
            ...workflowStateStyle,
            background: guidance.blocked ? "#fff1f0" : "#edf7f1",
            color: guidance.blocked ? "#b42318" : "#18794e"
          }}
        >
          {guidance.blocked ? "Action blocked" : "Next action"}
        </span>
      </div>

      <p>{guidance.description}</p>

      {guidance.responsibleTeam && (
        <p>
          <strong>Responsible team:</strong> {guidance.responsibleTeam}
        </p>
      )}

      {Array.isArray(guidance.nextStatuses) &&
        guidance.nextStatuses.length > 0 && (
          <div style={{ marginTop: "12px" }}>
            <strong>Available next steps</strong>

            <div style={workflowStepsStyle}>
              {guidance.nextStatuses.map(step => (
                <span key={step} style={workflowStepStyle}>
                  {formatStatus(step)}
                </span>
              ))}
            </div>
          </div>
        )}
    </section>
  );
}

const workflowPanelStyle = {
  marginTop: "18px",
  padding: "18px",
  border: "1px solid #e4e8ef",
  borderRadius: "12px",
  background: "#fafbfc"
};

const workflowHeaderStyle = {
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "space-between",
  gap: "12px",
  flexWrap: "wrap"
};

const workflowStateStyle = {
  display: "inline-flex",
  alignItems: "center",
  padding: "5px 9px",
  borderRadius: "999px",
  fontSize: "11px",
  fontWeight: 700,
  whiteSpace: "nowrap"
};

const workflowStepsStyle = {
  display: "flex",
  flexWrap: "wrap",
  gap: "8px",
  marginTop: "9px"
};

const workflowStepStyle = {
  display: "inline-flex",
  padding: "6px 9px",
  border: "1px solid #dce2ea",
  borderRadius: "7px",
  background: "#ffffff",
  color: "#344054",
  fontSize: "12px"
};

function StatCard({ label, value, icon, detail }) {
  return (
    <article className="ops-stat-card">
      <div className="ops-stat-top">
        <span>{label}</span>
        <span className="ops-stat-icon">{icon}</span>
      </div>

      <strong>{value ?? "—"}</strong>

      <small>{detail}</small>
    </article>
  );
}

export default OperationsDashboard;
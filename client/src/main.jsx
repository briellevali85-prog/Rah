
import React from "react";
import ReactDOM from "react-dom/client";

import App from "./App.jsx";
import OperationsDashboard from "./pages/OperationsDashboard.jsx";
import CustomerPortal from "./pages/CustomerPortal.jsx";
import CustomerBooking from "./pages/CustomerBooking.jsx";
import TrackingPage from "./pages/TrackingPage.jsx";
import OperationsLogin from "./pages/OperationsLogin.jsx";
import PolicyPage from "./pages/PolicyPage.jsx";
import AboutPage from "./pages/AboutPage.jsx";
import ContactPage from "./pages/ContactPage.jsx";
import Admin from "./pages/Admin/CryptoRates.jsx";
import ServicesPage from "./pages/ServicesPage.jsx";
import ServiceDetailPage from "./pages/ServiceDetailPage.jsx";
import BulkGoodsPage from "./pages/BulkGoodsPage.jsx";
import ReviewsPage from "./pages/ReviewsPage.jsx";

import "./index.css";
import "./adaptive.css";

const path = window.location.pathname;
let page = <App />;

if (path === "/about") {
  page = <AboutPage />;
} else if (path === "/contact") {
  page = <ContactPage />;
} else if (path === "/services") {
  page = <ServicesPage />;
} else if (path === "/services/bulk-goods") {
  page = <BulkGoodsPage />;
} else if (path.startsWith("/services/")) {
  page = <ServiceDetailPage />;
} else if (path.startsWith("/policies/")) {
  page = <PolicyPage />;
} else if (path === "/operations/login") {
  page = <OperationsLogin />;
} else if (path === "/operations/crypto-rates") {
  page = <Admin.CryptoRatesForm />;
} else if (path === "/operations" || path.startsWith("/operations/")) {
  page = <OperationsDashboard />;
} else if (
  path === "/account/book" ||
  path === "/book"
) {
  page = <CustomerBooking />;
} else if (path === "/account" || path.startsWith("/account/")) {
  page = <CustomerPortal />;
} else if (path === "/track" || path.startsWith("/track/")) {
  page = <TrackingPage />;
} else if (path === "/reviews") {
  page = <ReviewsPage />;
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>{page}</React.StrictMode>
);

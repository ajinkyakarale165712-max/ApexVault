import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  DASHBOARD_URL,
  hasAuthToken,
  redirectToDashboard,
} from "../utils/appUtils";
import "../styles/Footer.css";

function Footer() {
  const [showNotice, setShowNotice] = useState(false);
  const navigate = useNavigate();

  const handleOpenDashboard = (e) => {
    e.preventDefault();
    if (hasAuthToken()) {
      redirectToDashboard();
    } else {
      navigate("/login");
    }
  };

  return (
    <footer className="z-footer">
      <div className="container">
        <div className="z-footer-top">
          <div className="z-footer-brand">
            <div className="d-flex align-items-center gap-2 mb-2">
              <span
                className="d-inline-flex align-items-center justify-content-center rounded-2"
                style={{
                  width: "28px",
                  height: "28px",
                  backgroundColor: "#eff6ff",
                  color: "#2563eb",
                  fontSize: "0.9rem",
                }}
              >
                <i className="fa-solid fa-chart-line" aria-hidden="true" />
              </span>
              <span
                style={{
                  fontSize: "1.2rem",
                  fontWeight: 700,
                  letterSpacing: "-0.02em",
                  color: "#0f172a",
                }}
              >
                Apex<span style={{ color: "#2563eb" }}>Vault</span>
              </span>
            </div>
            <p className="z-footer-tagline">
              &copy; {new Date().getFullYear()} ApexVault Cloud Trading Platform.
              <br />
              Resilient Equity Trading &amp; Portfolio Analytics.
            </p>
          </div>

          <div className="z-footer-nav">
            <div>
              <p className="z-footer-heading">Platform</p>
              <ul className="z-footer-list">
                <li>
                  <Link to="/about">About ApexVault</Link>
                </li>
                <li>
                  <Link to="/product">Products &amp; Architecture</Link>
                </li>
                <li>
                  <Link to="/pricing">Pricing &amp; Charges</Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="z-footer-heading">Support</p>
              <ul className="z-footer-list">
                <li>
                  <Link to="/support">Help Center</Link>
                </li>
                <li>
                  <Link to="/support">Raise a Ticket</Link>
                </li>
                <li>
                  <Link to="/pricing">Fee Schedule</Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="z-footer-heading">Account</p>
              <ul className="z-footer-list">
                <li>
                  <Link to="/login">Login</Link>
                </li>
                <li>
                  <Link to="/signup">Create Account</Link>
                </li>
                <li>
                  <a href={DASHBOARD_URL} onClick={handleOpenDashboard}>
                    Trading Dashboard
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="z-footer-bottom">
          <div className="z-footer-exchanges">
            <span className="z-exchange-badge">NSE</span>
            <span className="z-exchange-badge">BSE</span>
            <span className="z-exchange-badge">CLOUD READY</span>
          </div>

          <div className="z-footer-policies">
            <Link to="/about">Platform Overview</Link>
            <Link to="/pricing">Transparent Fees</Link>
            <button
              type="button"
              className="z-legal-toggle"
              onClick={() => setShowNotice((prev) => !prev)}
            >
              {showNotice ? "Hide Platform Notice −" : "Platform Notice +"}
            </button>
          </div>
        </div>

        {showNotice && (
          <div className="z-legal-drawer">
            <p>
              ApexVault is a cloud-native equity trading simulation and portfolio
              analytics platform designed with isolated demo watchlists,
              on-demand live NSE market quote integration, and fault-tolerant
              containerized architecture.
            </p>
            <p>
              Market quotes fetched via public APIs are intended for educational
              and simulation workflows. No real-money brokerage orders are
              routed to live exchanges.
            </p>
          </div>
        )}
      </div>
    </footer>
  );
}

export default Footer;

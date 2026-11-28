import React from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  DASHBOARD_URL,
  hasAuthToken,
  redirectToDashboard,
} from "../../utils/appUtils";

function Hero() {
  const navigate = useNavigate();

  const handleLaunch = (e) => {
    e.preventDefault();
    if (hasAuthToken()) {
      redirectToDashboard();
    } else {
      navigate("/login");
    }
  };

  return (
    <div className="container py-5">
      <div className="row align-items-center py-4 g-5">
        <div className="col-lg-6 text-lg-start text-center">
          <span
            className="badge rounded-pill mb-3 px-3 py-2"
            style={{
              backgroundColor: "#eff6ff",
              color: "#2563eb",
              fontWeight: 600,
              fontSize: "0.78rem",
              letterSpacing: "0.03em",
            }}
          >
            CLOUD-NATIVE EQUITY TRADING &amp; ANALYTICS
          </span>
          <h1
            className="display-5 fw-bold mb-3"
            style={{ color: "#0f172a", lineHeight: 1.18 }}
          >
            Trade smarter with resilient cloud infrastructure.
          </h1>
          <p className="text-muted fs-5 mb-4" style={{ lineHeight: 1.65 }}>
            ApexVault combines a fast equity trading workspace, isolated demo
            &amp; live NSE market feeds, and real-time portfolio margin tracking
            built for uninterrupted availability.
          </p>
          <div className="d-flex flex-wrap gap-3 justify-content-lg-start justify-content-center">
            <Link
              to="/signup"
              className="btn px-4 py-2 fs-6"
              style={{
                backgroundColor: "#2563eb",
                color: "#ffffff",
                borderRadius: "6px",
                fontWeight: 600,
              }}
            >
              Get Started Free
            </Link>
            <a
              href={DASHBOARD_URL}
              onClick={handleLaunch}
              className="btn btn-outline-secondary px-4 py-2 fs-6"
              style={{ borderRadius: "6px", fontWeight: 500 }}
            >
              Launch Trading Dashboard ↗
            </a>
          </div>
        </div>

        <div className="col-lg-6">
          <div
            className="p-4 rounded-4 border shadow-sm"
            style={{ backgroundColor: "#f8fafc", color: "#0f172a" }}
          >
            <div className="d-flex justify-content-between align-items-center pb-3 mb-3 border-bottom">
              <div className="d-flex align-items-center gap-2">
                <span
                  style={{
                    width: "9px",
                    height: "9px",
                    borderRadius: "50%",
                    backgroundColor: "#16a34a",
                    display: "inline-block",
                  }}
                />
                <span className="fw-semibold small" style={{ color: "#0f172a" }}>
                  ApexDesk Terminal Preview
                </span>
              </div>
              <span
                className="badge"
                style={{
                  backgroundColor: "#eff6ff",
                  color: "#2563eb",
                  fontWeight: 600,
                }}
              >
                NSE • CNC
              </span>
            </div>

            <div className="row g-3 mb-3">
              <div className="col-6">
                <div className="p-3 rounded-3 border bg-white">
                  <div className="small text-muted fw-semibold">NIFTY 50</div>
                  <div className="fs-5 fw-bold" style={{ color: "#0f172a" }}>
                    24,367.50
                  </div>
                  <div className="small fw-semibold" style={{ color: "#16a34a" }}>
                    ▲ +0.49%
                  </div>
                </div>
              </div>
              <div className="col-6">
                <div className="p-3 rounded-3 border bg-white">
                  <div className="small text-muted fw-semibold">SENSEX</div>
                  <div className="fs-5 fw-bold" style={{ color: "#0f172a" }}>
                    80,142.85
                  </div>
                  <div className="small fw-semibold" style={{ color: "#16a34a" }}>
                    ▲ +0.43%
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-3 border bg-white">
              <div className="d-flex justify-content-between small py-2 border-bottom">
                <span className="fw-semibold text-dark">RELIANCE</span>
                <span className="fw-semibold" style={{ color: "#16a34a" }}>
                  ₹2,112.40 (+1.44%)
                </span>
              </div>
              <div className="d-flex justify-content-between small py-2 border-bottom">
                <span className="fw-semibold text-dark">TCS</span>
                <span className="fw-semibold" style={{ color: "#dc2626" }}>
                  ₹3,194.80 (-0.25%)
                </span>
              </div>
              <div className="d-flex justify-content-between small pt-2">
                <span className="fw-semibold text-dark">INFY</span>
                <span className="fw-semibold" style={{ color: "#16a34a" }}>
                  ₹1,555.45 (+0.82%)
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Hero;

import React from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  DASHBOARD_URL,
  hasAuthToken,
  redirectToDashboard,
} from "../../utils/appUtils";

function Stats() {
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
    <div className="container py-5 border-top">
      <div className="row align-items-center g-5">
        <div className="col-lg-6">
          <h2 className="fs-2 fw-semibold mb-4" style={{ color: "#0f172a" }}>
            Built for speed and reliability
          </h2>

          <h3 className="fs-5 fw-semibold">Per-user isolated accounts</h3>
          <p className="text-muted mb-4">
            Every account manages its own JWT-authenticated watchlist, holdings,
            positions, order history, and equity margin balance independently.
          </p>

          <h3 className="fs-5 fw-semibold">No noisy background polling</h3>
          <p className="text-muted mb-4">
            Live NSE quotes are fetched on demand and upserted cleanly into
            persistent storage, keeping bandwidth and database footprint minimal.
          </p>

          <h3 className="fs-5 fw-semibold">Graceful API degradation</h3>
          <p className="text-muted mb-4">
            When upstream market APIs slow down or fail, ApexDesk continues
            serving cached quotes and demo instruments so portfolios stay
            accessible.
          </p>

          <h3 className="fs-5 fw-semibold">Concurrency-safe order execution</h3>
          <p className="text-muted mb-0">
            Serialized per-user execution protects margin calculations and
            holdings consistency across rapid buy and sell orders.
          </p>
        </div>

        <div className="col-lg-6">
          <div
            className="p-4 rounded-4 border"
            style={{ backgroundColor: "#f8fafc" }}
          >
            <h4 className="fs-5 fw-semibold mb-3" style={{ color: "#0f172a" }}>
              ApexVault Architecture Flow
            </h4>
            <ul className="list-group list-group-flush mb-4">
              <li className="list-group-item bg-transparent d-flex justify-content-between px-0">
                <span className="text-muted">Frontend Portal</span>
                <span className="fw-semibold">React + Bootstrap 5</span>
              </li>
              <li className="list-group-item bg-transparent d-flex justify-content-between px-0">
                <span className="text-muted">Trading Terminal</span>
                <span className="fw-semibold">ApexDesk (React + Charts)</span>
              </li>
              <li className="list-group-item bg-transparent d-flex justify-content-between px-0">
                <span className="text-muted">Backend API</span>
                <span className="fw-semibold">Node.js + Express + JWT</span>
              </li>
              <li className="list-group-item bg-transparent d-flex justify-content-between px-0">
                <span className="text-muted">Data &amp; Observability</span>
                <span className="fw-semibold">MongoDB + /health + Logs</span>
              </li>
            </ul>

            <div className="d-flex flex-wrap gap-4">
              <Link to="/product" style={{ textDecoration: "none", fontWeight: 600 }}>
                Explore our products{" "}
                <i className="fa-solid fa-arrow-right ms-1" aria-hidden="true" />
              </Link>
              <a
                href={DASHBOARD_URL}
                onClick={handleLaunch}
                style={{ textDecoration: "none", fontWeight: 600 }}
              >
                Open ApexDesk{" "}
                <i className="fa-solid fa-arrow-right ms-1" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Stats;

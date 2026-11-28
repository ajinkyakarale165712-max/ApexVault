import React from "react";
import { Link } from "react-router-dom";

const ECOSYSTEM_MODULES = [
  {
    icon: "fa-solid fa-desktop",
    name: "ApexDesk",
    desc: "Core web equity trading terminal & watchlist workspace",
  },
  {
    icon: "fa-solid fa-chart-column",
    name: "ApexAnalytics",
    desc: "Portfolio P&L, holdings breakdown & allocation charts",
  },
  {
    icon: "fa-solid fa-bolt",
    name: "ApexFeed",
    desc: "On-demand NSE quote fetcher with MongoDB fallback cache",
  },
  {
    icon: "fa-solid fa-wallet",
    name: "VaultMargin",
    desc: "Instant equity deposits, withdrawals & margin tracking",
  },
  {
    icon: "fa-solid fa-list-check",
    name: "ApexOrderBook",
    desc: "Timestamped order execution ledger & turnover metrics",
  },
  {
    icon: "fa-solid fa-heart-pulse",
    name: "VaultHealth",
    desc: "Health check endpoints & structured latency logging for SLA",
  },
];

function Universe() {
  return (
    <div className="container py-5">
      <div className="row text-center mb-4">
        <div className="col-lg-8 mx-auto">
          <h2 className="fw-semibold mb-2" style={{ color: "#0f172a" }}>
            The ApexVault Ecosystem
          </h2>
          <p className="text-muted">
            Standardized internal modules integrated seamlessly inside one
            authenticated workspace.
          </p>
        </div>
      </div>

      <div className="row g-4 mb-5">
        {ECOSYSTEM_MODULES.map((mod) => (
          <div className="col-md-4" key={mod.name}>
            <div className="p-4 h-100 rounded-3 border text-center bg-white">
              <i
                className={`${mod.icon} mb-3`}
                style={{ fontSize: "1.4rem", color: "#2563eb" }}
                aria-hidden="true"
              />
              <h3 className="fs-6 fw-semibold mb-2" style={{ color: "#0f172a" }}>
                {mod.name}
              </h3>
              <p className="text-muted small mb-0">{mod.desc}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="text-center">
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
          Create Free Account
        </Link>
      </div>
    </div>
  );
}

export default Universe;

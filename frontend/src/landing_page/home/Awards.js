import React from "react";

const PLATFORM_CAPABILITIES = [
  {
    icon: "fa-solid fa-layer-group",
    title: "Demo & Live Separation",
    desc: "Switch cleanly between isolated demo watchlists and on-demand live NSE quotes.",
  },
  {
    icon: "fa-solid fa-shield-halved",
    title: "Fault-Tolerant Fallback",
    desc: "Cached MongoDB quotes keep trading operational even if external APIs time out.",
  },
  {
    icon: "fa-solid fa-chart-pie",
    title: "Portfolio & Margin Math",
    desc: "Automatic weighted-average cost, unrealized P&L, and available margin updates.",
  },
  {
    icon: "fa-solid fa-receipt",
    title: "Auditable Order Book",
    desc: "Every executed buy and sell order is timestamped and persisted per account.",
  },
];

function Awards() {
  return (
    <div className="container py-5 border-top">
      <div className="row align-items-center g-4">
        <div className="col-lg-5">
          <h2 className="fw-semibold mb-3" style={{ color: "#0f172a" }}>
            Everything you need for equity trading in one workspace
          </h2>
          <p className="text-muted mb-0" style={{ lineHeight: 1.7 }}>
            ApexVault is designed around clean per-user isolation, fast order
            execution, and zero clutter—giving traders full visibility across
            watchlists, holdings, positions, and funds.
          </p>
        </div>

        <div className="col-lg-7">
          <div className="row g-3">
            {PLATFORM_CAPABILITIES.map((item) => (
              <div className="col-md-6" key={item.title}>
                <div className="p-4 h-100 rounded-3 border bg-white">
                  <i
                    className={`${item.icon} mb-3`}
                    style={{ color: "#2563eb", fontSize: "1.25rem" }}
                    aria-hidden="true"
                  />
                  <h3 className="fs-6 fw-semibold mb-2" style={{ color: "#0f172a" }}>
                    {item.title}
                  </h3>
                  <p className="text-muted small mb-0" style={{ lineHeight: 1.6 }}>
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default Awards;

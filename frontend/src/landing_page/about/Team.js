import React from "react";

const DESIGN_PRINCIPLES = [
  {
    icon: "fa-solid fa-lock",
    title: "Account Isolation",
    body: "Every user operates inside an authenticated scope with dedicated holdings, positions, orders, watchlist items, and margin records.",
  },
  {
    icon: "fa-solid fa-bolt",
    title: "On-Demand Market Feeds",
    body: "Live NSE stock quotes are fetched only when requested and cached cleanly, avoiding unnecessary external API calls or storage growth.",
  },
  {
    icon: "fa-solid fa-server",
    title: "Cloud-Ready Design",
    body: "Structured health checks, request-latency logging, and containerized deployment support make performance and recovery measurable.",
  },
];

function Team() {
  return (
    <div className="container py-5 border-top">
      <div className="row mb-4 text-center">
        <div className="col-lg-8 mx-auto">
          <h2 className="fs-3 fw-semibold mb-2" style={{ color: "#0f172a" }}>
            Core Platform Principles
          </h2>
          <p className="text-muted mb-0">
            Focused on reliability, clarity, and practical cloud engineering.
          </p>
        </div>
      </div>

      <div className="row g-4">
        {DESIGN_PRINCIPLES.map((item) => (
          <div className="col-md-4" key={item.title}>
            <div className="p-4 h-100 rounded-3 border bg-light bg-opacity-50">
              <i
                className={`${item.icon} mb-3`}
                style={{ fontSize: "1.3rem", color: "#2563eb" }}
                aria-hidden="true"
              />
              <h3 className="fs-5 fw-semibold mb-2" style={{ color: "#0f172a" }}>
                {item.title}
              </h3>
              <p className="text-muted small mb-0" style={{ lineHeight: 1.65 }}>
                {item.body}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default Team;

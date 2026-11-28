import React from "react";

const PRICING_TIERS = [
  {
    amount: "₹0",
    tag: "EQUITY DELIVERY",
    title: "Zero Brokerage Delivery",
    desc: "All CNC equity delivery buy and sell orders on NSE and BSE carry ₹0 brokerage with transparent weighted-average cost tracking.",
    accent: "#2563eb",
  },
  {
    amount: "₹20",
    tag: "ACTIVE TRADING",
    title: "Flat Intraday Cap",
    desc: "Flat ₹20 or 0.03% (whichever is lower) per executed intraday order—no percentage surprises on larger ticket sizes.",
    accent: "#0f172a",
  },
  {
    amount: "₹0",
    tag: "ACCOUNT & PLATFORM",
    title: "Free Account & Live Sync",
    desc: "₹0 account opening, ₹0 annual maintenance fee, and zero platform charges for accessing ApexDesk and on-demand NSE quotes.",
    accent: "#059669",
  },
];

function Hero() {
  return (
    <div className="container py-5">
      <div className="row py-4 border-bottom text-center">
        <div className="col-lg-8 mx-auto">
          <span
            className="badge rounded-pill mb-3 px-3 py-2"
            style={{
              backgroundColor: "#eff6ff",
              color: "#2563eb",
              fontWeight: 600,
              fontSize: "0.76rem",
            }}
          >
            TRANSPARENT FEE SCHEDULE
          </span>
          <h1 className="fw-semibold" style={{ color: "#0f172a" }}>
            Simple, Flat Pricing
          </h1>
          <p className="text-muted mt-2 fs-5 mb-0">
            Clear fee rules with zero hidden charges across equity delivery,
            funds transfers, and portfolio analytics.
          </p>
        </div>
      </div>

      <div className="row g-4 py-5">
        {PRICING_TIERS.map((tier) => (
          <div className="col-md-4" key={tier.title}>
            <div className="p-4 h-100 rounded-4 border bg-white shadow-sm d-flex flex-column">
              <span
                className="small fw-semibold mb-2"
                style={{ color: tier.accent, letterSpacing: "0.05em" }}
              >
                {tier.tag}
              </span>
              <div
                className="display-5 fw-bold mb-3"
                style={{ color: tier.accent }}
              >
                {tier.amount}
              </div>
              <h2 className="fs-5 fw-semibold mb-2" style={{ color: "#0f172a" }}>
                {tier.title}
              </h2>
              <p className="text-muted small mb-0" style={{ lineHeight: 1.65 }}>
                {tier.desc}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default Hero;

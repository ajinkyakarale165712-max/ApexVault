import React from "react";
import { Link } from "react-router-dom";

function Pricing() {
  return (
    <div className="container py-5 border-top">
      <div className="row align-items-center g-4">
        <div className="col-lg-5">
          <h2 className="mb-3 fs-2 fw-semibold" style={{ color: "#0f172a" }}>
            Transparent, zero-surprise pricing
          </h2>
          <p className="text-muted mb-3">
            Simple flat pricing with zero hidden fees—designed for clear
            cost-basis and realized P&amp;L tracking on every order.
          </p>
          <Link to="/pricing" style={{ textDecoration: "none", fontWeight: 600 }}>
            See full pricing{" "}
            <i className="fa-solid fa-arrow-right ms-1" aria-hidden="true" />
          </Link>
        </div>

        <div className="col-lg-7">
          <div className="row text-center g-3">
            <div className="col-sm-6">
              <div className="p-4 border rounded-3 h-100 bg-white">
                <h3 className="mb-2 fw-bold" style={{ color: "#2563eb" }}>
                  ₹0
                </h3>
                <p className="text-muted mb-0">
                  Zero brokerage on equity delivery orders and account setup
                </p>
              </div>
            </div>
            <div className="col-sm-6">
              <div className="p-4 border rounded-3 h-100 bg-white">
                <h3 className="mb-2 fw-bold" style={{ color: "#0f172a" }}>
                  ₹20
                </h3>
                <p className="text-muted mb-0">
                  Flat maximum per executed order on active intraday strategies
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Pricing;

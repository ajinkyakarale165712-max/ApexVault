import React from "react";
import { Link } from "react-router-dom";

function Hero() {
  return (
    <div className="container border-bottom py-5 mb-4">
      <div className="text-center py-3">
        <span
          className="badge rounded-pill mb-3 px-3 py-2"
          style={{
            backgroundColor: "#eff6ff",
            color: "#2563eb",
            fontWeight: 600,
            fontSize: "0.76rem",
          }}
        >
          APEXVAULT PLATFORM SUITE
        </span>
        <h1 className="fw-semibold" style={{ color: "#0f172a" }}>
          Technology &amp; Products
        </h1>
        <h3 className="text-muted mt-3 fs-5 fw-normal">
          Modular trading tools engineered for speed, clarity, and cloud
          resilience
        </h3>
        <p className="mt-3 mb-0">
          Review our transparent{" "}
          <Link to="/pricing" style={{ textDecoration: "none", fontWeight: 600 }}>
            pricing &amp; fee structure{" "}
            <i className="fa-solid fa-arrow-right ms-1" aria-hidden="true" />
          </Link>
        </p>
      </div>
    </div>
  );
}

export default Hero;

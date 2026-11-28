import React from "react";
import { Link } from "react-router-dom";

function Education() {
  return (
    <div className="container py-5 border-top">
      <div className="row align-items-center g-4">
        <div className="col-md-5 text-center">
          <div
            className="p-5 rounded-4 border"
            style={{ backgroundColor: "#eff6ff" }}
          >
            <i
              className="fa-solid fa-book-open mb-3"
              style={{ fontSize: "2.5rem", color: "#2563eb" }}
              aria-hidden="true"
            />
            <h4 className="fs-5 fw-semibold mb-1" style={{ color: "#0f172a" }}>
              ApexVault Knowledge Desk
            </h4>
            <p className="text-muted small mb-0">
              Guides on margin math, CNC orders, and API fallback workflows.
            </p>
          </div>
        </div>
        <div className="col-md-7">
          <h2 className="mb-3 fs-2 fw-semibold" style={{ color: "#0f172a" }}>
            Clear documentation &amp; self-service support
          </h2>
          <p className="text-muted">
            Learn how ApexVault calculates weighted-average buy cost, available
            margin, and on-demand NSE quote synchronization without guesswork.
          </p>
          <Link to="/product" style={{ textDecoration: "none", fontWeight: 600 }}>
            Explore platform guides{" "}
            <i className="fa-solid fa-arrow-right ms-1" aria-hidden="true" />
          </Link>
          <p className="text-muted mt-4">
            Have a question about account access, funds, or order execution?
            Browse instant help articles or log a request in the support portal.
          </p>
          <Link to="/support" style={{ textDecoration: "none", fontWeight: 600 }}>
            Visit Support Portal{" "}
            <i className="fa-solid fa-arrow-right ms-1" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default Education;

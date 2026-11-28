import React from "react";
import { Link } from "react-router-dom";

function LeftSection({
  icon,
  badge,
  productName,
  productDescription,
  highlights = [],
  primaryLabel,
  primaryTo,
  secondaryLabel,
  secondaryTo,
}) {
  return (
    <div className="container py-5 border-bottom">
      <div className="row align-items-center g-5">
        <div className="col-lg-5">
          <div
            className="p-4 rounded-4 border"
            style={{ backgroundColor: "#f8fafc" }}
          >
            <div className="d-flex align-items-center justify-content-between mb-3">
              <div
                className="d-inline-flex align-items-center justify-content-center rounded-3"
                style={{
                  width: "46px",
                  height: "46px",
                  backgroundColor: "#eff6ff",
                  color: "#2563eb",
                  fontSize: "1.25rem",
                }}
              >
                <i className={icon} aria-hidden="true" />
              </div>
              <span
                className="badge rounded-pill px-3 py-2"
                style={{
                  backgroundColor: "#e2e8f0",
                  color: "#334155",
                  fontSize: "0.7rem",
                }}
              >
                {badge}
              </span>
            </div>
            <ul className="list-unstyled mb-0 small text-muted">
              {highlights.map((item) => (
                <li className="py-2 border-top d-flex align-items-center gap-2" key={item}>
                  <i
                    className="fa-solid fa-check"
                    style={{ color: "#10b981" }}
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="col-lg-7">
          <h2 className="fw-semibold mb-3" style={{ color: "#0f172a" }}>
            {productName}
          </h2>
          <p className="text-muted mb-4" style={{ lineHeight: 1.7 }}>
            {productDescription}
          </p>
          <div className="d-flex flex-wrap gap-4">
            {primaryTo && (
              <Link
                to={primaryTo}
                style={{ textDecoration: "none", fontWeight: 600 }}
              >
                {primaryLabel}{" "}
                <i className="fa-solid fa-arrow-right ms-1" aria-hidden="true" />
              </Link>
            )}
            {secondaryTo && (
              <Link
                to={secondaryTo}
                style={{ textDecoration: "none", fontWeight: 600 }}
              >
                {secondaryLabel}{" "}
                <i className="fa-solid fa-arrow-right ms-1" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default LeftSection;

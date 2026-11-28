import React from "react";
import { Link } from "react-router-dom";

function RightSection({
  icon,
  badge,
  productName,
  productDescription,
  highlights = [],
  linkLabel,
  linkTo,
}) {
  return (
    <div className="container py-5 border-bottom">
      <div className="row align-items-center g-5">
        <div className="col-lg-7 order-2 order-lg-1">
          <h2 className="fw-semibold mb-3" style={{ color: "#0f172a" }}>
            {productName}
          </h2>
          <p className="text-muted mb-4" style={{ lineHeight: 1.7 }}>
            {productDescription}
          </p>
          {linkTo && (
            <Link
              to={linkTo}
              style={{ textDecoration: "none", fontWeight: 600 }}
            >
              {linkLabel}{" "}
              <i className="fa-solid fa-arrow-right ms-1" aria-hidden="true" />
            </Link>
          )}
        </div>

        <div className="col-lg-5 order-1 order-lg-2">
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
                  backgroundColor: "#ecfdf5",
                  color: "#059669",
                  fontSize: "1.25rem",
                }}
              >
                <i className={icon} aria-hidden="true" />
              </div>
              <span
                className="badge rounded-pill px-3 py-2"
                style={{
                  backgroundColor: "#dcfce7",
                  color: "#15803d",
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
      </div>
    </div>
  );
}

export default RightSection;

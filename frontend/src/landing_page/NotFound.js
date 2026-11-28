import React from "react";
import { Link } from "react-router-dom";

function NotFound() {
  return (
    <div className="container py-5 my-5">
      <div className="row justify-content-center text-center py-4">
        <div className="col-md-7">
          <p
            style={{
              color: "#2563eb",
              fontWeight: 600,
              letterSpacing: "1px",
              fontSize: "0.9rem",
              marginBottom: "8px",
            }}
          >
            404 ERROR
          </p>
          <h1 className="fs-2 fw-semibold mb-3" style={{ color: "#0f172a" }}>
            Page not found
          </h1>
          <p className="text-muted mb-4" style={{ fontSize: "1rem" }}>
            We couldn&apos;t find the page you were looking for. Head back to
            ApexVault&apos;s homepage or sign in to launch ApexDesk.
          </p>
          <div className="d-flex justify-content-center gap-3">
            <Link
              to="/"
              className="btn px-4 py-2"
              style={{
                backgroundColor: "#2563eb",
                color: "#fff",
                fontWeight: 600,
                borderRadius: "6px",
              }}
            >
              Go to Home
            </Link>
            <Link
              to="/login"
              className="btn btn-outline-secondary px-4 py-2"
              style={{ borderRadius: "6px" }}
            >
              Login / Signup
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default NotFound;

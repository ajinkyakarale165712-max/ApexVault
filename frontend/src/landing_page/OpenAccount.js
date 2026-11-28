import React from "react";
import { Link } from "react-router-dom";

function OpenAccount() {
  return (
    <div className="container py-5 my-4">
      <div
        className="row text-center py-5 px-3 rounded-4 border"
        style={{ backgroundColor: "#f8fafc" }}
      >
        <div className="col-lg-8 mx-auto">
          <h2 className="fw-semibold mb-3" style={{ color: "#0f172a" }}>
            Ready to launch your ApexVault workspace?
          </h2>
          <p className="text-muted mb-4">
            Create an account or sign in to access ApexDesk—complete with
            isolated demo stocks, on-demand live NSE quotes, and real-time
            margin tracking.
          </p>
          <div className="d-flex justify-content-center gap-3 flex-wrap">
            <Link
              to="/signup"
              className="btn px-4 py-2"
              style={{
                backgroundColor: "#2563eb",
                color: "#ffffff",
                borderRadius: "6px",
                fontWeight: 600,
              }}
            >
              Create Free Account
            </Link>
            <Link
              to="/login"
              className="btn btn-outline-secondary px-4 py-2"
              style={{ borderRadius: "6px", fontWeight: 500 }}
            >
              Login to ApexDesk
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default OpenAccount;

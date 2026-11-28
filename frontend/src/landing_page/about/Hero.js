import React from "react";

function Hero() {
  return (
    <div className="container py-5">
      <div className="row py-4 text-center">
        <div className="col-lg-9 mx-auto">
          <span
            className="badge rounded-pill mb-3 px-3 py-2"
            style={{
              backgroundColor: "#eff6ff",
              color: "#2563eb",
              fontWeight: 600,
              fontSize: "0.76rem",
            }}
          >
            ABOUT APEXVAULT
          </span>
          <h1 className="fs-2 fw-semibold" style={{ color: "#0f172a" }}>
            A clean, cloud-native equity trading and portfolio management
            platform.
          </h1>
        </div>
      </div>

      <div
        className="row py-5 border-top text-muted g-4"
        style={{ lineHeight: "1.8", fontSize: "1.02rem" }}
      >
        <div className="col-md-6">
          <p>
            <strong>ApexVault</strong> is a modern retail equity trading and
            portfolio tracking platform built to keep order execution, margin
            accounting, and market data simple and dependable.
          </p>
          <p>
            Through the <strong>ApexDesk</strong> trading terminal, users can
            manage isolated demo watchlists, trigger on-demand live NSE stock
            quotes, deposit or withdraw equity margin, and track real-time
            holdings, positions, and order history.
          </p>
        </div>
        <div className="col-md-6">
          <p>
            The platform is engineered with a decoupled three-tier architecture
            combining a lightweight web portal, an interactive trading
            dashboard, a JWT-secured REST API, and persistent MongoDB storage.
          </p>
          <p>
            By separating static demo stocks from on-demand live market feeds
            and incorporating health monitoring and fallback storage, ApexVault
            is built to stay responsive even when external market APIs are
            unavailable.
          </p>
        </div>
      </div>
    </div>
  );
}

export default Hero;

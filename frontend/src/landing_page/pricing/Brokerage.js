import React from "react";
import { Link } from "react-router-dom";

const CHARGE_ROWS = [
  { item: "Account Opening & Onboarding", charge: "₹0 (Free)" },
  { item: "Annual Maintenance Charges (AMC)", charge: "₹0" },
  { item: "Equity Delivery Orders (CNC)", charge: "₹0 Brokerage" },
  { item: "Instant Fund Deposit (UPI) & Withdrawal", charge: "₹0" },
  { item: "On-Demand Live NSE Market Quote Sync", charge: "Included" },
  { item: "Digital Order Ledger & P&L Analytics", charge: "Included" },
];

function Brokerage() {
  return (
    <div className="container py-5 border-top">
      <div className="row g-4 align-items-start">
        <div className="col-lg-7">
          <h2 className="fs-4 fw-semibold mb-3" style={{ color: "#0f172a" }}>
            Detailed Charge Breakdown
          </h2>
          <div className="table-responsive border rounded-3 bg-white">
            <table className="table table-hover mb-0 align-middle">
              <thead className="table-light">
                <tr>
                  <th className="py-3 ps-3 small text-uppercase text-muted">
                    Service / Segment
                  </th>
                  <th className="py-3 pe-3 text-end small text-uppercase text-muted">
                    ApexVault Fee
                  </th>
                </tr>
              </thead>
              <tbody>
                {CHARGE_ROWS.map((row) => (
                  <tr key={row.item}>
                    <td className="py-3 ps-3 text-dark small">{row.item}</td>
                    <td className="py-3 pe-3 text-end fw-semibold small text-primary">
                      {row.charge}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="col-lg-5">
          <div
            className="p-4 rounded-3 border"
            style={{ backgroundColor: "#f8fafc" }}
          >
            <h3 className="fs-5 fw-semibold mb-3" style={{ color: "#0f172a" }}>
              Margin &amp; Settlement Notes
            </h3>
            <ul
              className="text-muted ps-3 mb-4"
              style={{ lineHeight: "1.85", fontSize: "0.86rem" }}
            >
              <li>
                Buy orders require sufficient available equity margin in{" "}
                <strong>VaultMargin</strong> before execution.
              </li>
              <li>
                Sell orders validate exact held share quantity and settle
                realized P&amp;L back into your opening balance immediately.
              </li>
              <li>
                Demo watchlists can be cleared or restored per account without
                affecting existing holdings or order history.
              </li>
              <li>
                All order records are stored digitally inside your authenticated
                account ledger.
              </li>
            </ul>
            <Link
              to="/support"
              className="btn btn-sm btn-outline-primary px-3"
              style={{ borderRadius: "6px", fontWeight: 500 }}
            >
              Questions about fees? Visit Support →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Brokerage;

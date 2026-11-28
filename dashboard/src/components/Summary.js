import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import "../styles/Summary.css";
import {
  APP_EVENTS,
  formatINR,
  getErrorMessage,
  getStoredUser,
  round2,
  subscribeAppEvents,
} from "../utils/appUtils";

const formatCompactINR = (value) => {
  const num = round2(value);
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";

  if (abs >= 10000000) {
    return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  }
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  }
  if (abs >= 1000) {
    return `${sign}₹${(abs / 1000).toFixed(2)}k`;
  }
  return `${sign}₹${abs.toFixed(2)}`;
};

const Summary = () => {
  const [allHoldings, setAllHoldings] = useState([]);
  const [funds, setFunds] = useState({
    openingBalance: 0,
    usedMargin: 0,
    payin: 0,
    availableMargin: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchSummaryData = useCallback(async (signal) => {
    const [holdingsRes, fundsRes] = await Promise.allSettled([
      axios.get("/allHoldings", { signal }),
      axios.get("/funds", { signal }),
    ]);

    if (signal?.aborted) return;

    const errors = [];

    if (holdingsRes.status === "fulfilled") {
      setAllHoldings(
        Array.isArray(holdingsRes.value.data) ? holdingsRes.value.data : []
      );
    } else if (
      !axios.isCancel(holdingsRes.reason) &&
      holdingsRes.reason?.name !== "CanceledError"
    ) {
      errors.push(getErrorMessage(holdingsRes.reason, "Failed to load holdings."));
    }

    if (fundsRes.status === "fulfilled") {
      if (fundsRes.value.data) {
        setFunds(fundsRes.value.data);
      }
    } else if (
      !axios.isCancel(fundsRes.reason) &&
      fundsRes.reason?.name !== "CanceledError"
    ) {
      errors.push(getErrorMessage(fundsRes.reason, "Failed to load funds."));
    }

    setError(errors.join(" "));
    setLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchSummaryData(controller.signal);

    const unsubEvents = subscribeAppEvents(
      [
        APP_EVENTS.ORDER_PLACED,
        APP_EVENTS.FUNDS_UPDATED,
        APP_EVENTS.MARKET_SYNCED,
      ],
      () => fetchSummaryData()
    );

    return () => {
      controller.abort();
      unsubEvents();
    };
  }, [fetchSummaryData]);

  const firstName = useMemo(() => {
    const user = getStoredUser();
    return user?.name?.trim()?.split(/\s+/)[0] || "User";
  }, []);

  const {
    totalInvestment,
    currentValue,
    totalPnL,
    pnlPercentage,
    totalAccountValue,
    cashPercent,
    investedPercent,
  } = useMemo(() => {
    const invested = round2(
      allHoldings.reduce(
        (sum, stock) => sum + Number(stock.avg || 0) * Number(stock.qty || 0),
        0
      )
    );
    const current = round2(
      allHoldings.reduce(
        (sum, stock) => sum + Number(stock.price || 0) * Number(stock.qty || 0),
        0
      )
    );
    const pnl = round2(current - invested);
    const pct = invested > 0 ? round2((pnl / invested) * 100) : 0;

    const availCash = Math.max(0, round2(funds.availableMargin));
    const totalVal = round2(availCash + current);
    const cashPct =
      totalVal > 0 ? round2((availCash / totalVal) * 100) : 100;
    const invPct = totalVal > 0 ? round2(100 - cashPct) : 0;

    return {
      totalInvestment: invested,
      currentValue: current,
      totalPnL: pnl,
      pnlPercentage: pct,
      totalAccountValue: totalVal,
      cashPercent: cashPct,
      investedPercent: invPct,
    };
  }, [allHoldings, funds.availableMargin]);

  const isProfit = totalPnL >= 0;
  const pnlSign = totalPnL > 0 ? "+" : totalPnL < 0 ? "-" : "";
  const formattedExactPnL = `${pnlSign}${formatINR(Math.abs(totalPnL))}`;

  return (
    <div className="sum-root">
      {/* Greeting Header */}
      <div className="sum-header">
        <div>
          <h4 className="sum-greeting">Hi, {firstName}</h4>
          <p className="sum-subtext">Portfolio &amp; Margin Overview</p>
        </div>
        <span className="sum-badge">
          <span className="sum-badge-dot" />
          NSE / BSE Active
        </span>
      </div>

      {error && (
        <div className="sum-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="sum-retry-btn"
            onClick={() => {
              setLoading(true);
              fetchSummaryData();
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Two-Column Overview Cards */}
      <div className="sum-grid">
        {/* Equity Card */}
        <div className="sum-card">
          <div className="sum-card-top">
            <div className="sum-card-heading">
              <h5 className="sum-card-title">Equity</h5>
              <span className="sum-card-pill">Margin</span>
            </div>
            <Link to="/funds" className="sum-card-link">
              Manage funds →
            </Link>
          </div>

          <div className="sum-body">
            <div className="sum-primary">
              <h3
                className="sum-big-num"
                title={formatINR(funds.availableMargin)}
              >
                {loading ? "—" : formatCompactINR(funds.availableMargin)}
              </h3>
              <p className="sum-primary-label">Margin available</p>
            </div>

            <div className="sum-vdivider" />

            <div className="sum-secondary">
              <div className="sum-stat-row">
                <span className="sum-stat-label">Margins used</span>
                <span
                  className="sum-stat-val"
                  title={formatINR(funds.usedMargin)}
                >
                  {loading ? "—" : formatCompactINR(funds.usedMargin)}
                </span>
              </div>
              <div className="sum-stat-row">
                <span className="sum-stat-label">Opening balance</span>
                <span
                  className="sum-stat-val"
                  title={formatINR(funds.openingBalance)}
                >
                  {loading ? "—" : formatCompactINR(funds.openingBalance)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Holdings Card */}
        <div className="sum-card">
          <div className="sum-card-top">
            <div className="sum-card-heading">
              <h5 className="sum-card-title">
                Holdings ({allHoldings.length})
              </h5>
              <span className="sum-card-pill">CNC</span>
            </div>
            <Link to="/holdings" className="sum-card-link">
              View holdings →
            </Link>
          </div>

          <div className="sum-body">
            <div className="sum-primary">
              <h3
                className={`sum-big-num ${isProfit ? "profit" : "loss"}`}
                title={formattedExactPnL}
              >
                {loading ? (
                  "—"
                ) : (
                  <>
                    {totalPnL > 0 ? "+" : ""}
                    {formatCompactINR(totalPnL)}
                    <small>
                      {isProfit ? "+" : "-"}
                      {Math.abs(pnlPercentage).toFixed(2)}%
                    </small>
                  </>
                )}
              </h3>
              <p className="sum-primary-label">Unrealized P&amp;L</p>
            </div>

            <div className="sum-vdivider" />

            <div className="sum-secondary">
              <div className="sum-stat-row">
                <span className="sum-stat-label">Current value</span>
                <span
                  className="sum-stat-val"
                  title={formatINR(currentValue)}
                >
                  {loading ? "—" : formatCompactINR(currentValue)}
                </span>
              </div>
              <div className="sum-stat-row">
                <span className="sum-stat-label">Investment</span>
                <span
                  className="sum-stat-val"
                  title={formatINR(totalInvestment)}
                >
                  {loading ? "—" : formatCompactINR(totalInvestment)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Capital Allocation Strip */}
      <div className="sum-allocation-card">
        <div className="sum-allocation-header">
          <div>
            <span className="sum-allocation-title">Total Account Value</span>
            <strong className="sum-allocation-total">
              {loading ? "—" : formatINR(totalAccountValue)}
            </strong>
          </div>
          <div className="sum-allocation-legend">
            <span className="sum-legend-item">
              <span className="sum-legend-dot cash" />
              Available Cash ({cashPercent.toFixed(1)}%)
            </span>
            <span className="sum-legend-item">
              <span className="sum-legend-dot equity" />
              Invested Equity ({investedPercent.toFixed(1)}%)
            </span>
          </div>
        </div>

        <div className="sum-allocation-track" aria-hidden="true">
          <div
            className="sum-allocation-fill cash"
            style={{ width: `${cashPercent}%` }}
          />
          <div
            className="sum-allocation-fill equity"
            style={{ width: `${investedPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
};

export default Summary;

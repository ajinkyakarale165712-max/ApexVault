import React, {
  useState,
  useEffect,
  useContext,
  useMemo,
  useCallback,
} from "react";
import axios from "axios";
import GeneralContext from "./GeneralContext";
import PortfolioStressSimulator from "./PortfolioStressSimulator";
import { VerticalGraph } from "./VerticalGraph";
import "../styles/Holdings.css";
import {
  APP_EVENTS,
  formatINR,
  getErrorMessage,
  round2,
  subscribeAppEvents,
} from "../utils/appUtils";

const Holdings = () => {
  const [allHoldings, setAllHoldings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortConfig, setSortConfig] = useState({
    key: "name",
    direction: "asc",
  });

  const generalContext = useContext(GeneralContext);

  const fetchHoldings = useCallback(async (signal) => {
    try {
      const res = await axios.get("/allHoldings", { signal });
      setAllHoldings(Array.isArray(res.data) ? res.data : []);
      setError("");
    } catch (err) {
      if (axios.isCancel(err) || err.name === "CanceledError") return;
      setError(getErrorMessage(err, "Failed to load portfolio holdings."));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchHoldings(controller.signal);

    const unsubscribe = subscribeAppEvents(
      [APP_EVENTS.ORDER_PLACED, APP_EVENTS.MARKET_SYNCED],
      () => fetchHoldings()
    );

    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [fetchHoldings]);

  const enrichedHoldings = useMemo(
    () =>
      allHoldings.map((stock) => {
        const qty = Math.max(0, Math.floor(Number(stock.qty) || 0));
        const avg = round2(stock.avg);
        const ltp = round2(stock.price);
        const investedVal = round2(avg * qty);
        const curVal = round2(ltp * qty);
        const pnl = round2(curVal - investedVal);
        const netPct = avg > 0 ? round2(((ltp - avg) / avg) * 100) : 0;
        const dayStr = String(stock.day || "+0.00%");

        return {
          ...stock,
          qty,
          avg,
          ltp,
          investedVal,
          curVal,
          pnl,
          netStr: `${netPct >= 0 ? "+" : ""}${netPct.toFixed(2)}%`,
          dayStr,
          isProfit: pnl >= 0,
          isDayLoss: Boolean(stock.isLoss) || dayStr.startsWith("-"),
        };
      }),
    [allHoldings]
  );

  const visibleHoldings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const dir = sortConfig.direction === "asc" ? 1 : -1;

    return enrichedHoldings
      .filter((item) => !query || item.name?.toLowerCase().includes(query))
      .sort((a, b) =>
        sortConfig.key === "name"
          ? String(a.name || "").localeCompare(String(b.name || "")) * dir
          : ((a[sortConfig.key] || 0) - (b[sortConfig.key] || 0)) * dir
      );
  }, [enrichedHoldings, searchQuery, sortConfig]);

  const { totalInvestment, currentValue, totalPnL, pnlPercentage } =
    useMemo(() => {
      const invested = round2(
        enrichedHoldings.reduce((sum, item) => sum + item.investedVal, 0)
      );
      const current = round2(
        enrichedHoldings.reduce((sum, item) => sum + item.curVal, 0)
      );
      const pnl = round2(current - invested);

      return {
        totalInvestment: invested,
        currentValue: current,
        totalPnL: pnl,
        pnlPercentage: invested > 0 ? round2((pnl / invested) * 100) : 0,
      };
    }, [enrichedHoldings]);

  const chartData = useMemo(
    () => ({
      labels: enrichedHoldings.map((stock) => stock.name),
      datasets: [
        {
          label: "Invested Value (₹)",
          data: enrichedHoldings.map((stock) => stock.investedVal),
          backgroundColor: "rgba(148, 163, 184, 0.55)",
          borderRadius: 4,
        },
        {
          label: "Current Value (₹)",
          data: enrichedHoldings.map((stock) => stock.curVal),
          backgroundColor: "rgba(56, 126, 209, 0.75)",
          borderRadius: 4,
        },
      ],
    }),
    [enrichedHoldings]
  );

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  };

  const handleSortKeyDown = (e, key) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleSort(key);
    }
  };

  const getAriaSort = (key) => {
    if (sortConfig.key !== key) return "none";
    return sortConfig.direction === "asc" ? "ascending" : "descending";
  };

  const renderSortArrow = (key) =>
    sortConfig.key === key
      ? sortConfig.direction === "asc"
        ? " ↑"
        : " ↓"
      : null;

  const [invWhole, invDecimal] = formatINR(totalInvestment).split(".");
  const [curWhole, curDecimal] = formatINR(currentValue).split(".");
  const isTotalProfit = totalPnL >= 0;

  if (loading) {
    return <div className="hld-loading">Loading portfolio holdings...</div>;
  }

  return (
    <div className="hld-root">
      <div className="hld-header">
        <div className="hld-title-group">
          <h3 className="hld-title">Holdings ({allHoldings.length})</h3>
          <span className="hld-pill">CNC</span>
        </div>

        {allHoldings.length > 0 && (
          <input
            type="text"
            className="hld-search"
            placeholder="Filter holdings..."
            aria-label="Filter holdings by symbol"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        )}
      </div>

      {error && (
        <div className="hld-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="hld-retry-btn"
            onClick={() => {
              setLoading(true);
              fetchHoldings();
            }}
          >
            Retry
          </button>
        </div>
      )}

      {!error && allHoldings.length === 0 ? (
        <div className="hld-empty">
          <p className="hld-empty-title">
            You don&apos;t have any stocks in your holdings yet
          </p>
          <p className="hld-empty-sub">
            Select any instrument from your watchlist on the left and click{" "}
            <strong>Buy</strong> to build your portfolio.
          </p>
        </div>
      ) : allHoldings.length > 0 ? (
        <>
          <div className="hld-kpi-grid">
            <div className="hld-kpi-card">
              <p className="hld-kpi-label">Total investment</p>
              <h5 className="hld-kpi-val">
                {invWhole}
                <span>.{invDecimal}</span>
              </h5>
            </div>

            <div className="hld-kpi-card">
              <p className="hld-kpi-label">Current value</p>
              <h5 className="hld-kpi-val">
                {curWhole}
                <span>.{curDecimal}</span>
              </h5>
            </div>

            <div className="hld-kpi-card">
              <p className="hld-kpi-label">Total P&amp;L</p>
              <h5
                className={`hld-kpi-val ${isTotalProfit ? "profit" : "loss"}`}
              >
                {totalPnL > 0 ? "+" : totalPnL < 0 ? "-" : ""}
                {formatINR(Math.abs(totalPnL))}
                <small>
                  ({isTotalProfit ? "+" : "-"}
                  {Math.abs(pnlPercentage).toFixed(2)}%)
                </small>
              </h5>
            </div>
          </div>

          <PortfolioStressSimulator
            holdings={enrichedHoldings}
            totalInvestment={totalInvestment}
            currentValue={currentValue}
          />

          <div className="order-table hld-table-wrap">
            <table>
              <thead>
                <tr>
                  <th
                    className="hld-sortable"
                    tabIndex={0}
                    aria-sort={getAriaSort("name")}
                    onClick={() => handleSort("name")}
                    onKeyDown={(e) => handleSortKeyDown(e, "name")}
                  >
                    Instrument{renderSortArrow("name")}
                  </th>
                  <th>Qty.</th>
                  <th>Avg. cost</th>
                  <th>LTP</th>
                  <th
                    className="hld-sortable"
                    tabIndex={0}
                    aria-sort={getAriaSort("curVal")}
                    onClick={() => handleSort("curVal")}
                    onKeyDown={(e) => handleSortKeyDown(e, "curVal")}
                  >
                    Cur. val{renderSortArrow("curVal")}
                  </th>
                  <th
                    className="hld-sortable"
                    tabIndex={0}
                    aria-sort={getAriaSort("pnl")}
                    onClick={() => handleSort("pnl")}
                    onKeyDown={(e) => handleSortKeyDown(e, "pnl")}
                  >
                    P&amp;L{renderSortArrow("pnl")}
                  </th>
                  <th>Net chg.</th>
                  <th>Day chg.</th>
                  <th className="hld-action-col">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleHoldings.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="hld-no-match">
                      No holdings match &ldquo;{searchQuery}&rdquo;
                    </td>
                  </tr>
                ) : (
                  visibleHoldings.map((stock, index) => {
                    const profClass = stock.isProfit ? "profit" : "loss";
                    const dayClass = stock.isDayLoss ? "loss" : "profit";

                    return (
                      <tr key={stock._id || stock.name || index}>
                        <td>
                          <div className="hld-symbol-cell">
                            <span className="hld-symbol">{stock.name}</span>
                            <span className="hld-exch">NSE</span>
                          </div>
                        </td>
                        <td>{stock.qty}</td>
                        <td>{formatINR(stock.avg)}</td>
                        <td>{formatINR(stock.ltp)}</td>
                        <td className="hld-bold">{formatINR(stock.curVal)}</td>
                        <td className={profClass}>
                          {stock.pnl > 0 ? "+" : stock.pnl < 0 ? "-" : ""}
                          {formatINR(Math.abs(stock.pnl))}
                        </td>
                        <td className={profClass}>{stock.netStr}</td>
                        <td className={dayClass}>{stock.dayStr}</td>
                        <td className="hld-action-col">
                          <div className="hld-actions">
                            <button
                              type="button"
                              className="hld-btn buy"
                              title={`Buy more ${stock.name}`}
                              aria-label={`Buy more ${stock.name}`}
                              onClick={() =>
                                generalContext.openBuyWindow(
                                  stock.name,
                                  "BUY",
                                  stock.ltp
                                )
                              }
                            >
                              B
                            </button>
                            <button
                              type="button"
                              className="hld-btn sell"
                              title={`Sell ${stock.name}`}
                              aria-label={`Sell ${stock.name}`}
                              onClick={() =>
                                generalContext.openBuyWindow(
                                  stock.name,
                                  "SELL",
                                  stock.ltp
                                )
                              }
                            >
                              S
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="hld-chart-card">
            <h4 className="hld-chart-title">
              Invested vs. Current Value by Holding
            </h4>
            <VerticalGraph data={chartData} />
          </div>
        </>
      ) : null}
    </div>
  );
};

export default Holdings;

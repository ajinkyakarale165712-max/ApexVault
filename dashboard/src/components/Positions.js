import React, {
  useState,
  useEffect,
  useContext,
  useMemo,
  useCallback,
} from "react";
import axios from "axios";
import GeneralContext from "./GeneralContext";
import "../styles/Positions.css";
import {
  APP_EVENTS,
  formatINR,
  getErrorMessage,
  round2,
  subscribeAppEvents,
} from "../utils/appUtils";

const Positions = () => {
  const [allPositions, setAllPositions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const generalContext = useContext(GeneralContext);

  const fetchPositions = useCallback(async (signal) => {
    try {
      const res = await axios.get("/allPositions", { signal });
      setAllPositions(Array.isArray(res.data) ? res.data : []);
      setError("");
    } catch (err) {
      if (axios.isCancel(err) || err.name === "CanceledError") return;
      setError(getErrorMessage(err, "Failed to load open positions."));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchPositions(controller.signal);

    const unsubscribe = subscribeAppEvents(
      [APP_EVENTS.ORDER_PLACED, APP_EVENTS.MARKET_SYNCED],
      () => fetchPositions(),
    );

    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [fetchPositions]);

  const enrichedPositions = useMemo(
    () =>
      allPositions.map((stock) => {
        const qty = Math.max(0, Math.floor(Number(stock.qty) || 0));
        const avg = round2(stock.avg);
        const ltp = round2(stock.price);
        const exposure = round2(ltp * qty);
        const pnl = round2((ltp - avg) * qty);
        const netPct = avg > 0 ? round2(((ltp - avg) / avg) * 100) : 0;

        return {
          ...stock,
          qty,
          avg,
          ltp,
          exposure,
          pnl,
          chgStr: `${netPct >= 0 ? "+" : ""}${netPct.toFixed(2)}%`,
          isProfit: pnl >= 0,
        };
      }),
    [allPositions],
  );

  const visiblePositions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return enrichedPositions.filter(
      (item) => !query || item.name?.toLowerCase().includes(query),
    );
  }, [enrichedPositions, searchQuery]);

  const { totalExposure, totalPnL } = useMemo(
    () => ({
      totalExposure: round2(
        enrichedPositions.reduce((sum, item) => sum + item.exposure, 0),
      ),
      totalPnL: round2(
        enrichedPositions.reduce((sum, item) => sum + item.pnl, 0),
      ),
    }),
    [enrichedPositions],
  );

  if (loading) {
    return <div className="pos-loading">Loading open positions...</div>;
  }

  const isTotalProfit = totalPnL >= 0;

  return (
    <div className="pos-root">
      <div className="pos-header">
        <div className="pos-title-group">
          <h3 className="pos-title">Positions ({allPositions.length})</h3>
          <span className="pos-pill">LIVE</span>
        </div>

        {allPositions.length > 0 && (
          <input
            type="text"
            className="pos-search"
            placeholder="Filter positions..."
            aria-label="Filter positions by symbol"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        )}
      </div>

      {error && (
        <div className="pos-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="pos-retry-btn"
            onClick={() => {
              setLoading(true);
              fetchPositions();
            }}
          >
            Retry
          </button>
        </div>
      )}

      {!error && allPositions.length === 0 ? (
        <div className="pos-empty">
          <p className="pos-empty-title">
            You don&apos;t have any open positions yet
          </p>
          <p className="pos-empty-sub">
            Hover over any stock in your watchlist on the left and click{" "}
            <strong>Buy</strong> to open a position.
          </p>
        </div>
      ) : allPositions.length > 0 ? (
        <>
          <div className="pos-kpi-grid">
            <div className="pos-kpi-card">
              <p className="pos-kpi-label">Open exposure</p>
              <h5 className="pos-kpi-val">{formatINR(totalExposure)}</h5>
            </div>

            <div className="pos-kpi-card">
              <p className="pos-kpi-label">Total P&amp;L</p>
              <h5
                className={`pos-kpi-val ${isTotalProfit ? "profit" : "loss"}`}
              >
                {totalPnL > 0 ? "+" : totalPnL < 0 ? "-" : ""}
                {formatINR(Math.abs(totalPnL))}
              </h5>
            </div>
          </div>

          <div className="order-table pos-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="pos-left">Instrument</th>
                  <th>Qty.</th>
                  <th>Avg.</th>
                  <th>LTP</th>
                  <th>P&amp;L</th>
                  <th>Chg.</th>
                  <th className="pos-action-col">Action</th>
                </tr>
              </thead>
              <tbody>
                {visiblePositions.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="pos-no-match">
                      No positions match &ldquo;{searchQuery}&rdquo;
                    </td>
                  </tr>
                ) : (
                  visiblePositions.map((stock, index) => {
                    const profClass = stock.isProfit ? "profit" : "loss";

                    return (
                      <tr key={stock._id || stock.name || index}>
                        <td>
                          <span className="pos-product-badge">
                            {stock.product || "CNC"}
                          </span>
                        </td>
                        <td className="pos-left">
                          <div className="pos-symbol-cell">
                            <span className="pos-symbol">{stock.name}</span>
                            <span className="pos-exch">NSE</span>
                          </div>
                        </td>
                        <td>{stock.qty}</td>
                        <td>{formatINR(stock.avg)}</td>
                        <td>{formatINR(stock.ltp)}</td>
                        <td className={profClass}>
                          {stock.pnl > 0 ? "+" : stock.pnl < 0 ? "-" : ""}
                          {formatINR(Math.abs(stock.pnl))}
                        </td>
                        <td className={profClass}>{stock.chgStr}</td>
                        <td className="pos-action-col">
                          <div className="pos-actions">
                            <button
                              type="button"
                              className="pos-btn add"
                              title={`Add to ${stock.name}`}
                              aria-label={`Add to ${stock.name} position`}
                              onClick={() =>
                                generalContext.openBuyWindow(
                                  stock.name,
                                  "BUY",
                                  stock.ltp,
                                )
                              }
                            >
                              + Add
                            </button>
                            <button
                              type="button"
                              className="pos-btn exit"
                              title={`Exit full ${stock.name} position`}
                              aria-label={`Exit ${stock.name} position`}
                              onClick={() =>
                                generalContext.openBuyWindow(
                                  stock.name,
                                  "SELL",
                                  stock.ltp,
                                  { isExit: true, initialQty: stock.qty },
                                )
                              }
                            >
                              Exit
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot>
                <tr className="pos-tfoot-row">
                  <td colSpan="5" className="pos-tfoot-label">
                    Total P&amp;L
                  </td>
                  <td className={isTotalProfit ? "profit" : "loss"}>
                    {totalPnL > 0 ? "+" : totalPnL < 0 ? "-" : ""}
                    {formatINR(Math.abs(totalPnL))}
                  </td>
                  <td colSpan="2" />
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
};

export default Positions;

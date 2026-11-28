import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { DeleteOutlined } from "@mui/icons-material";
import "../styles/Orders.css";
import {
  APP_EVENTS,
  emitAppEvent,
  formatINR,
  getErrorMessage,
  round2,
  subscribeAppEvents,
} from "../utils/appUtils";

const formatOrderTime = (order) => {
  let dateObj = null;

  if (order?.createdAt) {
    dateObj = new Date(order.createdAt);
  } else if (typeof order?._id === "string" && order._id.length >= 8) {
    const seconds = parseInt(order._id.substring(0, 8), 16);
    if (Number.isFinite(seconds) && seconds > 0) {
      dateObj = new Date(seconds * 1000);
    }
  }

  if (!dateObj || Number.isNaN(dateObj.getTime())) return "—";

  const timeStr = dateObj.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const dateStr = dateObj.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });

  return `${timeStr} • ${dateStr}`;
};

const Orders = () => {
  const [allOrders, setAllOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterMode, setFilterMode] = useState("ALL"); // "ALL" | "BUY" | "SELL"
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const fetchOrders = useCallback(async (signal) => {
    try {
      const res = await axios.get("/allOrders", { signal });
      setAllOrders(Array.isArray(res.data) ? res.data : []);
      setError("");
    } catch (err) {
      if (axios.isCancel(err) || err.name === "CanceledError") return;
      setError(getErrorMessage(err, "Failed to load order book."));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchOrders(controller.signal);

    const unsubscribe = subscribeAppEvents(APP_EVENTS.ORDER_PLACED, () =>
      fetchOrders(),
    );

    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [fetchOrders]);

  useEffect(() => {
    if (!confirmClear) return undefined;
    const timer = setTimeout(() => setConfirmClear(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmClear]);

  const handleDeleteOrder = async (orderId) => {
    if (!orderId || deletingId === orderId) return;
    try {
      setDeletingId(orderId);
      setError("");
      await axios.delete(`/orders/${orderId}`);
      setAllOrders((prev) => prev.filter((item) => item._id !== orderId));
      emitAppEvent(APP_EVENTS.FUNDS_UPDATED);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to delete order."));
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearHistory = async () => {
    if (isClearing) return;
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }

    try {
      setIsClearing(true);
      setError("");
      await axios.delete("/orders");
      setAllOrders([]);
      setConfirmClear(false);
      emitAppEvent(APP_EVENTS.FUNDS_UPDATED);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to clear order history."));
    } finally {
      setIsClearing(false);
    }
  };

  const { buyCount, sellCount, totalBuyValue, totalSellValue, totalTurnover } =
    useMemo(() => {
      let buys = 0;
      let sells = 0;
      let buyVal = 0;
      let sellVal = 0;

      allOrders.forEach((order) => {
        const status = String(order.status || "EXECUTED").toUpperCase();
        const qty = Math.max(0, Math.floor(Number(order.qty) || 0));
        const price = round2(order.price);
        const val = round2(qty * price);

        if (order.mode === "SELL") {
          sells += 1;
          if (status === "EXECUTED") sellVal += val;
        } else {
          buys += 1;
          if (status === "EXECUTED") buyVal += val;
        }
      });

      const roundedBuy = round2(buyVal);
      const roundedSell = round2(sellVal);

      return {
        buyCount: buys,
        sellCount: sells,
        totalBuyValue: roundedBuy,
        totalSellValue: roundedSell,
        totalTurnover: round2(roundedBuy + roundedSell),
      };
    }, [allOrders]);

  const displayedOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allOrders.filter((order) => {
      const matchesMode =
        filterMode === "ALL" ? true : order.mode === filterMode;
      const matchesQuery = !query || order.name?.toLowerCase().includes(query);
      return matchesMode && matchesQuery;
    });
  }, [allOrders, filterMode, searchQuery]);

  if (loading) {
    return <div className="orders-loading">Loading order book...</div>;
  }

  return (
    <div className="orders-root">
      <div className="orders-header">
        <div className="orders-title-group">
          <h3 className="orders-title">Order Book</h3>
          <span className="orders-count-badge">{allOrders.length}</span>
        </div>

        <div className="orders-header-actions">
          {allOrders.length > 0 && (
            <input
              type="text"
              className="orders-search"
              placeholder="Filter symbol..."
              aria-label="Filter orders by symbol"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          )}

          <div className="orders-filters">
            <button
              type="button"
              className={`orders-filter-btn ${
                filterMode === "ALL" ? "active" : ""
              }`}
              onClick={() => setFilterMode("ALL")}
            >
              All ({allOrders.length})
            </button>
            <button
              type="button"
              className={`orders-filter-btn ${
                filterMode === "BUY" ? "active" : ""
              }`}
              onClick={() => setFilterMode("BUY")}
            >
              Buy ({buyCount})
            </button>
            <button
              type="button"
              className={`orders-filter-btn ${
                filterMode === "SELL" ? "active" : ""
              }`}
              onClick={() => setFilterMode("SELL")}
            >
              Sell ({sellCount})
            </button>
          </div>

          {allOrders.length > 0 && (
            <button
              type="button"
              disabled={isClearing}
              className={`orders-clear-btn ${confirmClear ? "confirm" : ""}`}
              onClick={handleClearHistory}
            >
              <DeleteOutlined className="orders-delete-icon" />
              {isClearing
                ? "Clearing..."
                : confirmClear
                  ? "Confirm Clear?"
                  : "Clear History"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="orders-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="orders-retry-btn"
            onClick={() => {
              setLoading(true);
              fetchOrders();
            }}
          >
            Retry
          </button>
        </div>
      )}

      {!error && allOrders.length === 0 ? (
        <div className="orders-empty">
          <p className="orders-empty-text">
            You haven&apos;t placed any orders yet
          </p>
          <p className="orders-empty-sub">
            Select any instrument from your watchlist on the left to execute a
            Buy or Sell order.
          </p>
          <Link to="/" className="orders-start-btn">
            Back to Dashboard
          </Link>
        </div>
      ) : allOrders.length > 0 ? (
        <>
          {/* Order Book Turnover KPIs */}
          <div className="orders-kpi-grid">
            <div className="orders-kpi-card">
              <p className="orders-kpi-label">Total buy value</p>
              <h5 className="orders-kpi-val buy">{formatINR(totalBuyValue)}</h5>
            </div>

            <div className="orders-kpi-card">
              <p className="orders-kpi-label">Total sell value</p>
              <h5 className="orders-kpi-val sell">
                {formatINR(totalSellValue)}
              </h5>
            </div>

            <div className="orders-kpi-card">
              <p className="orders-kpi-label">Total traded turnover</p>
              <h5 className="orders-kpi-val">{formatINR(totalTurnover)}</h5>
            </div>
          </div>

          {displayedOrders.length === 0 ? (
            <div className="orders-empty">
              <p className="orders-empty-text">
                No matching {filterMode !== "ALL" ? filterMode : ""} orders
                found
              </p>
            </div>
          ) : (
            <div className="orders-table-wrap">
              <table className="orders-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Instrument</th>
                    <th>Type</th>
                    <th>Qty.</th>
                    <th>Avg. Price</th>
                    <th>Total Value</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedOrders.map((order, index) => {
                    const rowStatus = String(
                      order.status || "EXECUTED"
                    ).toUpperCase();
                    const qty = Math.max(0, Math.floor(Number(order.qty) || 0));
                    const price = round2(order.price);
                    const total =
                      rowStatus === "CANCELLED" ? 0 : round2(qty * price);
                    const isSell = order.mode === "SELL";
                    const isRowDeleting = deletingId === order._id;

                    return (
                      <tr key={order._id || index}>
                        <td className="orders-time">
                          {formatOrderTime(order)}
                        </td>
                        <td>
                          <div className="orders-symbol-cell">
                            <span className="orders-symbol">{order.name}</span>
                            <span className="orders-exch">NSE</span>
                          </div>
                        </td>
                        <td>
                          <span
                            className={`orders-mode-pill ${
                              isSell ? "sell" : "buy"
                            }`}
                          >
                            {order.mode || "BUY"}
                          </span>
                        </td>
                        <td>{qty}</td>
                        <td>{formatINR(price)}</td>
                        <td className="orders-total">{formatINR(total)}</td>
                        <td>
                          {(() => {
                            const status = String(
                              order.status || "EXECUTED"
                            ).toUpperCase();
                            const statusClass =
                              status === "QUEUED"
                                ? "queued"
                                : status === "CANCELLED"
                                ? "cancelled"
                                : "executed";
                            const statusLabel =
                              status === "QUEUED"
                                ? "QUEUED"
                                : status === "CANCELLED"
                                ? "CANCELLED"
                                : "EXECUTED";
                            return (
                              <div className="orders-status-wrap">
                                <span
                                  className={`orders-status-pill ${statusClass}`}
                                  title={order.note || statusLabel}
                                >
                                  <span className="orders-status-dot" />
                                  {statusLabel}
                                </span>
                                {order.note && (
                                  <span className="orders-status-note">
                                    {order.note}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="orders-delete-btn"
                            title="Delete order"
                            aria-label={`Delete ${order.name} order`}
                            disabled={isRowDeleting}
                            onClick={() => handleDeleteOrder(order._id)}
                          >
                            <DeleteOutlined className="orders-delete-icon" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};

export default Orders;

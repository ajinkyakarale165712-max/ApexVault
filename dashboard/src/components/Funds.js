import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import axios from "axios";
import "../styles/Funds.css";
import {
  APP_EVENTS,
  emitAppEvent,
  formatINR,
  getErrorMessage,
  round2,
  subscribeAppEvents,
} from "../utils/appUtils";

const MAX_WALLET_CASH_CAP = 700000;

const normalizeFunds = (payload) => {
  const src = payload?.funds || payload || {};
  return {
    openingBalance: round2(src.openingBalance ?? 0),
    usedMargin: round2(src.usedMargin ?? 0),
    payin: round2(src.payin ?? 0),
    availableMargin: round2(src.availableMargin ?? 0),
  };
};

const Funds = () => {
  const [funds, setFunds] = useState({
    openingBalance: 0,
    usedMargin: 0,
    payin: 0,
    availableMargin: 0,
  });
  const [fetching, setFetching] = useState(true);
  const [activeAction, setActiveAction] = useState(null); // "ADD" | "WITHDRAW" | null
  const [amount, setAmount] = useState("");
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [loading, setLoading] = useState(false);
  const [commodityEnabled, setCommodityEnabled] = useState(false);

  const amountInputRef = useRef(null);
  const fetchAbortRef = useRef(null);
  const submittingRef = useRef(false);

  const fetchFunds = useCallback(async () => {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    try {
      const res = await axios.get("/funds", { signal: controller.signal });
      if (controller.signal.aborted) return;

      if (res.data) {
        setFunds(normalizeFunds(res.data));
      }
      setFeedback((prev) =>
        prev.type === "error" ? { type: "", text: "" } : prev
      );
    } catch (err) {
      if (
        controller.signal.aborted ||
        axios.isCancel(err) ||
        err?.name === "CanceledError"
      ) {
        return;
      }
      setFeedback({
        type: "error",
        text: getErrorMessage(err, "Failed to load funds details."),
      });
    } finally {
      if (!controller.signal.aborted) {
        setFetching(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchFunds();

    const unsubscribe = subscribeAppEvents(
      [APP_EVENTS.ORDER_PLACED, APP_EVENTS.FUNDS_UPDATED],
      () => {
        fetchFunds();
      }
    );

    return () => {
      fetchAbortRef.current?.abort();
      unsubscribe();
    };
  }, [fetchFunds]);

  const closePanel = useCallback(() => {
    if (loading) return;
    setActiveAction(null);
    setAmount("");
  }, [loading]);

  useEffect(() => {
    if (!activeAction) return undefined;

    const focusTimer = setTimeout(() => {
      amountInputRef.current?.focus();
    }, 30);

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closePanel();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeAction, closePanel]);

  const { availableMargin, usedMargin, totalCapital, utilizationPct } =
    useMemo(() => {
      const avail = round2(funds.availableMargin);
      const used = round2(funds.usedMargin);
      const total = round2(Math.max(0, avail) + Math.max(0, used));
      const pct = total > 0 ? round2((Math.max(0, used) / total) * 100) : 0;

      return {
        availableMargin: avail,
        usedMargin: used,
        totalCapital: total,
        utilizationPct: pct,
      };
    }, [funds.availableMargin, funds.usedMargin]);

  const parsedAmount = round2(amount);
  const isWithdraw = activeAction === "WITHDRAW";
  const remainingDepositRoom = Math.max(
    0,
    round2(MAX_WALLET_CASH_CAP - totalCapital)
  );

  const liveValidationError = useMemo(() => {
    if (!activeAction || amount === "") return "";
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return `Please enter a valid amount greater than ${formatINR(0)}.`;
    }
    if (!isWithdraw && parsedAmount > remainingDepositRoom + 0.005) {
      return remainingDepositRoom <= 0
        ? `Account has reached the ${formatINR(
            MAX_WALLET_CASH_CAP
          )} maximum cash cap.`
        : `Exceeds ${formatINR(
            MAX_WALLET_CASH_CAP
          )} cash cap (Remaining deposit room: ${formatINR(
            remainingDepositRoom
          )}).`;
    }
    if (isWithdraw && parsedAmount > availableMargin) {
      return `Exceeds withdrawable margin (Max: ${formatINR(
        availableMargin
      )}).`;
    }
    return "";
  }, [
    activeAction,
    amount,
    parsedAmount,
    isWithdraw,
    remainingDepositRoom,
    availableMargin,
  ]);

  const isSubmitDisabled =
    loading ||
    fetching ||
    amount === "" ||
    !Number.isFinite(parsedAmount) ||
    parsedAmount <= 0 ||
    Boolean(liveValidationError);

  const openPanel = (mode) => {
    if (loading) return;
    setActiveAction((prev) => (prev === mode ? null : mode));
    setAmount("");
    setFeedback({ type: "", text: "" });
  };

  const handleAmountBlur = () => {
    if (amount !== "" && Number(amount) > 0) {
      setAmount(String(round2(amount)));
    }
  };

  const handleTransaction = async (e) => {
    e.preventDefault();
    if (submittingRef.current) return;

    if (isSubmitDisabled) {
      setFeedback({
        type: "error",
        text: liveValidationError || "Please enter a valid positive amount.",
      });
      return;
    }

    const actionMode = activeAction;
    const endpoint = actionMode === "ADD" ? "/funds/add" : "/funds/withdraw";

    try {
      submittingRef.current = true;
      setLoading(true);
      setFeedback({ type: "", text: "" });

      const res = await axios.post(endpoint, { amount: parsedAmount });
      setFunds(normalizeFunds(res.data));
      setFeedback({
        type: "success",
        text:
          actionMode === "ADD"
            ? `${formatINR(parsedAmount)} added to your equity margin.`
            : `${formatINR(parsedAmount)} withdrawn to your bank account.`,
      });
      setActiveAction(null);
      setAmount("");
      emitAppEvent(APP_EVENTS.FUNDS_UPDATED);
    } catch (err) {
      setFeedback({
        type: "error",
        text: getErrorMessage(err, "Transaction failed. Try again."),
      });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const renderAmount = (val) => (fetching ? "—" : formatINR(val));

  return (
    <div className="funds-root">
      <div className="funds-topbar">
        <p className="funds-topbar-note">
          Instant, zero-cost fund transfers with UPI
        </p>
        <div className="funds-topbar-actions">
          <button
            type="button"
            disabled={loading || fetching}
            aria-expanded={activeAction === "ADD"}
            className="funds-btn funds-btn-add"
            onClick={() => openPanel("ADD")}
          >
            Add funds
          </button>
          <button
            type="button"
            disabled={loading || fetching}
            aria-expanded={activeAction === "WITHDRAW"}
            className="funds-btn funds-btn-withdraw"
            onClick={() => openPanel("WITHDRAW")}
          >
            Withdraw
          </button>
        </div>
      </div>

      {activeAction && (
        <div className="funds-action-panel">
          <div className="funds-action-header">
            <h4 className="funds-action-title">
              {activeAction === "ADD" ? "Add Funds (UPI)" : "Withdraw Funds"}
            </h4>

            <div className="funds-presets">
              {activeAction === "ADD" ? (
                <>
                  {[1000, 5000, 10000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={loading || remainingDepositRoom <= 0}
                      className="funds-preset-chip"
                      onClick={() =>
                        setAmount((prev) =>
                          String(
                            Math.min(
                              remainingDepositRoom,
                              round2((Number(prev) || 0) + preset)
                            )
                          )
                        )
                      }
                    >
                      +₹{preset.toLocaleString("en-IN")}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={loading || remainingDepositRoom <= 0}
                    className="funds-preset-chip"
                    onClick={() => setAmount(String(remainingDepositRoom))}
                    title="Fill up to ₹7,00,000 maximum cash cap"
                  >
                    Cap ({formatINR(remainingDepositRoom)} left)
                  </button>
                </>
              ) : (
                <>
                  {[0.25, 0.5].map((ratio) => {
                    const chipVal = round2(availableMargin * ratio);
                    return (
                      <button
                        key={ratio}
                        type="button"
                        disabled={loading || chipVal <= 0}
                        className="funds-preset-chip"
                        onClick={() => setAmount(String(chipVal))}
                      >
                        {ratio * 100}%
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    disabled={loading || availableMargin <= 0}
                    className="funds-preset-chip"
                    onClick={() => setAmount(String(availableMargin))}
                  >
                    Max ({formatINR(availableMargin)})
                  </button>
                </>
              )}
            </div>
          </div>

          <form
            className="funds-action-form"
            onSubmit={handleTransaction}
            noValidate
          >
            <input
              ref={amountInputRef}
              type="number"
              min="0.01"
              step="0.01"
              placeholder="Enter amount in ₹"
              aria-label={
                activeAction === "ADD"
                  ? "Deposit amount in rupees"
                  : "Withdrawal amount in rupees"
              }
              disabled={loading}
              className="funds-input"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (feedback.text) setFeedback({ type: "", text: "" });
              }}
              onBlur={handleAmountBlur}
            />
            <button
              type="submit"
              disabled={isSubmitDisabled}
              className={`funds-btn ${
                activeAction === "ADD" ? "funds-btn-add" : "funds-btn-withdraw"
              }`}
            >
              {loading
                ? "Processing..."
                : activeAction === "ADD"
                ? "Confirm Deposit"
                : "Confirm Withdraw"}
            </button>
            <button
              type="button"
              disabled={loading}
              className="funds-btn funds-btn-cancel"
              onClick={closePanel}
            >
              Cancel
            </button>
          </form>

          {liveValidationError && (
            <p className="funds-inline-warn" role="alert">
              {liveValidationError}
            </p>
          )}
        </div>
      )}

      {feedback.text && (
        <p className={`funds-feedback ${feedback.type}`} role="alert">
          {feedback.text}
        </p>
      )}

      <div className="funds-grid">
        {/* Equity Margin Card */}
        <div className="funds-card">
          <div className="funds-card-head">
            <h3 className="funds-section-title">Equity</h3>
            <span className="funds-util-badge">
              {fetching ? "—" : `${utilizationPct.toFixed(1)}% margin used`}
            </span>
          </div>

          {/* Margin Utilization Bar */}
          <div className="funds-util-wrap">
            <div className="funds-util-track" aria-hidden="true">
              <div
                className="funds-util-fill"
                style={{
                  width: fetching ? "0%" : `${Math.min(100, utilizationPct)}%`,
                }}
              />
            </div>
            <div className="funds-util-meta">
              <span>Deployed: {renderAmount(usedMargin)}</span>
              <span>Total Capital: {renderAmount(totalCapital)}</span>
            </div>
          </div>

          <div className="funds-row">
            <span className="funds-row-label">Available margin</span>
            <span className="funds-row-val highlight">
              {renderAmount(funds.availableMargin)}
            </span>
          </div>
          <div className="funds-row">
            <span className="funds-row-label">Used margin</span>
            <span className="funds-row-val">
              {renderAmount(funds.usedMargin)}
            </span>
          </div>
          <div className="funds-row">
            <span className="funds-row-label">Available cash</span>
            <span className="funds-row-val">
              {renderAmount(funds.availableMargin)}
            </span>
          </div>

          <hr className="funds-divider" />

          <div className="funds-row">
            <span className="funds-row-label">Opening Balance</span>
            <span className="funds-row-val">
              {renderAmount(funds.openingBalance)}
            </span>
          </div>
          <div className="funds-row">
            <span className="funds-row-label">Payin</span>
            <span className="funds-row-val">{renderAmount(funds.payin)}</span>
          </div>
          <div className="funds-row">
            <span className="funds-row-label">SPAN</span>
            <span className="funds-row-val">{formatINR(0)}</span>
          </div>
          <div className="funds-row">
            <span className="funds-row-label">Delivery margin</span>
            <span className="funds-row-val">
              {renderAmount(funds.usedMargin)}
            </span>
          </div>
          <div className="funds-row">
            <span className="funds-row-label">Exposure</span>
            <span className="funds-row-val">{formatINR(0)}</span>
          </div>
          <div className="funds-row">
            <span className="funds-row-label">Options premium</span>
            <span className="funds-row-val">{formatINR(0)}</span>
          </div>

          <hr className="funds-divider" />

          <div className="funds-row">
            <span className="funds-row-label">Collateral (Liquid funds)</span>
            <span className="funds-row-val">{formatINR(0)}</span>
          </div>
          <div className="funds-row">
            <span className="funds-row-label">Collateral (Equity)</span>
            <span className="funds-row-val">{formatINR(0)}</span>
          </div>
          <div className="funds-row">
            <span className="funds-row-label">Total Collateral</span>
            <span className="funds-row-val">{formatINR(0)}</span>
          </div>
        </div>

        {/* Commodity Card */}
        <div className="funds-card funds-commodity-box">
          {commodityEnabled ? (
            <div className="funds-commodity-active">
              <span className="funds-commodity-badge">MCX REQUEST SENT</span>
              <h4 className="funds-commodity-heading">
                Commodity Segment Activation Queued
              </h4>
              <p className="funds-commodity-text">
                Your MCX commodity trading request is under review. You can
                continue trading NSE/BSE equities seamlessly in the meantime.
              </p>
              <button
                type="button"
                className="funds-btn funds-btn-cancel"
                onClick={() => setCommodityEnabled(false)}
              >
                Cancel Request
              </button>
            </div>
          ) : (
            <>
              <p className="funds-commodity-text">
                You don&apos;t have a commodity account
              </p>
              <button
                type="button"
                className="funds-btn funds-btn-withdraw"
                onClick={() => setCommodityEnabled(true)}
              >
                Open Account
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Funds;

import React, {
  useState,
  useEffect,
  useContext,
  useMemo,
  useRef,
  useCallback,
} from "react";
import axios from "axios";
import GeneralContext from "./GeneralContext";
import "../styles/BuyActionWindow.css";
import {
  APP_EVENTS,
  emitAppEvent,
  formatINR,
  getErrorMessage,
  round2,
  subscribeAppEvents,
} from "../utils/appUtils";

const BuyActionWindow = ({
  uid,
  mode = "BUY",
  price = 0,
  isExit = false,
  initialQty = 1,
}) => {
  const { closeBuyWindow, failSafeStatus, remainingSeconds, notify } =
    useContext(GeneralContext);
  const qtyInputRef = useRef(null);
  const submittingRef = useRef(false);
  const marginEditedRef = useRef(false);
  const isOutageActive = Boolean(failSafeStatus?.isLiveDisconnected);

  const normalizedSymbol = String(uid || "").trim().toUpperCase();
  const initialMode = String(mode).toUpperCase() === "SELL" ? "SELL" : "BUY";

  const [orderMode, setOrderMode] = useState(initialMode);
  const [exitPositionMode, setExitPositionMode] = useState(
    initialMode === "SELL" && Boolean(isExit)
  );
  const [lockedMarketPrice, setLockedMarketPrice] = useState(() =>
    Math.max(0, round2(price))
  );
  const [quoteSource, setQuoteSource] = useState("api");
  const [stockQuantity, setStockQuantity] = useState(() =>
    Math.max(1, Math.floor(Number(initialQty) || 1))
  );
  const [committedMargin, setCommittedMargin] = useState(() => {
    const startQty = Math.max(1, Math.floor(Number(initialQty) || 1));
    const startPrice = Math.max(0, round2(price));
    return startPrice > 0 ? String(round2(startQty * startPrice)) : "";
  });

  const [availableMargin, setAvailableMargin] = useState(null);
  const [holding, setHolding] = useState(null);
  const [holdingsLoaded, setHoldingsLoaded] = useState(false);
  const [holdingsFetchFailed, setHoldingsFetchFailed] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Reset form when symbol / mode / initial props change
  useEffect(() => {
    const nextMode = String(mode).toUpperCase() === "SELL" ? "SELL" : "BUY";
    const nextExit = nextMode === "SELL" && Boolean(isExit);
    const nextPrice = Math.max(0, round2(price));
    const nextQty = Math.max(1, Math.floor(Number(initialQty) || 1));

    marginEditedRef.current = false;
    setOrderMode(nextMode);
    setExitPositionMode(nextExit);
    setLockedMarketPrice(nextPrice);
    setStockQuantity(nextQty);
    setCommittedMargin(
      nextPrice > 0 ? String(round2(nextQty * nextPrice)) : ""
    );
    setErrorMsg("");

    const focusTimer = setTimeout(() => {
      qtyInputRef.current?.focus();
    }, 30);
    return () => clearTimeout(focusTimer);
  }, [normalizedSymbol, mode, price, isExit, initialQty]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !submitting) {
        closeBuyWindow();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [submitting, closeBuyWindow]);

  // Fetch authoritative read-only API price per stock (updates ONLY on open or API refresh)
  const syncAuthoritativeQuote = useCallback(
    async (signal) => {
      if (!normalizedSymbol) return;
      try {
        const res = await axios.get(
          `/market/quote/${encodeURIComponent(normalizedSymbol)}`,
          { signal }
        );
        if (signal?.aborted) return;
        const apiPrice = round2(res.data?.price);
        if (apiPrice > 0) {
          setLockedMarketPrice(apiPrice);
          setQuoteSource(res.data?.source || "api");
          if (!marginEditedRef.current) {
            setCommittedMargin((prevMargin) => {
              const q = Math.max(1, Math.floor(Number(stockQuantity) || 1));
              return String(round2(q * apiPrice));
            });
          }
        }
      } catch {
        // Keep current locked price snapshot if network call is aborted or offline
      }
    },
    [normalizedSymbol, stockQuantity]
  );

  // Subscribe strictly to explicit API refresh / recovery events so price switches ONLY on API refresh
  useEffect(() => {
    const controller = new AbortController();
    syncAuthoritativeQuote(controller.signal);

    const unsubscribe = subscribeAppEvents([APP_EVENTS.MARKET_SYNCED], () => {
      syncAuthoritativeQuote();
    });

    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [syncAuthoritativeQuote, isOutageActive]);

  // Load user wallet funds, holdings (including Purchased At avg cost), and already-queued orders
  useEffect(() => {
    const controller = new AbortController();
    setHoldingsLoaded(false);
    setHoldingsFetchFailed(false);
    setHolding(null);

    Promise.allSettled([
      axios.get("/funds", { signal: controller.signal }),
      axios.get("/allHoldings", { signal: controller.signal }),
      axios.get("/allOrders", { signal: controller.signal }),
    ]).then(([fundsRes, holdingsRes, ordersRes]) => {
      if (controller.signal.aborted) return;

      const queuedOrders =
        ordersRes.status === "fulfilled" && Array.isArray(ordersRes.value.data)
          ? ordersRes.value.data.filter(
              (o) => String(o.status || "").toUpperCase() === "QUEUED"
            )
          : [];

      const queuedBuyMargin = queuedOrders
        .filter((o) => String(o.mode || "").toUpperCase() === "BUY")
        .reduce(
          (sum, o) =>
            sum +
            round2(
              o.committedAmount || Number(o.qty || 0) * Number(o.price || 0)
            ),
          0
        );

      const queuedSellQty = queuedOrders
        .filter(
          (o) =>
            String(o.mode || "").toUpperCase() === "SELL" &&
            String(o.name || "").toUpperCase() === normalizedSymbol
        )
        .reduce(
          (sum, o) => sum + Math.max(0, Math.floor(Number(o.qty) || 0)),
          0
        );

      if (fundsRes.status === "fulfilled") {
        const rawAvail = round2(fundsRes.value.data?.availableMargin ?? 0);
        setAvailableMargin(Math.max(0, round2(rawAvail - queuedBuyMargin)));
      }

      if (holdingsRes.status === "fulfilled") {
        const list = Array.isArray(holdingsRes.value.data)
          ? holdingsRes.value.data
          : [];
        const match = list.find(
          (item) => String(item.name || "").toUpperCase() === normalizedSymbol
        );
        if (match) {
          const remainingQty = Math.max(
            0,
            Math.floor(Number(match.qty) || 0) - queuedSellQty
          );
          setHolding({ ...match, qty: remainingQty });
          if (exitPositionMode && remainingQty > 0) {
            setStockQuantity(remainingQty);
            if (!marginEditedRef.current && lockedMarketPrice > 0) {
              setCommittedMargin(String(round2(remainingQty * lockedMarketPrice)));
            }
          }
        } else {
          setHolding(null);
        }
      } else {
        setHoldingsFetchFailed(true);
      }

      setHoldingsLoaded(true);
    });

    return () => controller.abort();
  }, [normalizedSymbol, exitPositionMode, lockedMarketPrice]);

  const isSell = orderMode === "SELL";
  const modeClass = isSell ? "sell" : "buy";

  const parsedQty = Math.max(0, Math.floor(Number(stockQuantity) || 0));
  const parsedPrice = Math.max(0, round2(lockedMarketPrice));
  const parsedMargin = Math.max(0, round2(committedMargin));

  const calculations = useMemo(() => {
    const ownedQty = holding
      ? Math.max(0, Math.floor(Number(holding.qty) || 0))
      : 0;
    const avgBuyPrice = holding ? round2(holding.avg) : 0;

    // On BUY, shares purchased are governed by floor(CommittedMargin / PricePerStock)
    const affordableBuyShares =
      !isSell && parsedPrice > 0
        ? Math.floor((parsedMargin + 1e-6) / parsedPrice)
        : 0;
    const effectiveBuyQty = !isSell
      ? Math.max(0, affordableBuyShares)
      : parsedQty;
    const estimatedSpend = !isSell
      ? round2(effectiveBuyQty * parsedPrice)
      : round2(parsedQty * parsedPrice);
    const unspentRemainder =
      !isSell && parsedMargin > estimatedSpend
        ? round2(parsedMargin - estimatedSpend)
        : 0;

    const currentMarketValue = round2(parsedQty * parsedPrice);

    const maxBuyQty =
      availableMargin !== null && parsedPrice > 0
        ? Math.max(0, Math.floor((availableMargin + 1e-6) / parsedPrice))
        : 0;

    const projectedAvgPrice =
      !isSell && ownedQty > 0 && effectiveBuyQty > 0 && parsedPrice > 0
        ? round2(
            (ownedQty * avgBuyPrice + effectiveBuyQty * parsedPrice) /
              (ownedQty + effectiveBuyQty)
          )
        : avgBuyPrice;

    const estimatedRealizedPnL =
      isSell && ownedQty > 0 && parsedQty > 0 && parsedPrice > 0
        ? round2((parsedPrice - avgBuyPrice) * parsedQty)
        : null;

    const insufficientWalletMargin =
      !isSell && availableMargin !== null && parsedMargin > availableMargin + 0.005;

    const marginBelowOneShareOnline =
      !isSell && !isOutageActive && parsedMargin > 0 && affordableBuyShares < 1;

    const sellFloorAboveMarketOnline =
      isSell &&
      !isOutageActive &&
      parsedQty >= 1 &&
      parsedMargin > currentMarketValue + 0.005;

    const insufficientHoldings =
      isSell &&
      holdingsLoaded &&
      !holdingsFetchFailed &&
      (ownedQty === 0 || parsedQty > ownedQty);

    let liveWarning = "";
    if (isSell && holdingsFetchFailed) {
      liveWarning =
        "Unable to verify your holdings right now. Please reopen and try again.";
    } else if (parsedPrice <= 0) {
      liveWarning = "Waiting for valid stock price from market feed.";
    } else if (isSell && parsedQty < 1) {
      liveWarning = "Minimum sell quantity is 1 share.";
    } else if (parsedMargin <= 0) {
      liveWarning = isSell
        ? `Minimum proceeds floor must be greater than ${formatINR(0)}.`
        : `Committed margin must be greater than ${formatINR(0)}.`;
    } else if (insufficientWalletMargin) {
      liveWarning = `Committed margin exceeds available balance by ${formatINR(
        round2(parsedMargin - availableMargin)
      )}.`;
    } else if (marginBelowOneShareOnline) {
      liveWarning = `Committed margin (${formatINR(
        parsedMargin
      )}) is below 1 stock's price (${formatINR(
        parsedPrice
      )}/stock). Increase margin to buy at least 1 share.`;
    } else if (insufficientHoldings) {
      liveWarning =
        ownedQty === 0
          ? `You do not hold any shares of ${normalizedSymbol} to sell.`
          : `You only hold ${ownedQty} share${
              ownedQty === 1 ? "" : "s"
            } of ${normalizedSymbol}.`;
    } else if (sellFloorAboveMarketOnline) {
      liveWarning = `Current market proceeds (${formatINR(
        currentMarketValue
      )}) are below your minimum floor (${formatINR(
        parsedMargin
      )}). Lower the floor to execute now.`;
    }

    const isSubmitDisabled =
      submitting ||
      !normalizedSymbol ||
      !holdingsLoaded ||
      (isSell && holdingsFetchFailed) ||
      parsedPrice <= 0 ||
      parsedMargin <= 0 ||
      (isSell && parsedQty < 1) ||
      (!isSell && !isOutageActive && effectiveBuyQty < 1) ||
      insufficientWalletMargin ||
      insufficientHoldings ||
      sellFloorAboveMarketOnline;

    return {
      ownedQty,
      avgBuyPrice,
      affordableBuyShares,
      effectiveBuyQty,
      estimatedSpend,
      unspentRemainder,
      currentMarketValue,
      maxBuyQty,
      projectedAvgPrice,
      estimatedRealizedPnL,
      insufficientHoldings,
      liveWarning,
      isSubmitDisabled,
    };
  }, [
    holding,
    isSell,
    parsedPrice,
    parsedMargin,
    parsedQty,
    availableMargin,
    isOutageActive,
    holdingsLoaded,
    holdingsFetchFailed,
    normalizedSymbol,
    submitting,
  ]);

  const {
    ownedQty,
    avgBuyPrice,
    affordableBuyShares,
    effectiveBuyQty,
    estimatedSpend,
    unspentRemainder,
    currentMarketValue,
    maxBuyQty,
    projectedAvgPrice,
    estimatedRealizedPnL,
    insufficientHoldings,
    liveWarning,
    isSubmitDisabled,
  } = calculations;

  const switchMode = (targetMode, exitFlag = false) => {
    if (submitting) return;
    marginEditedRef.current = false;
    setOrderMode(targetMode);
    setExitPositionMode(exitFlag);
    setErrorMsg("");

    const nextQty =
      targetMode === "SELL" && exitFlag && ownedQty > 0
        ? ownedQty
        : Math.max(1, parsedQty || 1);
    setStockQuantity(nextQty);
    if (parsedPrice > 0) {
      setCommittedMargin(String(round2(nextQty * parsedPrice)));
    }
  };

  const handleQtyChange = (e) => {
    if (exitPositionMode) return;
    const raw = e.target.value;
    setErrorMsg("");
    marginEditedRef.current = false;

    if (raw === "") {
      setStockQuantity("");
      setCommittedMargin("");
      return;
    }
    const nextQty = Math.max(0, Math.floor(Number(raw) || 0));
    setStockQuantity(nextQty);
    if (parsedPrice > 0 && nextQty > 0) {
      setCommittedMargin(String(round2(nextQty * parsedPrice)));
    }
  };

  const handleMarginChange = (e) => {
    const raw = e.target.value;
    setErrorMsg("");
    marginEditedRef.current = true;

    if (raw === "") {
      setCommittedMargin("");
      return;
    }
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 0) {
      setCommittedMargin(raw);
      if (!isSell && parsedPrice > 0) {
        const sharesInMargin = Math.floor((round2(num) + 1e-6) / parsedPrice);
        if (sharesInMargin >= 1) {
          setStockQuantity(sharesInMargin);
        } else {
          setStockQuantity(1);
        }
      }
    }
  };

  const handleMarginBlur = () => {
    if (committedMargin !== "" && Number(committedMargin) > 0) {
      setCommittedMargin(String(round2(committedMargin)));
    }
  };

  const handleOrderSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setErrorMsg("");

    if (isSubmitDisabled) {
      setErrorMsg(liveWarning || "Please check order quantity and margin.");
      return;
    }

    const submitQty = isSell
      ? Math.max(1, parsedQty)
      : Math.max(1, effectiveBuyQty || 1);

    try {
      submittingRef.current = true;
      setSubmitting(true);
      const res = await axios.post("/newOrder", {
        name: normalizedSymbol,
        qty: submitQty,
        price: parsedPrice,
        committedMargin: parsedMargin,
        mode: orderMode,
        isExit: exitPositionMode,
      });

      emitAppEvent(APP_EVENTS.ORDER_PLACED);
      emitAppEvent(APP_EVENTS.FUNDS_UPDATED);

      if (res.data?.queued) {
        notify({
          type: "warning",
          title: `Order Queued (${
            exitPositionMode ? "EXIT" : orderMode
          } ${normalizedSymbol})`,
          message: isSell
            ? `${submitQty} sh queued (Min floor ${formatINR(
                parsedMargin
              )}). Settles automatically if live recovery price meets floor.`
            : `Committed margin ${formatINR(
                parsedMargin
              )} queued. Will buy max affordable whole shares once Live API reconnects.`,
        });
      } else {
        const executedOrder = res.data?.order;
        const finalQty = executedOrder?.qty ?? submitQty;
        const finalPrice = round2(executedOrder?.price ?? parsedPrice);
        const finalTotal = round2(finalQty * finalPrice);
        const actionTitle = exitPositionMode
          ? "Position Exited"
          : isSell
          ? "Sale Confirmed"
          : "Purchase Confirmed";
        const verb = isSell ? "Sold" : "Bought";

        notify({
          type: "success",
          title: `${actionTitle} — ${normalizedSymbol}`,
          message: `${verb} ${finalQty} share${
            finalQty === 1 ? "" : "s"
          } @ ${formatINR(finalPrice)}/stock (Total: ${formatINR(finalTotal)}).`,
        });
      }

      closeBuyWindow();
    } catch (err) {
      setErrorMsg(
        getErrorMessage(err, "Order failed. Check margin or holdings.")
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const quoteTag =
    quoteSource === "live_cache" || quoteSource === "live_api"
      ? "LIVE NSE"
      : "API SNAPSHOT";

  return (
    <div
      className="buy-window-container"
      role="dialog"
      aria-label={`${
        exitPositionMode ? "Exit position" : orderMode
      } ${normalizedSymbol} order window`}
    >
      {/* Header with Buy / Sell / Exit Mode Separation */}
      <div className={`buy-window-header ${modeClass}`}>
        <div className="buy-window-title-group">
          <h4 className="buy-window-symbol">{normalizedSymbol}</h4>
          <span className="buy-window-exchange">NSE</span>
          <span className="buy-window-product">
            {exitPositionMode ? "EXIT ALL" : "CNC"}
          </span>
        </div>

        <div className="buy-window-mode-toggle" role="group" aria-label="Order side">
          <button
            type="button"
            className={`mode-toggle-btn ${!isSell ? "active" : ""}`}
            aria-pressed={!isSell}
            disabled={submitting}
            onClick={() => switchMode("BUY", false)}
          >
            BUY
          </button>
          <button
            type="button"
            className={`mode-toggle-btn ${
              isSell && !exitPositionMode ? "active" : ""
            }`}
            aria-pressed={isSell && !exitPositionMode}
            disabled={submitting}
            onClick={() => switchMode("SELL", false)}
          >
            SELL
          </button>
          {ownedQty > 0 && (
            <button
              type="button"
              className={`mode-toggle-btn ${
                isSell && exitPositionMode ? "active" : ""
              }`}
              aria-pressed={isSell && exitPositionMode}
              disabled={submitting}
              onClick={() => switchMode("SELL", true)}
            >
              EXIT
            </button>
          )}
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleOrderSubmit} noValidate>
        <div className="buy-window-body">
          {isOutageActive && (
            <div className="buy-window-outage-warning" role="status">
              <strong>Live Market API Disconnected (Fail-Safe Active)</strong>
              {remainingSeconds > 0
                ? ` · Reconnecting in ${remainingSeconds}s`
                : ""}
              <br />
              {isSell ? (
                <>
                  Queued {exitPositionMode ? "exit" : "sell"} enforces your{" "}
                  <strong>Min. Proceeds Floor ({formatINR(parsedMargin)})</strong>{" "}
                  on reconnect—cancels automatically if live market value drops
                  below it.
                </>
              ) : (
                <>
                  Your{" "}
                  <strong>Committed Margin ({formatINR(parsedMargin)})</strong>{" "}
                  is queued safely—on reconnect, buys max whole shares that fit
                  within this margin (or auto-cancels with ₹0 deducted if 1
                  share exceeds it).
                </>
              )}
            </div>
          )}

          {/* Context Strip: Held Shares & Quick-Fill */}
          <div className="buy-window-meta-bar">
            <span>
              Held:{" "}
              <strong>
                {!holdingsLoaded
                  ? "—"
                  : holdingsFetchFailed
                  ? "Unavailable"
                  : `${ownedQty} qty`}
              </strong>
            </span>
            {!isSell && ownedQty > 0 && (
              <span>
                Purchased avg: <strong>{formatINR(avgBuyPrice)}/sh</strong>
              </span>
            )}
            {!isSell && maxBuyQty > 0 && (
              <button
                type="button"
                className="quick-fill-btn"
                disabled={submitting}
                onClick={() => {
                  marginEditedRef.current = false;
                  setStockQuantity(maxBuyQty);
                  setCommittedMargin(String(round2(maxBuyQty * parsedPrice)));
                  setErrorMsg("");
                }}
                title="Fill maximum affordable shares from wallet"
              >
                Max ({maxBuyQty})
              </button>
            )}
            {isSell && !exitPositionMode && ownedQty > 0 && (
              <button
                type="button"
                className="quick-fill-btn sell"
                disabled={submitting}
                onClick={() => {
                  marginEditedRef.current = false;
                  setStockQuantity(ownedQty);
                  setCommittedMargin(String(round2(ownedQty * parsedPrice)));
                  setErrorMsg("");
                }}
                title="Set full held share quantity"
              >
                All ({ownedQty})
              </button>
            )}
            {exitPositionMode && (
              <span className="bw-exit-note">Full Position Exit Locked</span>
            )}
          </div>

          {/* Row 1: Editable Quantity + Read-Only Fixed API Price per Stock */}
          <div className="buy-window-inputs">
            <fieldset
              className={`buy-window-field ${modeClass} ${
                exitPositionMode ? "readonly" : ""
              }`}
            >
              <legend>{exitPositionMode ? "Exit Qty. (Locked)" : "Qty."}</legend>
              <input
                ref={qtyInputRef}
                type="number"
                name="qty"
                id="qty"
                aria-label="Quantity"
                min="1"
                step="1"
                readOnly={exitPositionMode}
                disabled={submitting}
                value={stockQuantity}
                onChange={handleQtyChange}
              />
            </fieldset>

            <fieldset className="buy-window-field readonly">
              <legend>Price per Stock ({quoteTag})</legend>
              <div className="bw-readonly-val" aria-readonly="true">
                <span>{formatINR(parsedPrice)}</span>
                <small>/ stock</small>
              </div>
            </fieldset>
          </div>

          {/* Dedicated Purchased-At Price Row Inside Sell / Exit Modal */}
          {isSell && (
            <div className="bw-sell-basis-grid">
              <fieldset className="buy-window-field readonly compact">
                <legend>Purchased at Price (Avg.)</legend>
                <div className="bw-readonly-val" aria-readonly="true">
                  <span>
                    {ownedQty > 0 ? formatINR(avgBuyPrice) : "—"}
                  </span>
                  {ownedQty > 0 && <small>/ stock</small>}
                </div>
              </fieldset>

              <fieldset className="buy-window-field readonly compact">
                <legend>Current Market Value ({parsedQty || 0} sh)</legend>
                <div className="bw-readonly-val" aria-readonly="true">
                  <span>{formatINR(currentMarketValue)}</span>
                </div>
              </fieldset>
            </div>
          )}

          {/* Row 2: Separated Editable Margin / Proceeds Floor Module + Plain-English Label */}
          <div className="bw-margin-module">
            <fieldset className={`buy-window-field ${modeClass}`}>
              <legend>
                {isSell
                  ? exitPositionMode
                    ? "Min. Exit Proceeds Floor (₹)"
                    : "Min. Sell Proceeds Floor (₹)"
                  : "Committed Buy Margin (₹)"}
              </legend>
              <input
                type="number"
                name="committedMargin"
                id="committedMargin"
                aria-label={
                  isSell
                    ? "Minimum sell proceeds floor in rupees"
                    : "Committed buy margin in rupees"
                }
                min="0.01"
                step="0.01"
                disabled={submitting}
                value={committedMargin}
                onChange={handleMarginChange}
                onBlur={handleMarginBlur}
              />
            </fieldset>
            <p className="bw-margin-helper">
              {isSell ? (
                <>
                  Minimum rupee proceeds required to execute this{" "}
                  {exitPositionMode ? "position exit" : "sale"}. Price per stock
                  is fixed to the API feed and updates only on refresh; if API
                  price drops below this floor on reconnect, the order cancels
                  with 0 shares sold.
                </>
              ) : (
                <>
                  Maximum rupee budget committed for this purchase. Automatically
                  buys{" "}
                  <strong>
                    {affordableBuyShares >= 1
                      ? `${affordableBuyShares} whole share${
                          affordableBuyShares === 1 ? "" : "s"
                        } (${formatINR(estimatedSpend)})`
                      : "0 shares"}
                  </strong>{" "}
                  at the API stock price
                  {unspentRemainder > 0
                    ? ` — ${formatINR(unspentRemainder)} unspent stays in your wallet.`
                    : "; any unspent remainder stays in your wallet."}
                </>
              )}
            </p>
          </div>

          {/* Outage Low-Margin Notice (when user tests margin < current snapshot during Fail-Safe) */}
          {!isSell &&
            isOutageActive &&
            parsedMargin > 0 &&
            affordableBuyShares < 1 && (
              <div className="buy-window-calc-pill warn">
                <span>
                  Margin is below snapshot ({formatINR(parsedPrice)}/stock) —
                  auto-cancels on reconnect unless live price drops ≤{" "}
                  {formatINR(parsedMargin)}.
                </span>
              </div>
            )}

          {/* Live Math Preview: New Weighted Avg on Buy OR Est. Realized P&L on Sell */}
          {!isSell &&
            ownedQty > 0 &&
            effectiveBuyQty > 0 &&
            parsedPrice > 0 && (
              <div className="buy-window-calc-pill">
                <span>New weighted avg. price</span>
                <strong>{formatINR(projectedAvgPrice)}/stock</strong>
              </div>
            )}

          {isSell && estimatedRealizedPnL !== null && !insufficientHoldings && (
            <div
              className={`buy-window-calc-pill ${
                estimatedRealizedPnL >= 0 ? "profit" : "loss"
              }`}
            >
              <span>
                Est. realized P&amp;L vs. purchased price (
                {formatINR(avgBuyPrice)}/stock)
              </span>
              <strong>
                {estimatedRealizedPnL > 0 ? "+" : ""}
                {formatINR(estimatedRealizedPnL)}
              </strong>
            </div>
          )}

          {(errorMsg || liveWarning) && (
            <p className="buy-window-error" role="alert">
              {errorMsg || liveWarning}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="buy-window-footer">
          <div className="buy-window-margin-info">
            <span className="margin-req-line">
              {isSell ? (
                <>
                  Est. proceeds <strong>{formatINR(currentMarketValue)}</strong>
                </>
              ) : (
                <>
                  Est. spend{" "}
                  <strong>
                    {formatINR(
                      isOutageActive && effectiveBuyQty < 1
                        ? parsedMargin
                        : estimatedSpend
                    )}
                  </strong>{" "}
                  <small>
                    ({isOutageActive && effectiveBuyQty < 1 ? "queued cap" : `${effectiveBuyQty} sh`})
                  </small>
                </>
              )}
            </span>
            {availableMargin !== null && (
              <span className="margin-avail-line">
                Available wallet: {formatINR(availableMargin)}
              </span>
            )}
          </div>

          <div className="buy-window-actions">
            <button
              type="submit"
              disabled={isSubmitDisabled}
              className={`bw-btn ${isSell ? "bw-btn-sell" : "bw-btn-buy"}`}
            >
              {submitting
                ? isOutageActive
                  ? "Queuing..."
                  : "Placing..."
                : isOutageActive
                ? exitPositionMode
                  ? "Queue Exit"
                  : isSell
                  ? "Queue Sell"
                  : "Queue Buy"
                : exitPositionMode
                ? `Exit All (${ownedQty})`
                : isSell
                ? "Sell"
                : "Buy"}
            </button>
            <button
              type="button"
              disabled={submitting}
              className="bw-btn bw-btn-cancel"
              onClick={closeBuyWindow}
            >
              Cancel
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default BuyActionWindow;

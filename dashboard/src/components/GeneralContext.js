import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import axios from "axios";
import BuyActionWindow from "./BuyActionWindow";
import "../styles/ResilienceBar.css";
import {
  API_URL,
  APP_EVENTS,
  emitAppEvent,
  formatINR,
  getErrorMessage,
  round2,
} from "../utils/appUtils";

const INITIAL_WINDOW_STATE = {
  isOpen: false,
  uid: "",
  mode: "BUY",
  price: 0,
  isExit: false,
  initialQty: 1,
  requestId: 0,
};

const INITIAL_FAILSAFE_STATE = {
  liveApiEnabled: true,
  failSafeActive: false,
  isLiveDisconnected: false,
  reason: "ONLINE",
  startedAt: null,
  endsAt: null,
  remainingMs: 0,
  cooldownRemainingMs: 0,
  triggeredBy: "",
  trackedSymbolsCount: 40,
};

const GeneralContext = React.createContext({
  isOrderWindowOpen: false,
  openBuyWindow: () => {},
  closeBuyWindow: () => {},
  failSafeStatus: INITIAL_FAILSAFE_STATE,
  remainingSeconds: 0,
  cooldownSeconds: 0,
  drillActionLoading: false,
  startFailSafeDrill: async () => {},
  stopFailSafeDrill: async () => {},
  notify: () => {},
});

export const GeneralContextProvider = ({ children }) => {
  const [orderWindow, setOrderWindow] = useState(INITIAL_WINDOW_STATE);
  const [failSafeStatus, setFailSafeStatus] = useState(INITIAL_FAILSAFE_STATE);
  const [drillEndLocalMs, setDrillEndLocalMs] = useState(0);
  const [cooldownEndLocalMs, setCooldownEndLocalMs] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());
  const [drillActionLoading, setDrillActionLoading] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [toasts, setToasts] = useState([]);
  const toastIdRef = useRef(1);
  const wasDisconnectedRef = useRef(false);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(({ type = "info", title = "", message = "" }) => {
    if (!title && !message) return;
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 6500);
  }, []);

  const applyFailSafePayload = useCallback((payload) => {
    if (!payload || typeof payload !== "object") return;
    const localNow = Date.now();
    const nextDisconnected = Boolean(payload.isLiveDisconnected);
    if (nextDisconnected && !wasDisconnectedRef.current) {
      setBannerDismissed(false);
    }
    wasDisconnectedRef.current = nextDisconnected;

    setFailSafeStatus((prev) => ({
      ...prev,
      ...payload,
    }));
    setNowTick(localNow);

    if (payload.failSafeActive && Number(payload.remainingMs) > 0) {
      setDrillEndLocalMs(localNow + Number(payload.remainingMs));
      setCooldownEndLocalMs(0);
    } else {
      setDrillEndLocalMs(0);
      if (Number(payload.cooldownRemainingMs) > 0) {
        setCooldownEndLocalMs(localNow + Number(payload.cooldownRemainingMs));
      } else {
        setCooldownEndLocalMs(0);
      }
    }
  }, []);

  // Tick local countdown smoothly and self-verify recovery if SSE ever lags
  useEffect(() => {
    if (!drillEndLocalMs && !cooldownEndLocalMs) return undefined;
    let verifyingRecovery = false;
    const interval = setInterval(() => {
      const t = Date.now();
      setNowTick(t);
      if (drillEndLocalMs && t >= drillEndLocalMs + 1200) {
        setDrillEndLocalMs(0);
        if (!verifyingRecovery) {
          verifyingRecovery = true;
          axios
            .get("/market/failsafe/status")
            .then((res) => {
              applyFailSafePayload(res.data);
              if (!res.data?.isLiveDisconnected) {
                emitAppEvent(APP_EVENTS.ORDER_PLACED);
                emitAppEvent(APP_EVENTS.FUNDS_UPDATED);
              }
            })
            .catch(() => {});
        }
      }
      if (cooldownEndLocalMs && t >= cooldownEndLocalMs + 500) {
        setCooldownEndLocalMs(0);
      }
    }, 500);
    return () => clearInterval(interval);
  }, [drillEndLocalMs, cooldownEndLocalMs, applyFailSafePayload]);

  // Authenticated Server-Sent Events (SSE) stream for live multi-user alerts
  useEffect(() => {
    let active = true;
    let reconnectTimer = null;
    let controller = null;

    const handleSseMessage = (eventName, rawData) => {
      let data = null;
      try {
        data = JSON.parse(rawData);
      } catch {
        return;
      }

      if (eventName === "system_status") {
        applyFailSafePayload(data);
        return;
      }

      if (eventName === "failsafe_started") {
        applyFailSafePayload(data);
        notify({
          type: "warning",
          title: "Fail-Safe Drill Active (20s)",
          message:
            "Live Market API temporarily disconnected for all active users. Fallback data remains online; orders placed now will queue safely.",
        });
        return;
      }

      if (eventName === "failsafe_recovered") {
        applyFailSafePayload(data);
        emitAppEvent(APP_EVENTS.ORDER_PLACED);
        emitAppEvent(APP_EVENTS.FUNDS_UPDATED);
        notify({
          type: "success",
          title: "Live Market API Reconnected",
          message:
            data.settledCount > 0
              ? `Live feed restored automatically. ${data.settledCount} queued order${
                  data.settledCount === 1 ? "" : "s"
                } settled.`
              : "Live market feed restored automatically. Normal trading resumed.",
        });
        return;
      }

      if (eventName === "order_settled") {
        emitAppEvent(APP_EVENTS.ORDER_PLACED);
        emitAppEvent(APP_EVENTS.FUNDS_UPDATED);
        if (data.status === "EXECUTED") {
          const verb = data.mode === "SELL" ? "Sold" : "Purchased";
          notify({
            type: "success",
            title: `${verb} ${data.qty} ${data.name} (Auto-Recovered)`,
            message: `Executed automatically on reconnect at ${formatINR(
              data.price
            )} (Total: ${formatINR(data.total)}).`,
          });
        } else {
          notify({
            type: "error",
            title: `Queued Order Cancelled (${data.name})`,
            message:
              data.note ||
              "Order could not be settled on recovery due to margin/holdings.",
          });
        }
      }
    };

    const connectStream = async () => {
      if (!active) return;
      let token = "";
      try {
        token = localStorage.getItem("token")?.trim() || "";
      } catch {
        token = "";
      }
      if (!token) return;

      controller = new AbortController();
      try {
        const response = await fetch(`${API_URL}/system/events`, {
          method: "GET",
          headers: {
            Accept: "text/event-stream",
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(`SSE HTTP ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (active) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() || "";

          for (const block of blocks) {
            if (!block.trim() || block.trim().startsWith(":")) continue;
            let eventName = "message";
            const dataLines = [];
            for (const line of block.split("\n")) {
              if (line.startsWith("event:")) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                dataLines.push(line.slice(5).trim());
              }
            }
            if (dataLines.length > 0) {
              handleSseMessage(eventName, dataLines.join("\n"));
            }
          }
        }
      } catch {
        // Reconnect quietly if stream drops (e.g. backend crash recovery!)
      }

      if (active) {
        reconnectTimer = setTimeout(connectStream, 3000);
      }
    };

    // Fetch initial fail-safe status immediately so UI is accurate even before SSE connects
    axios
      .get("/market/failsafe/status")
      .then((res) => {
        if (active) applyFailSafePayload(res.data);
      })
      .catch(() => {});

    connectStream();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (controller) controller.abort();
    };
  }, [applyFailSafePayload, notify]);

  const startFailSafeDrill = useCallback(async () => {
    if (drillActionLoading) return;
    try {
      setDrillActionLoading(true);
      const res = await axios.post("/market/failsafe/start");
      applyFailSafePayload(res.data);
    } catch (err) {
      notify({
        type: "warning",
        title: "Fail-Safe Drill",
        message: getErrorMessage(err, "Unable to start Fail-Safe Drill."),
      });
    } finally {
      setDrillActionLoading(false);
    }
  }, [drillActionLoading, applyFailSafePayload, notify]);

  const stopFailSafeDrill = useCallback(async () => {
    if (drillActionLoading) return;
    try {
      setDrillActionLoading(true);
      const res = await axios.post("/market/failsafe/stop");
      applyFailSafePayload(res.data);
    } catch (err) {
      notify({
        type: "error",
        title: "Reconnect Failed",
        message: getErrorMessage(err, "Unable to reconnect Live API."),
      });
    } finally {
      setDrillActionLoading(false);
    }
  }, [drillActionLoading, applyFailSafePayload, notify]);

  const openBuyWindow = useCallback(
    (uid, mode = "BUY", price = 0, options = {}) => {
      const normalizedUid = String(uid || "").trim().toUpperCase();
      if (!normalizedUid) return;

      const normalizedMode =
        String(mode).toUpperCase() === "SELL" ? "SELL" : "BUY";
      const sanitizedPrice = round2(price);
      const isExit = normalizedMode === "SELL" && Boolean(options?.isExit);
      const initialQty = Math.max(
        1,
        Math.floor(Number(options?.initialQty) || 1)
      );

      setOrderWindow((prev) => ({
        isOpen: true,
        uid: normalizedUid,
        mode: normalizedMode,
        price: sanitizedPrice > 0 ? sanitizedPrice : 0,
        isExit,
        initialQty,
        requestId: prev.requestId + 1,
      }));
    },
    []
  );

  const closeBuyWindow = useCallback(() => {
    setOrderWindow(INITIAL_WINDOW_STATE);
  }, []);

  const remainingSeconds =
    failSafeStatus.failSafeActive && drillEndLocalMs > nowTick
      ? Math.ceil((drillEndLocalMs - nowTick) / 1000)
      : 0;

  const cooldownSeconds =
    !failSafeStatus.failSafeActive && cooldownEndLocalMs > nowTick
      ? Math.ceil((cooldownEndLocalMs - nowTick) / 1000)
      : 0;

  const contextValue = useMemo(
    () => ({
      isOrderWindowOpen: orderWindow.isOpen,
      openBuyWindow,
      closeBuyWindow,
      failSafeStatus,
      remainingSeconds,
      cooldownSeconds,
      drillActionLoading,
      startFailSafeDrill,
      stopFailSafeDrill,
      notify,
    }),
    [
      orderWindow.isOpen,
      openBuyWindow,
      closeBuyWindow,
      failSafeStatus,
      remainingSeconds,
      cooldownSeconds,
      drillActionLoading,
      startFailSafeDrill,
      stopFailSafeDrill,
      notify,
    ]
  );

  return (
    <GeneralContext.Provider value={contextValue}>
      {/* Live Global Fail-Safe Outage Banner (Inline top bar so it never covers controls) */}
      {failSafeStatus.isLiveDisconnected && !bannerDismissed && (
        <div className="resilience-banner" role="status" aria-live="polite">
          <div className="resilience-banner-left">
            <span className="resilience-banner-dot" />
            <div>
              <p className="resilience-banner-title">
                {failSafeStatus.reason === "SERVER_DISABLED"
                  ? "Live Market API Paused by Server Configuration — Fail-Safe Active"
                  : `Fail-Safe Drill Active${
                      failSafeStatus.triggeredBy
                        ? ` (started by ${failSafeStatus.triggeredBy})`
                        : ""
                    } — Live Market API Disconnected`}
              </p>
              <p className="resilience-banner-sub">
                Watchlists, holdings, and orders remain online. Any order placed
                now is safely queued and auto-executes when the Live API
                reconnects.
              </p>
            </div>
          </div>

          <div className="resilience-banner-actions">
            {failSafeStatus.failSafeActive && (
              <>
                <span className="resilience-countdown-pill">
                  Auto-reset: {remainingSeconds}s
                </span>
                <button
                  type="button"
                  className="resilience-reconnect-btn"
                  disabled={drillActionLoading}
                  onClick={stopFailSafeDrill}
                >
                  {drillActionLoading ? "..." : "Reconnect Now"}
                </button>
              </>
            )}
            <button
              type="button"
              className="resilience-banner-dismiss"
              aria-label="Hide outage banner"
              title="Hide banner"
              onClick={() => setBannerDismissed(true)}
            >
              ×
            </button>
          </div>
        </div>
      )}

      {children}

      {orderWindow.isOpen && (
        <BuyActionWindow
          key={`${orderWindow.uid}-${orderWindow.mode}-${orderWindow.requestId}`}
          uid={orderWindow.uid}
          mode={orderWindow.mode}
          price={orderWindow.price}
          isExit={orderWindow.isExit}
          initialQty={orderWindow.initialQty}
        />
      )}

      {/* Floating Real-Time Toast Notifications */}
      {toasts.length > 0 && (
        <div
          className="resilience-toast-stack"
          role="region"
          aria-label="Live notifications"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`resilience-toast ${toast.type}`}
              role="status"
            >
              <div className="resilience-toast-body">
                {toast.title && (
                  <p className="resilience-toast-title">{toast.title}</p>
                )}
                {toast.message && (
                  <p className="resilience-toast-msg">{toast.message}</p>
                )}
              </div>
              <button
                type="button"
                className="resilience-toast-close"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </GeneralContext.Provider>
  );
};

export default GeneralContext;

import React, {
  useState,
  useEffect,
  useContext,
  useMemo,
  useCallback,
  useRef,
} from "react";
import axios from "axios";

import GeneralContext from "./GeneralContext";
import "../styles/WatchList.css";
import {
  APP_EVENTS,
  emitAppEvent,
  formatINR,
  getErrorMessage,
  round2,
  subscribeAppEvents,
} from "../utils/appUtils";

import { Tooltip, Grow } from "@mui/material";
import {
  BarChartOutlined,
  BoltOutlined,
  Close,
  CloudSyncOutlined,
  DeleteOutlined,
  KeyboardArrowDown,
  KeyboardArrowUp,
  LayersOutlined,
  MoreHoriz,
  PushPinOutlined,
  Search,
  Sync,
} from "@mui/icons-material";

import { DoughnutChart } from "./DoughnoutChart";

const PINNED_STORAGE_KEY = "apexvault_pinned_watchlist";

const DEFAULT_DEMO_SYMBOLS = new Set([
  "INFY",
  "ONGC",
  "TCS",
  "KPITTECH",
  "QUICKHEAL",
  "WIPRO",
  "M&M",
  "RELIANCE",
  "HUL",
]);

const POPULAR_NSE_STOCKS = [
  { name: "ZOMATO", price: 264.5, percent: "+2.15%", isDown: false },
  { name: "ICICIBANK", price: 1289.4, percent: "+0.84%", isDown: false },
  { name: "BAJFINANCE", price: 6945.0, percent: "-0.62%", isDown: true },
  { name: "MARUTI", price: 11420.75, percent: "+1.12%", isDown: false },
  { name: "SUNPHARMA", price: 1812.3, percent: "-0.45%", isDown: true },
  { name: "TITAN", price: 3295.6, percent: "+0.95%", isDown: false },
  { name: "LT", price: 3580.2, percent: "+1.40%", isDown: false },
  { name: "ADANIENT", price: 2840.9, percent: "-1.18%", isDown: true },
];

const STATIC_FALLBACK_QUOTES = [
  { name: "INFY", price: 1555.45 },
  { name: "TCS", price: 3194.8 },
  { name: "RELIANCE", price: 2112.4 },
  { name: "WIPRO", price: 577.75 },
  { name: "HUL", price: 512.4 },
  { name: "M&M", price: 779.8 },
];

const isDemoStock = (stock) =>
  stock?.source === "demo" ||
  (!stock?.source && DEFAULT_DEMO_SYMBOLS.has(String(stock?.name || "").toUpperCase()));

const formatPlainPrice = (val) =>
  Number(val || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatSyncTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const WatchList = () => {
  const [watchlist, setWatchlist] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [pinnedNames, setPinnedNames] = useState(() => {
    try {
      const raw = localStorage.getItem(PINNED_STORAGE_KEY) || "[]";
      const saved = JSON.parse(raw);
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [analyticsStock, setAnalyticsStock] = useState(null);

  // Demo bulk-delete & restore state
  const [confirmDeleteDemo, setConfirmDeleteDemo] = useState(false);
  const [isDeletingDemo, setIsDeletingDemo] = useState(false);
  const [isRestoringDemo, setIsRestoringDemo] = useState(false);

  // Live Market API state (strictly separate from Demo/Watchlist)
  const [liveQuotes, setLiveQuotes] = useState([]);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveSyncing, setLiveSyncing] = useState(false);
  const [liveClearing, setLiveClearing] = useState(false);
  const [liveLastSynced, setLiveLastSynced] = useState(null);
  const [liveFromCache, setLiveFromCache] = useState(false);
  const [liveError, setLiveError] = useState("");
  const [chartSourcePreference, setChartSourcePreference] = useState("live");

  // Add-to-watchlist drawer state
  const [showAddPanel, setShowAddPanel] = useState(false);
  const [newSymbol, setNewSymbol] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newPercent, setNewPercent] = useState("+0.50%");
  const [isAdding, setIsAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [deletingSymbol, setDeletingSymbol] = useState(null);

  const symbolInputRef = useRef(null);
  const analyticsCardRef = useRef(null);
  const generalContext = useContext(GeneralContext);

  const fetchWatchlist = useCallback(async (signal) => {
    try {
      const res = await axios.get("/allWatchlist", { signal });
      const items = Array.isArray(res.data) ? res.data : [];
      setWatchlist(items);
      setError("");
    } catch (err) {
      if (axios.isCancel(err) || err.name === "CanceledError") return;
      setError(getErrorMessage(err, "Failed to load watchlist."));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  const fetchLiveQuotes = useCallback(async (signal) => {
    try {
      const res = await axios.get("/market/live", { signal });
      const quotes = Array.isArray(res.data?.quotes) ? res.data.quotes : [];
      setLiveQuotes(quotes);
      setLiveLastSynced(res.data?.lastSyncedAt || null);
      setLiveError("");
    } catch (err) {
      if (axios.isCancel(err) || err.name === "CanceledError") return;
      setLiveError(getErrorMessage(err, "Failed to load live market data."));
    } finally {
      if (!signal?.aborted) {
        setLiveLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchWatchlist(controller.signal);
    fetchLiveQuotes(controller.signal);

    const unsubscribe = subscribeAppEvents(APP_EVENTS.ORDER_PLACED, () => {
      fetchWatchlist();
      fetchLiveQuotes();
    });

    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [fetchWatchlist, fetchLiveQuotes]);

  useEffect(() => {
    if (!generalContext.failSafeStatus?.isLiveDisconnected) {
      setLiveError("");
    }
  }, [generalContext.failSafeStatus?.isLiveDisconnected]);

  useEffect(() => {
    try {
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(pinnedNames));
    } catch {
      // Ignore storage quota errors
    }
  }, [pinnedNames]);

  useEffect(() => {
    if (!analyticsStock) return;
    const sourceList = analyticsStock._isLive ? liveQuotes : watchlist;
    const updated = sourceList.find(
      (s) =>
        String(s.name || "").toUpperCase() ===
        String(analyticsStock.name || "").toUpperCase()
    );
    if (
      updated &&
      (updated.price !== analyticsStock.price ||
        updated.percent !== analyticsStock.percent)
    ) {
      setAnalyticsStock(
        analyticsStock._isLive ? { ...updated, _isLive: true } : updated
      );
    }
  }, [liveQuotes, watchlist, analyticsStock]);

  useEffect(() => {
    if (!analyticsStock?.name) return;
    analyticsCardRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [analyticsStock?.name, analyticsStock?._isLive]);

  useEffect(() => {
    if (!confirmDeleteDemo) return undefined;
    const timer = setTimeout(() => setConfirmDeleteDemo(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmDeleteDemo]);

  useEffect(() => {
    if (!showAddPanel) return undefined;

    const focusTimer = setTimeout(() => {
      symbolInputRef.current?.focus();
    }, 30);

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !isAdding) {
        setShowAddPanel(false);
        setAddError("");
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showAddPanel, isAdding]);

  const handleTogglePin = (stockName) => {
    setPinnedNames((prev) =>
      prev.includes(stockName)
        ? prev.filter((item) => item !== stockName)
        : [stockName, ...prev]
    );
  };

  const handleDeleteStock = async (stock) => {
    const symbolKey = String(stock.name || "").toUpperCase();
    if (!symbolKey || deletingSymbol === symbolKey) return;

    try {
      setDeletingSymbol(symbolKey);
      setError("");
      if (stock._id) {
        await axios.delete(`/watchlist/${stock._id}`);
      }
      setWatchlist((prev) =>
        prev.filter((item) =>
          stock._id
            ? item._id !== stock._id
            : String(item.name || "").toUpperCase() !== symbolKey
        )
      );
      setPinnedNames((prev) =>
        prev.filter((name) => String(name || "").toUpperCase() !== symbolKey)
      );
      if (String(analyticsStock?.name || "").toUpperCase() === symbolKey) {
        setAnalyticsStock(null);
      }
    } catch (err) {
      setError(getErrorMessage(err, `Failed to remove ${stock.name}.`));
    } finally {
      setDeletingSymbol(null);
    }
  };

  const handleDeleteAllDemo = async () => {
    if (isDeletingDemo) return;
    if (!confirmDeleteDemo) {
      setConfirmDeleteDemo(true);
      return;
    }

    try {
      setIsDeletingDemo(true);
      setError("");
      await axios.delete("/watchlist/demo");
      setWatchlist((prev) => prev.filter((stock) => !isDemoStock(stock)));
      setAnalyticsStock((prev) => (prev && isDemoStock(prev) ? null : prev));
      setConfirmDeleteDemo(false);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to delete demo stocks."));
    } finally {
      setIsDeletingDemo(false);
    }
  };

  const handleRestoreDemo = async () => {
    if (isRestoringDemo) return;
    try {
      setIsRestoringDemo(true);
      setError("");
      const res = await axios.post("/watchlist/demo/restore");
      if (Array.isArray(res.data?.watchlist)) {
        setWatchlist(res.data.watchlist);
      } else {
        await fetchWatchlist();
      }
    } catch (err) {
      setError(getErrorMessage(err, "Failed to restore demo stocks."));
    } finally {
      setIsRestoringDemo(false);
    }
  };

  const handleDeleteLiveQuote = async (stock) => {
    const symbolKey = String(stock.name || "").toUpperCase();
    if (!symbolKey || deletingSymbol === symbolKey) return;

    try {
      setDeletingSymbol(symbolKey);
      setLiveError("");
      if (stock._id) {
        await axios.delete(`/market/live/${stock._id}`);
      }
      setLiveQuotes((prev) =>
        prev.filter((item) =>
          stock._id
            ? item._id !== stock._id
            : String(item.name || "").toUpperCase() !== symbolKey
        )
      );
      if (
        analyticsStock?._isLive &&
        String(analyticsStock?.name || "").toUpperCase() === symbolKey
      ) {
        setAnalyticsStock(null);
      }
    } catch (err) {
      setLiveError(
        getErrorMessage(err, `Failed to remove ${stock.name} from live list.`)
      );
    } finally {
      setDeletingSymbol(null);
    }
  };

  const handleSyncLiveMarket = async () => {
    if (liveSyncing) return;
    try {
      setLiveSyncing(true);
      setLiveError("");
      const res = await axios.post("/market/live/sync", {}, { timeout: 40000 });
      const quotes = Array.isArray(res.data?.quotes) ? res.data.quotes : [];
      setLiveQuotes(quotes);
      setLiveLastSynced(res.data?.lastSyncedAt || new Date().toISOString());
      setLiveFromCache(Boolean(res.data?.fromCache));
      if (quotes.length > 0) {
        setChartSourcePreference("live");
      }
      emitAppEvent(APP_EVENTS.MARKET_SYNCED);
    } catch (err) {
      setLiveError(
        getErrorMessage(err, "Could not fetch live market quotes.")
      );
    } finally {
      setLiveSyncing(false);
    }
  };

  const handleClearLiveMarket = async () => {
    if (liveClearing) return;
    try {
      setLiveClearing(true);
      setLiveError("");
      await axios.delete("/market/live");
      setLiveQuotes([]);
      setLiveLastSynced(null);
      setAnalyticsStock((prev) => (prev?._isLive ? null : prev));
    } catch (err) {
      setLiveError(getErrorMessage(err, "Could not clear live market data."));
    } finally {
      setLiveClearing(false);
    }
  };

  const handleAddStock = async (stockPayload) => {
    if (isAdding) return;

    const symbol = (stockPayload?.name || newSymbol).trim().toUpperCase();
    const numericPrice = round2(stockPayload?.price ?? newPrice);
    const rawPercent = (stockPayload?.percent || newPercent || "0.00%").trim();
    const percentStr = rawPercent.endsWith("%") ? rawPercent : `${rawPercent}%`;
    const isDown =
      stockPayload?.isDown !== undefined
        ? Boolean(stockPayload.isDown)
        : percentStr.startsWith("-");

    if (!symbol || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      setAddError("Enter a valid symbol and positive price.");
      return;
    }

    if (watchlist.length >= 50) {
      setAddError("Watchlist limit of 50 instruments reached.");
      return;
    }

    if (
      watchlist.some(
        (item) => String(item.name || "").toUpperCase() === symbol
      )
    ) {
      setAddError(`${symbol} is already in your watchlist.`);
      return;
    }

    try {
      setIsAdding(true);
      setAddError("");
      const res = await axios.post("/addWatchlist", {
        name: symbol,
        price: numericPrice,
        percent: percentStr,
        isDown,
      });

      setWatchlist((prev) => [...prev, res.data]);
      setNewSymbol("");
      setNewPrice("");
      setNewPercent("+0.50%");
      setShowAddPanel(false);
    } catch (err) {
      setAddError(
        getErrorMessage(err, "Could not add stock to watchlist.")
      );
    } finally {
      setIsAdding(false);
    }
  };

  const handleAddFormSubmit = (e) => {
    e.preventDefault();
    handleAddStock();
  };

  const availableSuggestions = useMemo(
    () =>
      POPULAR_NSE_STOCKS.filter(
        (s) =>
          !watchlist.some(
            (w) => String(w.name || "").toUpperCase() === s.name
          )
      ),
    [watchlist]
  );

  const { demoStocks, customStocks, filteredDemo, filteredCustom, filteredLive } =
    useMemo(() => {
      const query = searchTerm.trim().toLowerCase();
      const sortPinned = (list) =>
        [...list].sort((a, b) => {
          const aPinned = pinnedNames.includes(a.name) ? 1 : 0;
          const bPinned = pinnedNames.includes(b.name) ? 1 : 0;
          return bPinned - aPinned;
        });

      const demo = watchlist.filter(isDemoStock);
      const custom = watchlist.filter((item) => !isDemoStock(item));

      const matches = (stock) =>
        !query || String(stock.name || "").toLowerCase().includes(query);

      return {
        demoStocks: demo,
        customStocks: custom,
        filteredDemo: sortPinned(demo.filter(matches)),
        filteredCustom: sortPinned(custom.filter(matches)),
        filteredLive: sortPinned(liveQuotes.filter(matches)),
      };
    }, [watchlist, liveQuotes, searchTerm, pinnedNames]);

  const isLiveUnavailable = Boolean(
    generalContext.failSafeStatus?.isLiveDisconnected
  );

  const chartMeta = useMemo(() => {
    const activeWatchlist = [...filteredDemo, ...filteredCustom];
    const liveAvailable = filteredLive.length > 0;
    const watchlistAvailable = activeWatchlist.length > 0;
    const watchlistLabel =
      filteredCustom.length > 0 && filteredDemo.length === 0
        ? "Watchlist"
        : filteredCustom.length > 0
        ? "Demo & Custom"
        : "Demo";

    if (liveAvailable && watchlistAvailable) {
      const activeKey = chartSourcePreference === "demo" ? "demo" : "live";
      return {
        items: activeKey === "live" ? filteredLive : activeWatchlist,
        activeKey,
        canSwitch: true,
        watchlistLabel,
        badgeLabel: activeKey === "live" ? "Live API" : watchlistLabel,
        badgeTone: activeKey === "live" ? "live" : "demo",
      };
    }

    if (liveAvailable) {
      return {
        items: filteredLive,
        activeKey: "live",
        canSwitch: false,
        watchlistLabel,
        badgeLabel: "Live API",
        badgeTone: "live",
      };
    }

    if (watchlistAvailable) {
      return {
        items: activeWatchlist,
        activeKey: "demo",
        canSwitch: false,
        watchlistLabel,
        badgeLabel: watchlistLabel,
        badgeTone: "demo",
      };
    }

    // Fallback when search has no matches or both Live & Watchlist are empty
    if (liveQuotes.length > 0) {
      return {
        items: liveQuotes,
        activeKey: "live",
        canSwitch: false,
        watchlistLabel: "Demo",
        badgeLabel: "Live API",
        badgeTone: "live",
      };
    }

    if (watchlist.length > 0) {
      return {
        items: watchlist,
        activeKey: "demo",
        canSwitch: false,
        watchlistLabel: "Demo",
        badgeLabel: "Demo",
        badgeTone: "demo",
      };
    }

    return {
      items: STATIC_FALLBACK_QUOTES,
      activeKey: "fallback",
      canSwitch: false,
      watchlistLabel: "Demo",
      badgeLabel: "Static Fallback",
      badgeTone: "fallback",
    };
  }, [
    filteredLive,
    filteredDemo,
    filteredCustom,
    liveQuotes,
    watchlist,
    chartSourcePreference,
  ]);

  const chartData = useMemo(
    () => ({
      labels: chartMeta.items.map((stock) => stock.name),
      datasets: [
        {
          label: "LTP (₹)",
          data: chartMeta.items.map((stock) => round2(stock.price)),
          backgroundColor: [
            "rgba(56, 126, 209, 0.65)",
            "rgba(255, 87, 34, 0.65)",
            "rgba(76, 175, 80, 0.65)",
            "rgba(255, 193, 7, 0.65)",
            "rgba(124, 77, 255, 0.65)",
            "rgba(0, 188, 212, 0.65)",
          ],
          borderColor: [
            "rgba(56, 126, 209, 1)",
            "rgba(255, 87, 34, 1)",
            "rgba(76, 175, 80, 1)",
            "rgba(255, 193, 7, 1)",
            "rgba(124, 77, 255, 1)",
            "rgba(0, 188, 212, 1)",
          ],
          borderWidth: 1,
        },
      ],
    }),
    [chartMeta.items]
  );

  const renderAnalyticsCard = () => {
    if (!analyticsStock) return null;
    return (
      <div className="wl-analytics-card" ref={analyticsCardRef}>
        <div className="wl-analytics-top">
          <div className="wl-analytics-title-wrap">
            <h4 className="wl-analytics-symbol">{analyticsStock.name}</h4>
            <span className="wl-analytics-exchange">NSE</span>
            {analyticsStock._isLive && (
              <span className="wl-live-chip">LIVE API</span>
            )}
          </div>
          <button
            type="button"
            className="wl-analytics-close"
            onClick={() => setAnalyticsStock(null)}
            aria-label="Close analytics"
          >
            ×
          </button>
        </div>

        <div className="wl-analytics-metrics">
          <div className="wl-metric-box">
            <span className="wl-metric-label">LTP</span>
            <span className="wl-metric-val">
              {formatINR(analyticsStock.price)}
            </span>
          </div>
          <div className="wl-metric-box">
            <span className="wl-metric-label">Change</span>
            <span
              className={`wl-metric-val ${
                analyticsStock.isDown ? "down" : "up"
              }`}
            >
              {analyticsStock.percent}
            </span>
          </div>
          <div className="wl-metric-box">
            <span className="wl-metric-label">Trend</span>
            <span
              className={`wl-metric-val ${
                analyticsStock.isDown ? "down" : "up"
              }`}
            >
              {analyticsStock.isDown ? "Bearish" : "Bullish"}
            </span>
          </div>
        </div>

        <div className="wl-analytics-actions">
          <button
            type="button"
            className="wl-btn wl-btn-buy"
            onClick={() =>
              generalContext.openBuyWindow(
                analyticsStock.name,
                "BUY",
                analyticsStock.price
              )
            }
          >
            Buy {analyticsStock.name}
          </button>
          <button
            type="button"
            className="wl-btn wl-btn-sell"
            onClick={() =>
              generalContext.openBuyWindow(
                analyticsStock.name,
                "SELL",
                analyticsStock.price
              )
            }
          >
            Sell
          </button>
        </div>
      </div>
    );
  };

  return (
    <aside
      className="watchlist-container wl-panel"
      aria-label="Market Watchlist"
    >
      {/* Search & Add Header */}
      <div className="wl-search-bar">
        <Search className="wl-search-icon" />
        <input
          type="text"
          name="search"
          id="search"
          placeholder="Search eg: infy, tcs, reliance"
          aria-label="Search watchlist instruments"
          className="wl-search-input"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        {searchTerm && (
          <button
            type="button"
            className="wl-search-clear"
            onClick={() => setSearchTerm("")}
            aria-label="Clear search"
          >
            <Close className="wl-clear-icon" />
          </button>
        )}
        <span
          className="wl-count-pill"
          title="Watchlist instruments (Demo + My Watchlist, max 50)"
        >
          {watchlist.length} / 50
        </span>
        <button
          type="button"
          className={`wl-add-toggle-btn ${showAddPanel ? "active" : ""}`}
          title={showAddPanel ? "Close Add to Watchlist panel" : "Add stock to My Watchlist"}
          aria-label={showAddPanel ? "Close Add to Watchlist panel" : "Add stock to My Watchlist"}
          onClick={() => {
            setShowAddPanel((prev) => !prev);
            setAddError("");
          }}
        >
          {showAddPanel ? "Close" : "+ Watchlist"}
        </button>
      </div>

      {/* Add Instrument Drawer */}
      {showAddPanel && (
        <div className="wl-add-drawer">
          <p className="wl-add-title">Add to My Watchlist</p>

          <form className="wl-add-form-row" onSubmit={handleAddFormSubmit}>
            <input
              ref={symbolInputRef}
              type="text"
              className="wl-add-input symbol"
              placeholder="Symbol (e.g. ZOMATO)"
              aria-label="Instrument symbol"
              disabled={isAdding}
              value={newSymbol}
              onChange={(e) => setNewSymbol(e.target.value)}
            />
            <input
              type="number"
              step="0.05"
              min="0.05"
              className="wl-add-input price"
              placeholder="Price"
              aria-label="Instrument price"
              disabled={isAdding}
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
            />
            <input
              type="text"
              className="wl-add-input percent"
              placeholder="% Chg"
              aria-label="Percentage change"
              disabled={isAdding}
              value={newPercent}
              onChange={(e) => setNewPercent(e.target.value)}
            />
            <button
              type="submit"
              disabled={isAdding}
              className="wl-add-submit-btn"
            >
              {isAdding ? "..." : "Add"}
            </button>
          </form>

          {addError && (
            <p className="wl-add-error" role="alert">
              {addError}
            </p>
          )}

          {availableSuggestions.length > 0 && (
            <div className="wl-suggestions-wrap">
              <span className="wl-suggestions-label">
                Quick add popular NSE stocks:
              </span>
              <div className="wl-suggestions-list">
                {availableSuggestions.slice(0, 6).map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    disabled={isAdding}
                    className="wl-suggestion-chip"
                    onClick={() => handleAddStock(item)}
                  >
                    + {item.name} ({formatINR(item.price)})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Error Alert Banner */}
      {error && (
        <div className="wl-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="wl-retry-btn"
            onClick={() => {
              setLoading(true);
              fetchWatchlist();
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Inline Stock Analytics Card (Demo / Custom Watchlist stocks) */}
      {analyticsStock && !analyticsStock._isLive && renderAnalyticsCard()}

      {/* SECTION 1: DEMO STOCKS (Hidden completely once deleted by the user) */}
      {loading ? (
        <div className="wl-empty">Loading watchlist...</div>
      ) : (
        <>
          {demoStocks.length > 0 && (
            <section
              className="wl-section wl-section-demo"
              aria-label="Demo stocks"
            >
              <div className="wl-section-header">
                <div className="wl-section-title-group">
                  <LayersOutlined className="wl-section-icon demo" />
                  <span className="wl-section-title">Demo Stocks</span>
                  <span className="wl-section-badge demo">
                    {demoStocks.length}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isDeletingDemo}
                  className={`wl-section-delete-btn ${
                    confirmDeleteDemo ? "confirm" : ""
                  }`}
                  onClick={handleDeleteAllDemo}
                  title="Permanently delete all demo stocks from your account"
                >
                  <DeleteOutlined className="wl-section-btn-icon" />
                  {isDeletingDemo
                    ? "Deleting..."
                    : confirmDeleteDemo
                    ? "Confirm Delete?"
                    : "Delete Demo"}
                </button>
              </div>

              {filteredDemo.length === 0 ? (
                <div className="wl-section-empty">
                  No demo stocks match &ldquo;{searchTerm}&rdquo;
                </div>
              ) : (
                <ul className="wl-list">
                  {filteredDemo.map((stock, index) => {
                    const symbolKey = String(stock.name || "").toUpperCase();
                    return (
                      <WatchListItem
                        stock={stock}
                        key={stock._id || stock.name || index}
                        isPinned={pinnedNames.includes(stock.name)}
                        isDeleting={deletingSymbol === symbolKey}
                        onTogglePin={() => handleTogglePin(stock.name)}
                        onOpenAnalytics={() => setAnalyticsStock(stock)}
                        onDelete={() => handleDeleteStock(stock)}
                      />
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* OPTIONAL SECTION: CUSTOM ADDED STOCKS */}
          {customStocks.length > 0 && (
            <section
              className="wl-section wl-section-custom"
              aria-label="Custom watchlist"
            >
              <div className="wl-section-header">
                <div className="wl-section-title-group">
                  <PushPinOutlined className="wl-section-icon custom" />
                  <span className="wl-section-title">My Watchlist</span>
                  <span className="wl-section-badge custom">
                    {customStocks.length}
                  </span>
                </div>
              </div>

              {filteredCustom.length === 0 ? (
                <div className="wl-section-empty">
                  No custom stocks match &ldquo;{searchTerm}&rdquo;
                </div>
              ) : (
                <ul className="wl-list">
                  {filteredCustom.map((stock, index) => {
                    const symbolKey = String(stock.name || "").toUpperCase();
                    return (
                      <WatchListItem
                        stock={stock}
                        key={stock._id || stock.name || index}
                        isPinned={pinnedNames.includes(stock.name)}
                        isDeleting={deletingSymbol === symbolKey}
                        onTogglePin={() => handleTogglePin(stock.name)}
                        onOpenAnalytics={() => setAnalyticsStock(stock)}
                        onDelete={() => handleDeleteStock(stock)}
                      />
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* SECTION 2: LIVE MARKET (API) — Strictly Separate */}
          <section
            className="wl-section wl-section-live"
            aria-label="Live market API data"
          >
            <div className="wl-section-header live">
              <div className="wl-section-title-group">
                <BoltOutlined className="wl-section-icon live" />
                <span className="wl-section-title">Live Market (API)</span>
                <span
                  className={`wl-section-badge ${
                    generalContext.failSafeStatus?.isLiveDisconnected
                      ? "outage"
                      : "live"
                  }`}
                >
                  {generalContext.failSafeStatus?.isLiveDisconnected
                    ? "FAIL-SAFE"
                    : liveQuotes.length > 0
                    ? `${liveQuotes.length} LIVE`
                    : "IDLE"}
                </span>
              </div>

              <div className="wl-live-actions">
                <button
                  type="button"
                  disabled={liveSyncing || isLiveUnavailable}
                  className="wl-live-sync-btn"
                  onClick={handleSyncLiveMarket}
                  title="Fetch 40 live NSE prices (batched + 60s shared cache)"
                >
                  <Sync
                    className={`wl-section-btn-icon ${
                      liveSyncing ? "spin" : ""
                    }`}
                  />
                  {liveSyncing
                    ? "Syncing..."
                    : liveQuotes.length > 0
                    ? "Refresh"
                    : "Fetch Live"}
                </button>
                {liveQuotes.length > 0 && (
                  <button
                    type="button"
                    disabled={liveClearing}
                    className="wl-live-clear-btn"
                    onClick={handleClearLiveMarket}
                    title="Clear fetched live quotes"
                    aria-label="Clear live quotes"
                  >
                    <DeleteOutlined className="wl-section-btn-icon" />
                  </button>
                )}
              </div>
            </div>

            {/* Interactive 20-Second Global Fail-Safe Drill Strip */}
            <div className="wl-failsafe-bar">
              <span className="wl-failsafe-label">
                {generalContext.failSafeStatus?.failSafeActive
                  ? `Outage drill active (${generalContext.remainingSeconds}s)`
                  : generalContext.failSafeStatus?.reason === "SERVER_DISABLED"
                  ? "Live API disabled on server"
                  : "Cloud Fail-Safe Test (all users)"}
              </span>
              {generalContext.failSafeStatus?.failSafeActive ? (
                <button
                  type="button"
                  className="wl-failsafe-btn active"
                  disabled={generalContext.drillActionLoading}
                  onClick={generalContext.stopFailSafeDrill}
                >
                  Reconnect ({generalContext.remainingSeconds}s)
                </button>
              ) : (
                <button
                  type="button"
                  className="wl-failsafe-btn"
                  disabled={
                    generalContext.drillActionLoading ||
                    generalContext.cooldownSeconds > 0 ||
                    generalContext.failSafeStatus?.reason === "SERVER_DISABLED"
                  }
                  onClick={generalContext.startFailSafeDrill}
                  title="Disconnect Live API globally for 20s to test fail-safe & queued order auto-recovery"
                >
                  {generalContext.cooldownSeconds > 0
                    ? `Cooldown (${generalContext.cooldownSeconds}s)`
                    : "Test Fail-Safe (20s)"}
                </button>
              )}
            </div>

            {liveLastSynced && (
              <div className="wl-live-meta">
                <span>
                  Yahoo Finance (NSE ·{" "}
                  {liveFromCache ? "60s Cache Hit" : "Fresh Sync"})
                </span>
                <span>Synced {formatSyncTime(liveLastSynced)}</span>
              </div>
            )}

            {liveError && (
              <div className="wl-live-error" role="alert">
                {liveError}
              </div>
            )}

            {/* Inline Stock Analytics Card (Live Market API stocks) */}
            {analyticsStock?._isLive && renderAnalyticsCard()}

            {liveLoading ? (
              <div className="wl-section-empty">Checking live feed...</div>
            ) : liveQuotes.length === 0 ? (
              <div className="wl-live-empty-card">
                <CloudSyncOutlined className="wl-live-empty-icon" />
                <p className="wl-live-empty-title">
                  {isLiveUnavailable
                    ? "Live API Disconnected"
                    : "Live Market Feed Ready"}
                </p>
                <p className="wl-live-empty-sub">
                  {isLiveUnavailable
                    ? "Fail-safe drill active — fallback data and order queuing remain online until the live feed reconnects."
                    : "Fetch real-time NSE quotes on demand—zero background calls or bloat."}
                </p>
                <button
                  type="button"
                  disabled={liveSyncing || isLiveUnavailable}
                  className="wl-live-cta-btn"
                  onClick={handleSyncLiveMarket}
                >
                  {liveSyncing
                    ? "Fetching Live Quotes..."
                    : isLiveUnavailable
                    ? "Fail-Safe Active"
                    : "Fetch Live Data"}
                </button>
              </div>
            ) : filteredLive.length === 0 ? (
              <div className="wl-section-empty">
                No live stocks match &ldquo;{searchTerm}&rdquo;
              </div>
            ) : (
                <ul className="wl-list">
                {filteredLive.map((stock, index) => {
                  const symbolKey = String(stock.name || "").toUpperCase();
                  return (
                    <WatchListItem
                      stock={stock}
                      key={stock._id || `live-${stock.name}` || index}
                      isPinned={pinnedNames.includes(stock.name)}
                      isDeleting={deletingSymbol === symbolKey}
                      isLive
                      onTogglePin={() => handleTogglePin(stock.name)}
                      onOpenAnalytics={() =>
                        setAnalyticsStock({ ...stock, _isLive: true })
                      }
                      onDelete={() => handleDeleteLiveQuote(stock)}
                    />
                  );
                })}
              </ul>
            )}
          </section>

          {demoStocks.length === 0 && (
            <div className="wl-restore-demo-bar">
              <span>Demo stocks hidden for your account</span>
              <button
                type="button"
                disabled={isRestoringDemo}
                className="wl-restore-demo-btn"
                onClick={handleRestoreDemo}
              >
                <Sync
                  className={`wl-section-btn-icon ${
                    isRestoringDemo ? "spin" : ""
                  }`}
                />
                {isRestoringDemo ? "Restoring..." : "Fetch Demo"}
              </button>
            </div>
          )}
        </>
      )}

      {/* Bottom Allocation Chart */}
      {!loading && chartMeta.items.length > 0 && (
        <div className="wl-chart-card">
          <div className="wl-chart-header">
            <p className="wl-chart-title">Watchlist Allocation</p>

            {chartMeta.canSwitch ? (
              <div
                className="wl-chart-switcher"
                role="group"
                aria-label="Switch allocation data source"
              >
                <button
                  type="button"
                  className={`wl-chart-switch-btn ${
                    chartMeta.activeKey === "live" ? "active live" : ""
                  }`}
                  onClick={() => setChartSourcePreference("live")}
                  aria-pressed={chartMeta.activeKey === "live"}
                >
                  Live API
                </button>
                <button
                  type="button"
                  className={`wl-chart-switch-btn ${
                    chartMeta.activeKey === "demo" ? "active demo" : ""
                  }`}
                  onClick={() => setChartSourcePreference("demo")}
                  aria-pressed={chartMeta.activeKey === "demo"}
                >
                  {chartMeta.watchlistLabel}
                </button>
              </div>
            ) : (
              <span className={`wl-chart-badge ${chartMeta.badgeTone}`}>
                {chartMeta.badgeLabel}
              </span>
            )}
          </div>
          <DoughnutChart data={chartData} />
        </div>
      )}
    </aside>
  );
};

export default WatchList;

const WatchListItem = ({
  stock,
  isPinned,
  isDeleting = false,
  isLive = false,
  onTogglePin,
  onOpenAnalytics,
  onDelete,
}) => {
  const [showWatchlistActions, setShowWatchlistActions] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const directionClass = stock.isDown ? "down" : "up";

  const handleMouseLeave = () => {
    setShowWatchlistActions(false);
    setShowMoreMenu(false);
  };

  const handleBlur = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setShowWatchlistActions(false);
      setShowMoreMenu(false);
    }
  };

  return (
    <li
      className={`wl-row ${isPinned ? "pinned" : ""}`}
      tabIndex={0}
      onMouseEnter={() => setShowWatchlistActions(true)}
      onMouseLeave={handleMouseLeave}
      onFocus={() => setShowWatchlistActions(true)}
      onBlur={handleBlur}
    >
      <div className="wl-row-main">
        <div className="wl-symbol-wrap">
          <p className={`wl-symbol ${directionClass}`}>{stock.name}</p>
          {isLive && <span className="wl-live-dot" title="Live API quote" />}
          {isPinned && <span className="wl-pin-tag">PINNED</span>}
        </div>
        <div className="wl-metrics">
          <span className="wl-percent">{stock.percent}</span>
          {stock.isDown ? (
            <KeyboardArrowDown className="wl-arrow down" />
          ) : (
            <KeyboardArrowUp className="wl-arrow up" />
          )}
          <span className={`wl-price ${directionClass}`}>
            {formatPlainPrice(stock.price)}
          </span>
        </div>
      </div>

      {showWatchlistActions && (
        <WatchListActions
          uid={stock.name}
          price={stock.price}
          isPinned={isPinned}
          isDeleting={isDeleting}
          canDelete={Boolean(onDelete)}
          showMoreMenu={showMoreMenu}
          onToggleMore={() => setShowMoreMenu((prev) => !prev)}
          onTogglePin={() => {
            onTogglePin();
            setShowMoreMenu(false);
          }}
          onOpenAnalytics={onOpenAnalytics}
          onDelete={() => {
            setShowMoreMenu(false);
            onDelete?.();
          }}
        />
      )}
    </li>
  );
};

const WatchListActions = ({
  uid,
  price,
  isPinned,
  isDeleting,
  canDelete,
  showMoreMenu,
  onToggleMore,
  onTogglePin,
  onOpenAnalytics,
  onDelete,
}) => {
  const generalContext = useContext(GeneralContext);

  return (
    <span className="wl-actions-overlay">
      <span className="wl-actions-group">
        <Tooltip
          title="Buy (B)"
          placement="top"
          arrow
          slots={{ transition: Grow }}
        >
          <button
            type="button"
            className="wl-btn wl-btn-buy"
            aria-label={`Buy ${uid}`}
            onClick={() => generalContext.openBuyWindow(uid, "BUY", price)}
          >
            Buy
          </button>
        </Tooltip>
        <Tooltip
          title="Sell (S)"
          placement="top"
          arrow
          slots={{ transition: Grow }}
        >
          <button
            type="button"
            className="wl-btn wl-btn-sell"
            aria-label={`Sell ${uid}`}
            onClick={() => generalContext.openBuyWindow(uid, "SELL", price)}
          >
            Sell
          </button>
        </Tooltip>
        <Tooltip
          title="Analytics (A)"
          placement="top"
          arrow
          slots={{ transition: Grow }}
        >
          <button
            type="button"
            className="wl-btn-icon"
            aria-label={`Analytics for ${uid}`}
            onClick={onOpenAnalytics}
          >
            <BarChartOutlined className="wl-icon-svg" />
          </button>
        </Tooltip>
        <Tooltip
          title="More"
          placement="top"
          arrow
          slots={{ transition: Grow }}
        >
          <button
            type="button"
            className="wl-btn-icon"
            aria-label={`More options for ${uid}`}
            onClick={onToggleMore}
          >
            <MoreHoriz className="wl-icon-svg" />
          </button>
        </Tooltip>

        {showMoreMenu && (
          <div className="wl-more-menu">
            <button
              type="button"
              className="wl-more-item"
              onClick={onTogglePin}
            >
              <PushPinOutlined className="wl-icon-svg" />
              {isPinned ? "Unpin from top" : "Pin to top"}
            </button>
            {canDelete && (
              <button
                type="button"
                disabled={isDeleting}
                className="wl-more-item danger"
                onClick={onDelete}
              >
                <DeleteOutlined className="wl-icon-svg" />
                {isDeleting ? "Deleting..." : "Delete"}
              </button>
            )}
          </div>
        )}
      </span>
    </span>
  );
};

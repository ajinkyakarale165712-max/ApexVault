import React, { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import VaultHealthSLA from "./VaultHealthSLA";
import "../styles/Apps.css";
import { subscribeAppEvents } from "../utils/appUtils";

const CONNECTED_APPS_KEY = "apexvault_connected_modules";

const PLATFORM_MODULES = [
  {
    id: "console",
    name: "ApexAnalytics",
    category: "Core Suite",
    badge: "AA",
    description:
      "Portfolio valuation charts, holdings breakdown, and real-time unrealized P&L tracking across equity positions.",
    internalPath: "/holdings",
    defaultConnected: true,
  },
  {
    id: "coin",
    name: "VaultMargin",
    category: "Core Suite",
    badge: "VM",
    description:
      "Concurrency-safe equity margin ledger for instant deposits, withdrawals, and delivery margin utilization.",
    internalPath: "/funds",
    defaultConnected: true,
  },
  {
    id: "varsity",
    name: "ApexOrderBook",
    category: "Core Suite",
    badge: "OB",
    description:
      "Complete executed buy and sell order ledger with turnover KPIs, symbol filters, and audit history.",
    internalPath: "/orders",
    defaultConnected: true,
  },
  {
    id: "sensibull",
    name: "ApexPositions",
    category: "Trading Tools",
    badge: "AP",
    description:
      "Active open-position tracker with exposure totals, live P&L monitoring, and one-click add or exit controls.",
    internalPath: "/positions",
    defaultConnected: false,
  },
  {
    id: "smallcase",
    name: "ApexFeed Live",
    category: "Cloud Pipeline",
    badge: "AF",
    description:
      "On-demand NSE market quote synchronization with persistent MongoDB caching and automatic fallback resilience.",
    internalPath: "/",
    defaultConnected: true,
  },
  {
    id: "streak",
    name: "VaultHealth SLA",
    category: "Cloud Pipeline",
    badge: "VH",
    description:
      "Built-in API health telemetry and structured request-latency tracking ready for CloudWatch SLA monitoring.",
    internalPath: "#vaulthealth-sla",
    defaultConnected: true,
  },
];

const VALID_APP_IDS = new Set(PLATFORM_MODULES.map((app) => app.id));
const DEFAULT_CONNECTED_IDS = PLATFORM_MODULES.filter(
  (app) => app.defaultConnected
).map((app) => app.id);

const CATEGORIES = [
  "All",
  "Connected",
  "Core Suite",
  "Trading Tools",
  "Cloud Pipeline",
];

const loadConnectedIds = () => {
  try {
    const saved = JSON.parse(
      localStorage.getItem(CONNECTED_APPS_KEY) || "null"
    );
    if (Array.isArray(saved)) {
      return [...new Set(saved.filter((id) => VALID_APP_IDS.has(id)))];
    }
  } catch {
    // Fallback to defaults if storage is unavailable
  }
  return DEFAULT_CONNECTED_IDS;
};

const Apps = () => {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [connectedIds, setConnectedIds] = useState(loadConnectedIds);

  const navigate = useNavigate();
  const tabRefs = useRef([]);
  const slaSectionRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(CONNECTED_APPS_KEY, JSON.stringify(connectedIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [connectedIds]);

  useEffect(() => {
    const handleStorageSync = (event) => {
      if (!event?.key || event.key === CONNECTED_APPS_KEY) {
        setConnectedIds(loadConnectedIds());
      }
    };
    return subscribeAppEvents("storage", handleStorageSync);
  }, []);

  useEffect(() => {
    if (!statusMessage) return undefined;
    const timer = setTimeout(() => setStatusMessage(""), 3000);
    return () => clearTimeout(timer);
  }, [statusMessage]);

  const toggleConnection = (app) => {
    const isCurrentlyConnected = connectedIds.includes(app.id);
    setConnectedIds((prev) =>
      prev.includes(app.id)
        ? prev.filter((item) => item !== app.id)
        : [...prev, app.id]
    );
    setStatusMessage(
      isCurrentlyConnected
        ? `Disabled ${app.name} in your ApexDesk workspace.`
        : `Enabled ${app.name} in your ApexDesk workspace.`
    );
  };

  const handleOpenModule = (app) => {
    if (app.internalPath === "#vaulthealth-sla") {
      slaSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      return;
    }
    navigate(app.internalPath);
  };

  const handleTabKeyDown = (event, index) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (index + delta + CATEGORIES.length) % CATEGORIES.length;
    setSelectedCategory(CATEGORIES[nextIndex]);
    tabRefs.current[nextIndex]?.focus();
  };

  const categoryCounts = useMemo(
    () => ({
      All: PLATFORM_MODULES.length,
      Connected: connectedIds.length,
      "Core Suite": PLATFORM_MODULES.filter((a) => a.category === "Core Suite")
        .length,
      "Trading Tools": PLATFORM_MODULES.filter(
        (a) => a.category === "Trading Tools"
      ).length,
      "Cloud Pipeline": PLATFORM_MODULES.filter(
        (a) => a.category === "Cloud Pipeline"
      ).length,
    }),
    [connectedIds]
  );

  const filteredApps = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return PLATFORM_MODULES.filter((app) => {
      const matchesCategory =
        selectedCategory === "All"
          ? true
          : selectedCategory === "Connected"
          ? connectedIds.includes(app.id)
          : app.category === selectedCategory;

      const matchesSearch =
        !query ||
        app.name.toLowerCase().includes(query) ||
        app.description.toLowerCase().includes(query) ||
        app.category.toLowerCase().includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [selectedCategory, searchQuery, connectedIds]);

  const resetFilters = () => {
    setSelectedCategory("All");
    setSearchQuery("");
  };

  return (
    <div className="apps-container">
      <div className="apps-header">
        <div>
          <h3 className="apps-title">
            ApexVault Modules ({connectedIds.length} active)
          </h3>
          <p className="apps-subtitle">
            Manage internal ApexVault trading, analytics, and cloud pipeline
            modules connected to your ApexDesk session.
          </p>
        </div>

        {statusMessage && (
          <span className="apps-toast" role="status" aria-live="polite">
            {statusMessage}
          </span>
        )}
      </div>

      <div className="apps-controls">
        <div className="apps-tabs" role="tablist" aria-label="Module categories">
          {CATEGORIES.map((category, index) => {
            const isSelected = selectedCategory === category;
            return (
              <button
                key={category}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={`apps-tab-${index}`}
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                className={`apps-tab ${isSelected ? "active" : ""}`}
                onClick={() => setSelectedCategory(category)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
              >
                {category}
                <span className="apps-tab-count">
                  {categoryCounts[category]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="apps-search-wrap">
          <input
            type="text"
            className="apps-search"
            placeholder="Search modules..."
            aria-label="Search ApexVault modules"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="apps-search-clear"
              onClick={() => setSearchQuery("")}
              aria-label="Clear module search"
            >
              ×
            </button>
          )}
        </div>
      </div>

      <div
        role="tabpanel"
        aria-labelledby={`apps-tab-${CATEGORIES.indexOf(selectedCategory)}`}
      >
        {filteredApps.length === 0 ? (
          <div className="apps-empty">
            <p className="apps-empty-title">No matching modules found</p>
            <p className="apps-empty-sub">
              Try clearing your search filter or switching back to all modules.
            </p>
            <button
              type="button"
              className="apps-reset-btn"
              onClick={resetFilters}
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="apps-grid">
            {filteredApps.map((app) => {
              const isConnected = connectedIds.includes(app.id);
              return (
                <div
                  key={app.id}
                  className={`app-card ${isConnected ? "connected" : ""}`}
                >
                  <div>
                    <div className="app-card-top">
                      <div className="app-brand">
                        <div
                          className={`app-icon app-icon--${app.id}`}
                          aria-hidden="true"
                        >
                          {app.badge}
                        </div>
                        <div>
                          <h4 className="app-name">{app.name}</h4>
                          <span className="app-category">{app.category}</span>
                        </div>
                      </div>
                      {isConnected && (
                        <span className="app-status-pill">Active</span>
                      )}
                    </div>

                    <p className="app-desc">{app.description}</p>
                  </div>

                  <div className="app-card-actions">
                    <button
                      type="button"
                      className={`app-btn ${isConnected ? "connected" : ""}`}
                      aria-label={
                        isConnected
                          ? `Disable ${app.name}`
                          : `Enable ${app.name}`
                      }
                      onClick={() => toggleConnection(app)}
                    >
                      {isConnected ? "Disable" : "Enable"}
                    </button>

                    <button
                      type="button"
                      className="app-link"
                      style={{
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                        padding: 0,
                      }}
                      aria-label={`Open ${app.name}`}
                      onClick={() => handleOpenModule(app)}
                    >
                      {app.internalPath === "#vaulthealth-sla"
                        ? "View Telemetry ↓"
                        : "Open →"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Standalone Separated Reviewer Telemetry & SLA Observatory */}
      <VaultHealthSLA sectionRef={slaSectionRef} />
    </div>
  );
};

export default Apps;

import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  useContext,
} from "react";
import axios from "axios";
import GeneralContext from "./GeneralContext";
import "../styles/VaultHealthSLA.css";
import { formatINR, getErrorMessage, round2 } from "../utils/appUtils";

const BURST_SIZES = [10, 25, 50];
const SANDBOX_WALLET_CAP = 4000;
const MAX_SANDBOX_MARGIN = 4000;
const MAX_CONCURRENCY_CLICKS = 10;

const formatUptime = (seconds) => {
  const sec = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${remSec}s`;
  return `${remSec}s`;
};

const formatTimestampShort = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
};

const calcClientPercentile = (sorted, pct) => {
  if (!sorted.length) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1)
  );
  return round2(sorted[idx]);
};

const VaultHealthSLA = ({ sectionRef }) => {
  const [telemetry, setTelemetry] = useState(null);
  const [telemetryLoading, setTelemetryLoading] = useState(true);
  const [telemetryRefreshing, setTelemetryRefreshing] = useState(false);
  const [telemetryError, setTelemetryError] = useState("");
  const [selectedBurstSize, setSelectedBurstSize] = useState(25);
  const [burstRunning, setBurstRunning] = useState(false);
  const [burstResult, setBurstResult] = useState(null);
  const [concurrencyRunning, setConcurrencyRunning] = useState(false);
  const [concurrencyResult, setConcurrencyResult] = useState(null);
  const [sandboxOrderMargin, setSandboxOrderMargin] = useState("2000");
  const [sandboxClicks, setSandboxClicks] = useState("10");

  const mountedRef = useRef(true);
  const generalContext = useContext(GeneralContext);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchTelemetry = useCallback(async ({ silent = false, signal } = {}) => {
    try {
      if (!silent) setTelemetryRefreshing(true);
      const res = await axios.get("/system/telemetry", { signal });
      if (!mountedRef.current || signal?.aborted) return;
      setTelemetry(res.data || null);
      setTelemetryError("");
    } catch (err) {
      if (
        !mountedRef.current ||
        signal?.aborted ||
        axios.isCancel(err) ||
        err?.name === "CanceledError"
      ) {
        return;
      }
      setTelemetryError(
        getErrorMessage(err, "Unable to load live server telemetry.")
      );
    } finally {
      if (mountedRef.current && !signal?.aborted) {
        setTelemetryLoading(false);
        setTelemetryRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchTelemetry({ silent: true, signal: controller.signal });
    return () => controller.abort();
  }, [fetchTelemetry, generalContext.failSafeStatus?.isLiveDisconnected]);

  const handleRunLoadBurst = async () => {
    if (burstRunning) return;
    const count = selectedBurstSize;
    setBurstRunning(true);
    setTelemetryError("");

    try {
      const burstStart = performance.now();
      const requests = Array.from({ length: count }, async () => {
        const t0 = performance.now();
        try {
          const res = await axios.get("/health");
          return {
            ok: res.status >= 200 && res.status < 400,
            ms: round2(performance.now() - t0),
          };
        } catch {
          return {
            ok: false,
            ms: round2(performance.now() - t0),
          };
        }
      });

      const outcomes = await Promise.all(requests);
      const totalDurationMs = Math.max(1, round2(performance.now() - burstStart));
      if (!mountedRef.current) return;

      const durations = outcomes.map((item) => item.ms).sort((a, b) => a - b);
      const okCount = outcomes.filter((item) => item.ok).length;
      const avgMs = round2(
        durations.reduce((sum, val) => sum + val, 0) / durations.length
      );
      const p50Ms = calcClientPercentile(durations, 50);
      const p95Ms = calcClientPercentile(durations, 95);
      const p99Ms = calcClientPercentile(durations, 99);
      const availabilityPct = round2((okCount / count) * 100);
      const throughputRps = round2((count / totalDurationMs) * 1000);
      const passed = availabilityPct >= 99.5 && p95Ms < 500;

      setBurstResult({
        count,
        okCount,
        availabilityPct,
        avgMs,
        p50Ms,
        p95Ms,
        p99Ms,
        totalDurationMs,
        throughputRps,
        passed,
      });

      await fetchTelemetry({ silent: true });
    } finally {
      if (mountedRef.current) {
        setBurstRunning(false);
      }
    }
  };

  const parsedSandboxMargin = round2(sandboxOrderMargin);
  const parsedSandboxClicks = Math.floor(Number(sandboxClicks) || 0);
  const concurrencyValidationMsg =
    sandboxOrderMargin === "" ||
    !Number.isFinite(parsedSandboxMargin) ||
    parsedSandboxMargin <= 0 ||
    parsedSandboxMargin > MAX_SANDBOX_MARGIN
      ? `Set Order Margin > ₹0 up to ${formatINR(MAX_SANDBOX_MARGIN)}.`
      : sandboxClicks === "" ||
        !Number.isSafeInteger(parsedSandboxClicks) ||
        parsedSandboxClicks < 1 ||
        parsedSandboxClicks > MAX_CONCURRENCY_CLICKS
      ? `Set Concurrent Clicks between 1 and ${MAX_CONCURRENCY_CLICKS}.`
      : "";
  const isConcurrencyInvalid = Boolean(concurrencyValidationMsg);
  const previewExpectedExec = !isConcurrencyInvalid
    ? Math.min(
        parsedSandboxClicks,
        Math.floor((SANDBOX_WALLET_CAP + 1e-6) / parsedSandboxMargin)
      )
    : 0;
  const previewExpectedBlocked = !isConcurrencyInvalid
    ? parsedSandboxClicks - previewExpectedExec
    : 0;

  const handleRunConcurrencyDuel = async () => {
    if (concurrencyRunning || isConcurrencyInvalid) return;
    const parallelCount = parsedSandboxClicks;
    const orderCostVal = parsedSandboxMargin;
    setConcurrencyRunning(true);
    setTelemetryError("");

    let executedCount = 0;
    let blockedCount = 0;
    let durationMs = 0;
    let outcomes = [];

    try {
      await axios.post("/system/concurrency-test/init", {
        orderCost: orderCostVal,
        parallelAttempts: parallelCount,
      });
      const t0 = performance.now();

      outcomes = await Promise.all(
        Array.from({ length: parallelCount }, (_, idx) =>
          axios
            .post("/system/concurrency-test/attempt", {
              attempt: idx + 1,
              orderCost: orderCostVal,
            })
            .then((res) => res.data)
        )
      );

      durationMs = Math.max(1, round2(performance.now() - t0));
      executedCount = outcomes.filter((o) => o?.outcome === "EXECUTED").length;
      blockedCount = outcomes.length - executedCount;

      const proofRes = await axios.post("/system/concurrency-test/finalize", {
        parallelAttempts: parallelCount,
        orderCost: orderCostVal,
        executedCount,
        blockedCount,
        durationMs,
      });

      if (!mountedRef.current) return;
      setConcurrencyResult({
        ...proofRes.data,
        outcomes: [...outcomes].sort(
          (a, b) => (a.attempt || 0) - (b.attempt || 0)
        ),
      });

      await fetchTelemetry({ silent: true });
    } catch (err) {
      await axios.post("/system/concurrency-test/finalize").catch(() => {});
      if (mountedRef.current) {
        setTelemetryError(
          getErrorMessage(err, "Parallel double-spend test could not complete.")
        );
      }
    } finally {
      if (mountedRef.current) {
        setConcurrencyRunning(false);
      }
    }
  };

  const isOutageActive = Boolean(
    generalContext.failSafeStatus?.isLiveDisconnected
  );
  const slaTone =
    telemetry?.slaStatus === "SLA_ALERT"
      ? "alert"
      : isOutageActive || telemetry?.slaStatus === "FAILSAFE_ACTIVE"
      ? "degraded"
      : "passing";

  const slaBadgeText =
    slaTone === "alert"
      ? "SLA ALERT · CHECK METRICS"
      : slaTone === "degraded"
      ? `FAIL-SAFE ACTIVE${
          generalContext.remainingSeconds > 0
            ? ` (${generalContext.remainingSeconds}s)`
            : ""
        }`
      : "SLA PASSING · ≥ 99.5%";

  const recentSamples = useMemo(
    () =>
      Array.isArray(telemetry?.recentSamples) ? telemetry.recentSamples : [],
    [telemetry?.recentSamples]
  );

  const maxSampleMs = useMemo(() => {
    if (!recentSamples.length) return 50;
    return Math.max(
      25,
      ...recentSamples.map((item) => Number(item.latencyMs) || 0)
    );
  }, [recentSamples]);

  const activeTier = isOutageActive
    ? 3
    : Number(telemetry?.recovery?.activeTier || 1);
  const lastOutageRecovery = telemetry?.recovery?.lastOutageRecovery || null;
  const recentRestarts = Array.isArray(telemetry?.recovery?.recentRestarts)
    ? telemetry.recovery.recentRestarts
    : [];
  const latestContainerRestart = recentRestarts[0] || null;
  const ttrTargetMs = telemetry?.recovery?.ttrTargetMs ?? 5000;

  return (
    <section
      id="vaulthealth-sla"
      ref={sectionRef}
      className="sla-section"
      aria-label="VaultHealth SLA Cloud Telemetry Dashboard"
    >
      <div className="sla-panel">
        {/* Top Purpose & Explanation Header */}
        <div className="sla-header">
          <div className="sla-title-wrap">
            <div className="sla-title-row">
              <span className="sla-eyebrow">
                CLOUD EVALUATION &amp; SLA OBSERVATORY
              </span>
              <span className={`sla-status-pill ${slaTone}`}>
                <span className="sla-status-dot" aria-hidden="true" />
                {slaBadgeText}
              </span>
            </div>
            <h3 className="sla-title">
              VaultHealth SLA — Live Cloud Telemetry &amp; Resilience Dashboard
            </h3>
            <p className="sla-subtitle">
              Dedicated reviewer observatory separated from trading modules.
              Measures real server response latency (Avg / P50 / P95 / P99),
              HTTP availability against the ≥ 99.5% SLA, 60-second NSE cache
              efficiency, 3-tier graceful fallback switching, and verified
              Time-To-Recovery (TTR &lt; 5,000 ms) strictly on demand with zero
              background polling.
            </p>
          </div>

          <button
            type="button"
            className="sla-btn secondary"
            disabled={telemetryRefreshing || burstRunning}
            onClick={() => fetchTelemetry()}
          >
            {telemetryRefreshing ? "Refreshing..." : "↻ Refresh Telemetry"}
          </button>
        </div>

        {/* Interactive Reviewer Controls With Plain-English Explanations */}
        <div className="sla-controls-grid">
          <div className="sla-control-box">
            <div className="sla-control-top">
              <span className="sla-control-heading">
                1. Concurrent Load &amp; SLA Stress Test
              </span>
              <div
                className="sla-burst-selector"
                role="group"
                aria-label="Select concurrent request count"
              >
                {BURST_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    disabled={burstRunning}
                    aria-pressed={selectedBurstSize === size}
                    className={`sla-size-chip ${
                      selectedBurstSize === size ? "active" : ""
                    }`}
                    onClick={() => setSelectedBurstSize(size)}
                  >
                    {size}x
                  </button>
                ))}
              </div>
            </div>
            <p className="sla-control-desc">
              Sends {selectedBurstSize} simultaneous requests to{" "}
              <code>/health</code> to benchmark gateway concurrency, throughput
              (req/s), and P95 latency (&lt; 500 ms target) safely without
              touching user trades.
            </p>
            <button
              type="button"
              className="sla-btn primary full"
              disabled={burstRunning}
              onClick={handleRunLoadBurst}
            >
              {burstRunning
                ? `Running ${selectedBurstSize}x Concurrent Burst...`
                : `▶ Run ${selectedBurstSize}-Request Load Burst`}
            </button>
          </div>

          <div className="sla-control-box">
            <div className="sla-control-top">
              <span className="sla-control-heading">
                2. API Outage &amp; Auto-Recovery Drill (20s)
              </span>
              <span className="sla-control-tag">Safe Multi-User Drill</span>
            </div>
            <p className="sla-control-desc">
              Temporarily disconnects the upstream Live NSE API for 20 seconds
              to demonstrate automatic Tier-3 fallback, non-blocking queued
              orders, and measured millisecond recovery TTR.
            </p>
            {generalContext.failSafeStatus?.failSafeActive ? (
              <button
                type="button"
                className="sla-btn warning active full"
                disabled={generalContext.drillActionLoading}
                onClick={generalContext.stopFailSafeDrill}
              >
                Reconnect Live API Now ({generalContext.remainingSeconds}s left)
              </button>
            ) : (
              <button
                type="button"
                className="sla-btn warning full"
                disabled={
                  generalContext.drillActionLoading ||
                  generalContext.cooldownSeconds > 0 ||
                  generalContext.failSafeStatus?.reason === "SERVER_DISABLED"
                }
                onClick={generalContext.startFailSafeDrill}
              >
                {generalContext.cooldownSeconds > 0
                  ? `Drill Cooldown (${generalContext.cooldownSeconds}s)`
                  : "⚡ Trigger 20s Fail-Safe Drill"}
              </button>
            )}
          </div>

          <div className="sla-control-box">
            <div className="sla-control-top">
              <span className="sla-control-heading">
                3. Parallel Double-Spend &amp; Race-Condition Test
              </span>
              <span className="sla-control-tag lock">
                ₹4,000 Sandbox · Atomic Lock
              </span>
            </div>
            <p className="sla-control-desc">
              Fires customizable parallel buy clicks (0–10) with your chosen
              order margin (₹0–₹4,000) against a fixed ₹4,000 MongoDB sandbox
              wallet.{" "}
              {isConcurrencyInvalid ? (
                <strong className="sla-inline-warn">
                  {concurrencyValidationMsg}
                </strong>
              ) : (
                <>
                  Expects <strong>{previewExpectedExec} Executed</strong> &amp;{" "}
                  <strong>{previewExpectedBlocked} Blocked</strong> with ₹0
                  overdraft.
                </>
              )}
            </p>
            <div className="sla-duel-inputs">
              <label className="sla-mini-field">
                <span>Order Margin (₹0–₹4,000)</span>
                <input
                  type="number"
                  min="0"
                  max={MAX_SANDBOX_MARGIN}
                  step="100"
                  disabled={concurrencyRunning}
                  value={sandboxOrderMargin}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "" || (Number(v) >= 0 && Number(v) <= MAX_SANDBOX_MARGIN)) {
                      setSandboxOrderMargin(v);
                    }
                  }}
                />
              </label>
              <label className="sla-mini-field">
                <span>Concurrent (0–10)</span>
                <input
                  type="number"
                  min="0"
                  max={MAX_CONCURRENCY_CLICKS}
                  step="1"
                  disabled={concurrencyRunning}
                  value={sandboxClicks}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (
                      v === "" ||
                      (Number(v) >= 0 && Number(v) <= MAX_CONCURRENCY_CLICKS)
                    ) {
                      setSandboxClicks(
                        v === "" ? "" : String(Math.floor(Number(v)))
                      );
                    }
                  }}
                />
              </label>
            </div>
            <button
              type="button"
              className="sla-btn lock full"
              disabled={concurrencyRunning || isConcurrencyInvalid}
              onClick={handleRunConcurrencyDuel}
            >
              {concurrencyRunning
                ? `Testing ${parsedSandboxClicks}x Parallel Buys...`
                : isConcurrencyInvalid
                ? "Set 1–10 Clicks & > ₹0 Margin"
                : `🔒 Fire ${parsedSandboxClicks}x Parallel Double-Spend Test`}
            </button>
          </div>
        </div>

        {telemetryError && (
          <div className="sla-error" role="alert">
            <span>{telemetryError}</span>
            <button
              type="button"
              className="sla-inline-btn"
              onClick={() => fetchTelemetry()}
            >
              Retry
            </button>
          </div>
        )}

        {burstResult && (
          <div
            className={`sla-burst-banner ${
              burstResult.passed ? "pass" : "warn"
            }`}
            role="status"
          >
            <div className="sla-burst-main">
              <span className="sla-burst-badge">
                {burstResult.passed ? "LOAD SLA PASS" : "LOAD SLA WARN"}
              </span>
              <span>
                <strong>
                  {burstResult.okCount}/{burstResult.count}
                </strong>{" "}
                OK ({burstResult.availabilityPct.toFixed(1)}%) in{" "}
                <strong>{burstResult.totalDurationMs} ms</strong> · Avg{" "}
                <strong>{burstResult.avgMs} ms</strong> · P50{" "}
                <strong>{burstResult.p50Ms} ms</strong> · P95{" "}
                <strong>{burstResult.p95Ms} ms</strong> · P99{" "}
                <strong>{burstResult.p99Ms} ms</strong> · Throughput{" "}
                <strong>{burstResult.throughputRps} req/s</strong>
              </span>
            </div>
            <button
              type="button"
              className="sla-burst-clear"
              aria-label="Clear load burst benchmark result"
              onClick={() => setBurstResult(null)}
            >
              Clear ×
            </button>
          </div>
        )}

        {concurrencyResult && (
          <div
            className={`sla-burst-banner ${
              concurrencyResult.passed ? "pass" : "warn"
            }`}
            role="status"
          >
            <div className="sla-concurrency-wrap">
              <div className="sla-burst-main">
                <span className="sla-burst-badge">
                  {concurrencyResult.passed
                    ? "ATOMIC LOCK PASS · ZERO DOUBLE-SPEND"
                    : "CONCURRENCY CHECK"}
                </span>
                <span>
                  {concurrencyResult.parallelAttempts || 10} parallel{" "}
                  <strong>{formatINR(concurrencyResult.orderCost)}</strong> buys
                  hit a{" "}
                  <strong>{formatINR(concurrencyResult.initialWallet)}</strong>{" "}
                  sandbox wallet in{" "}
                  <strong>{concurrencyResult.durationMs} ms</strong> →{" "}
                  <strong>{concurrencyResult.executedCount} Executed</strong>,{" "}
                  <strong>{concurrencyResult.blockedCount} Blocked</strong>,
                  Final Balance:{" "}
                  <strong>{formatINR(concurrencyResult.finalBalance)}</strong>{" "}
                  (₹0 overdraft; real account untouched).
                </span>
              </div>
              {Array.isArray(concurrencyResult.outcomes) && (
                <div
                  className="sla-duel-pills"
                  aria-label="10 parallel attempt outcomes"
                >
                  {concurrencyResult.outcomes.map((item) => {
                    const isExec = item.outcome === "EXECUTED";
                    return (
                      <span
                        key={item.attempt}
                        className={`sla-duel-chip ${
                          isExec ? "executed" : "blocked"
                        }`}
                        title={`Parallel Request #${item.attempt}: ${item.outcome} (${item.latencyMs} ms)`}
                      >
                        #{item.attempt} {isExec ? "✓ EXECUTED" : "✕ BLOCKED"}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
            <button
              type="button"
              className="sla-burst-clear"
              aria-label="Clear concurrency test result"
              onClick={() => setConcurrencyResult(null)}
            >
              Clear ×
            </button>
          </div>
        )}

        {telemetryLoading && !telemetry ? (
          <div className="sla-loading">Loading live server telemetry...</div>
        ) : telemetry ? (
          <>
            {/* 4 Core SLA Metric Cards With Plain-English Captions */}
            <div className="sla-kpi-grid">
              <div className="sla-kpi-card">
                <div className="sla-kpi-top">
                  <span className="sla-kpi-label">API Latency (P95)</span>
                  <span className="sla-kpi-target">Target &lt; 500 ms</span>
                </div>
                <strong className="sla-kpi-val">
                  {telemetry.latency?.p95Ms ?? 0} ms
                </strong>
                <div className="sla-kpi-meta">
                  <span>Avg: {telemetry.latency?.avgMs ?? 0} ms</span>
                  <span>P50: {telemetry.latency?.p50Ms ?? 0} ms</span>
                  <span>P99: {telemetry.latency?.p99Ms ?? 0} ms</span>
                </div>
                <p className="sla-kpi-caption">
                  95% of internal API &amp; MongoDB calls finish within this
                  time.
                </p>
              </div>

              <div className="sla-kpi-card">
                <div className="sla-kpi-top">
                  <span className="sla-kpi-label">HTTP Availability</span>
                  <span className="sla-kpi-target">Target ≥ 99.5%</span>
                </div>
                <strong className="sla-kpi-val success">
                  {Number(telemetry.availabilityPct ?? 100).toFixed(2)}%
                </strong>
                <div className="sla-kpi-meta">
                  <span>Requests: {telemetry.totalRequests ?? 0}</span>
                  <span>5xx Errors: {telemetry.serverErrors5xx ?? 0}</span>
                </div>
                <p className="sla-kpi-caption">
                  Percentage of non-5xx server responses across sampled traffic.
                </p>
              </div>

              <div className="sla-kpi-card">
                <div className="sla-kpi-top">
                  <span className="sla-kpi-label">60s Shared Quote Cache</span>
                  <span className="sla-kpi-target">
                    {telemetry.cache?.trackedSymbols ?? 40} NSE Stocks
                  </span>
                </div>
                <strong className="sla-kpi-val">
                  {Number(telemetry.cache?.hitRatioPct ?? 0).toFixed(1)}%
                </strong>
                <div className="sla-kpi-meta">
                  <span>
                    Hits: {telemetry.cache?.hits ?? 0} · Misses:{" "}
                    {telemetry.cache?.misses ?? 0}
                  </span>
                  <span>
                    {telemetry.cache?.isWarm
                      ? `Warm (${telemetry.cache.remainingSeconds}s left)`
                      : "Idle / On-Demand"}
                  </span>
                </div>
                <p className="sla-kpi-caption">
                  Reuses fresh NSE batch quotes across users to prevent API rate
                  limits.
                </p>
              </div>

              <div className="sla-kpi-card">
                <div className="sla-kpi-top">
                  <span className="sla-kpi-label">Container Runtime</span>
                  <span className="sla-kpi-target">
                    Uptime {formatUptime(telemetry.runtime?.uptimeSeconds)}
                  </span>
                </div>
                <strong className="sla-kpi-val">
                  {telemetry.runtime?.memoryRssMiB ?? 0} MiB
                </strong>
                <div className="sla-kpi-meta">
                  <span>
                    Mongo Ping:{" "}
                    {telemetry.runtime?.dbPingMs !== null &&
                    telemetry.runtime?.dbPingMs !== undefined
                      ? `${telemetry.runtime.dbPingMs} ms`
                      : "—"}
                  </span>
                  <span>
                    SSE Streams: {telemetry.runtime?.activeSseClients ?? 0}
                  </span>
                </div>
                <p className="sla-kpi-caption">
                  Live Node container RAM usage, database ping, and open SSE
                  channels.
                </p>
              </div>
            </div>

            {/* 3-Tier Graceful Degradation Pipeline & Verified TTR Ledger */}
            <div className="sla-resilience-grid">
              <div className="sla-subcard">
                <div className="sla-subcard-head">
                  <span className="sla-subcard-title">
                    Live 3-Tier Data Fallback Pipeline
                  </span>
                  <span className="sla-subcard-badge">
                    Active: Tier {activeTier}
                  </span>
                </div>
                <p className="sla-subcard-desc">
                  Shows which data layer is actively serving market quotes right
                  now and how traffic shifts safely during upstream API
                  failures.
                </p>

                <div className="sla-tier-list">
                  <div
                    className={`sla-tier-step ${
                      activeTier === 1
                        ? "active"
                        : isOutageActive
                        ? "offline"
                        : "standby"
                    }`}
                  >
                    <div>
                      <strong>Tier 1 · Live Yahoo Finance NSE API</strong>
                      <span>Batched 40-symbol live fetch (on-demand)</span>
                    </div>
                    <span className="sla-tier-pill">
                      {isOutageActive
                        ? "DISCONNECTED"
                        : activeTier === 1
                        ? "ACTIVE"
                        : "ONLINE"}
                    </span>
                  </div>

                  <div
                    className={`sla-tier-step ${
                      activeTier === 2
                        ? "active"
                        : isOutageActive
                        ? "offline"
                        : "standby"
                    }`}
                  >
                    <div>
                      <strong>Tier 2 · 60-Second Shared Memory Cache</strong>
                      <span>Zero-latency shared cache across active users</span>
                    </div>
                    <span className="sla-tier-pill">
                      {isOutageActive
                        ? "BYPASSED (DRILL)"
                        : telemetry.cache?.isWarm
                        ? `ACTIVE (${telemetry.cache.remainingSeconds}s)`
                        : "STANDBY"}
                    </span>
                  </div>

                  <div
                    className={`sla-tier-step ${
                      activeTier === 3 ? "fallback-active" : "standby"
                    }`}
                  >
                    <div>
                      <strong>
                        Tier 3 · MongoDB Quotes, Demo Fallback &amp; Order Queue
                      </strong>
                      <span>
                        Keeps portfolios online &amp; queues trades for
                        auto-settlement
                      </span>
                    </div>
                    <span className="sla-tier-pill">
                      {activeTier === 3 ? "SERVING TRAFFIC" : "READY STANDBY"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="sla-subcard">
                <div className="sla-subcard-head">
                  <span className="sla-subcard-title">
                    Verified Time-To-Recovery (TTR) Ledger
                  </span>
                  <span className="sla-subcard-badge">
                    Target &lt; {ttrTargetMs} ms
                  </span>
                </div>
                <p className="sla-subcard-desc">
                  Persisted in MongoDB so reviewers can verify both live API
                  outage recovery and real Docker container auto-restart times
                  safely.
                </p>

                <div className="sla-ttr-rows">
                  <div className="sla-ttr-box">
                    <div className="sla-ttr-top">
                      <span className="sla-ttr-label">
                        Last API Outage Recovery TTR
                      </span>
                      {lastOutageRecovery && (
                        <span
                          className={`sla-ttr-pass ${
                            lastOutageRecovery.recoveryTtrMs < ttrTargetMs
                              ? "pass"
                              : "warn"
                          }`}
                        >
                          {lastOutageRecovery.recoveryTtrMs < ttrTargetMs
                            ? "PASS"
                            : "CHECK"}
                        </span>
                      )}
                    </div>
                    {lastOutageRecovery ? (
                      <>
                        <strong className="sla-ttr-val">
                          {lastOutageRecovery.recoveryTtrMs} ms
                        </strong>
                        <span className="sla-ttr-meta">
                          Settled {lastOutageRecovery.settledCount || 0} queued
                          order
                          {lastOutageRecovery.settledCount === 1 ? "" : "s"} at{" "}
                          {formatTimestampShort(lastOutageRecovery.recoveredAt)}
                        </span>
                      </>
                    ) : (
                      <span className="sla-ttr-empty">
                        No outage drill recorded yet — click{" "}
                        <strong>Trigger 20s Fail-Safe Drill</strong> above to
                        measure live recovery TTR.
                      </span>
                    )}
                  </div>

                  <div className="sla-ttr-box">
                    <div className="sla-ttr-top">
                      <span className="sla-ttr-label">
                        Container Auto-Restart Ledger (MongoDB)
                      </span>
                      {latestContainerRestart && (
                        <span
                          className={`sla-ttr-pass ${
                            latestContainerRestart.recoveryTtrMs < ttrTargetMs
                              ? "pass"
                              : "warn"
                          }`}
                        >
                          {latestContainerRestart.recoveryTtrMs < ttrTargetMs
                            ? "PASS"
                            : "CHECK"}
                        </span>
                      )}
                    </div>
                    {latestContainerRestart ? (
                      <>
                        <strong className="sla-ttr-val">
                          {latestContainerRestart.recoveryTtrMs} ms
                        </strong>
                        <span className="sla-ttr-meta">
                          DB reconnect: {latestContainerRestart.dbConnectMs} ms
                          · Boot #{telemetry.recovery?.bootCount || 1} ·{" "}
                          {formatTimestampShort(
                            latestContainerRestart.recoveredAt
                          )}
                        </span>
                      </>
                    ) : (
                      <span className="sla-ttr-empty">
                        Boot #{telemetry.recovery?.bootCount || 1} healthy (DB
                        connect: {telemetry.recovery?.lastDbConnectMs ?? 0} ms
                        at {formatTimestampShort(telemetry.recovery?.lastBootAt)}
                        ). Automatically logs exact recovery TTR whenever Docker
                        restarts the backend container.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Recent 25-Request Latency Bar Trace */}
            <div className="sla-trace-box">
              <div className="sla-trace-head">
                <div>
                  <span className="sla-trace-title">
                    Recent API Request Latency Trace (Last{" "}
                    {recentSamples.length} HTTP Calls)
                  </span>
                  <span className="sla-trace-hint">
                    Hover any bar to inspect HTTP method, route, status code,
                    and millisecond response time.
                  </span>
                </div>
                <span className="sla-trace-legend">
                  <span>
                    <i className="sla-dot fast" /> &lt;100ms
                  </span>
                  <span>
                    <i className="sla-dot moderate" /> 100–500ms / Sync
                  </span>
                  <span>
                    <i className="sla-dot slow" /> &gt;500ms / 5xx
                  </span>
                </span>
              </div>

              {recentSamples.length === 0 ? (
                <p className="sla-trace-empty">
                  No sampled requests yet — click{" "}
                  <strong>Run Load Burst</strong> or{" "}
                  <strong>Refresh Telemetry</strong>.
                </p>
              ) : (
                <div
                  className="sla-trace-bars"
                  role="img"
                  aria-label="Bar chart of recent API request latencies"
                >
                  {recentSamples.map((sample, idx) => {
                    const ms = Number(sample.latencyMs) || 0;
                    const heightPct = Math.max(
                      12,
                      Math.min(100, Math.round((ms / maxSampleMs) * 100))
                    );
                    const barTone =
                      (sample.status >= 500 && !sample.drillSimulated) ||
                      (!sample.upstream && ms >= 500)
                        ? "slow"
                        : sample.upstream || sample.drillSimulated || ms >= 100
                        ? "moderate"
                        : "fast";
                    const noteSuffix = sample.drillSimulated
                      ? " (Fail-Safe Drill)"
                      : sample.upstream
                      ? " (Upstream NSE Sync)"
                      : "";
                    return (
                      <div
                        key={`${sample.timestamp}-${idx}`}
                        className="sla-bar-col"
                        title={`${sample.method} ${sample.path}${noteSuffix} · HTTP ${sample.status} · ${ms} ms`}
                      >
                        <div
                          className={`sla-bar ${barTone}`}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
};

export default VaultHealthSLA;

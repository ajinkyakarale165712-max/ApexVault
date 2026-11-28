import React, { useState, useMemo } from "react";
import "../styles/PortfolioStressSimulator.css";
import { formatINR, round2 } from "../utils/appUtils";

const SHOCK_PRESETS = [
  { label: "2008 Crisis (-38%)", pct: -38 },
  { label: "2020 Shock (-28%)", pct: -28 },
  { label: "Correction (-10%)", pct: -10 },
  { label: "Live Market (0%)", pct: 0 },
  { label: "Bull Rally (+15%)", pct: 15 },
  { label: "Breakout (+25%)", pct: 25 },
];

const PortfolioStressSimulator = ({ holdings = [], totalInvestment = 0, currentValue = 0 }) => {
  const [shockPct, setShockPct] = useState(0);

  const projection = useMemo(() => {
    const multiplier = 1 + shockPct / 100;
    let projectedVal = 0;
    let topMover = null;

    for (const item of holdings) {
      const qty = Math.max(0, Math.floor(Number(item.qty) || 0));
      const baseLtp = round2(item.ltp ?? item.price ?? 0);
      const stressedLtp = Math.max(0.05, round2(baseLtp * multiplier));
      const baseCurVal = round2(baseLtp * qty);
      const stressedCurVal = round2(stressedLtp * qty);
      const deltaVal = round2(stressedCurVal - baseCurVal);

      projectedVal += stressedCurVal;

      if (!topMover || Math.abs(deltaVal) > Math.abs(topMover.deltaVal)) {
        topMover = {
          name: item.name,
          qty,
          baseLtp,
          stressedLtp,
          deltaVal,
        };
      }
    }

    const roundedProjected = round2(projectedVal);
    const shockDeltaINR = round2(roundedProjected - currentValue);
    const projectedPnL = round2(roundedProjected - totalInvestment);
    const projectedPnLPct =
      totalInvestment > 0 ? round2((projectedPnL / totalInvestment) * 100) : 0;

    return {
      projectedValue: roundedProjected,
      shockDeltaINR,
      projectedPnL,
      projectedPnLPct,
      topMover,
    };
  }, [holdings, shockPct, currentValue, totalInvestment]);

  if (!holdings.length) return null;

  const isStressed = shockPct !== 0;
  const isNegativeShock = projection.shockDeltaINR < 0;
  const isProjectedProfit = projection.projectedPnL >= 0;

  return (
    <section
      className={`pss-card ${
        shockPct < 0 ? "crash" : shockPct > 0 ? "rally" : ""
      }`}
      aria-label="Portfolio Market-Shock Stress Simulator"
    >
      <div className="pss-header">
        <div>
          <div className="pss-title-row">
            <h4 className="pss-title">
              Market-Shock Portfolio Stress Simulator
            </h4>
            <span className="pss-badge">Read-Only What-If Preview</span>
          </div>
          <p className="pss-subtitle">
            Drag the slider or select a historical scenario to preview instant
            valuation and P&amp;L impact across your real holdings — never
            alters saved balances or live order prices.
          </p>
        </div>

        {isStressed && (
          <button
            type="button"
            className="pss-reset-btn"
            onClick={() => setShockPct(0)}
          >
            Reset to Live (0%)
          </button>
        )}
      </div>

      <div
        className="pss-presets"
        role="group"
        aria-label="Market shock scenario presets"
      >
        {SHOCK_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            aria-pressed={shockPct === preset.pct}
            className={`pss-preset-chip ${
              shockPct === preset.pct ? "active" : ""
            } ${preset.pct < 0 ? "neg" : preset.pct > 0 ? "pos" : "neutral"}`}
            onClick={() => setShockPct(preset.pct)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="pss-slider-row">
        <span className="pss-bound neg">-50% Crash</span>
        <input
          type="range"
          min="-50"
          max="50"
          step="1"
          value={shockPct}
          aria-label="Simulated market percentage change"
          className="pss-slider"
          onChange={(e) => setShockPct(Number(e.target.value) || 0)}
        />
        <span className="pss-bound pos">+50% Rally</span>
        <span
          className={`pss-current-pill ${
            shockPct < 0 ? "neg" : shockPct > 0 ? "pos" : ""
          }`}
        >
          {shockPct > 0 ? `+${shockPct}%` : `${shockPct}%`}
        </span>
      </div>

      <div className="pss-metrics-grid">
        <div className="pss-metric">
          <span className="pss-metric-label">Projected Portfolio Value</span>
          <strong className="pss-metric-val">
            {formatINR(projection.projectedValue)}
          </strong>
          <span className="pss-metric-sub">
            Current Live: {formatINR(currentValue)}
          </span>
        </div>

        <div className="pss-metric">
          <span className="pss-metric-label">Simulated Shock Impact</span>
          <strong
            className={`pss-metric-val ${
              projection.shockDeltaINR > 0
                ? "profit"
                : isNegativeShock
                ? "loss"
                : ""
            }`}
          >
            {projection.shockDeltaINR > 0
              ? "+"
              : projection.shockDeltaINR < 0
              ? "-"
              : ""}
            {formatINR(Math.abs(projection.shockDeltaINR))}
          </strong>
          <span className="pss-metric-sub">
            Scenario: {shockPct > 0 ? `+${shockPct}%` : `${shockPct}%`} across{" "}
            {holdings.length} stock{holdings.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="pss-metric">
          <span className="pss-metric-label">Projected Net Unrealized P&amp;L</span>
          <strong
            className={`pss-metric-val ${
              isProjectedProfit ? "profit" : "loss"
            }`}
          >
            {projection.projectedPnL > 0
              ? "+"
              : projection.projectedPnL < 0
              ? "-"
              : ""}
            {formatINR(Math.abs(projection.projectedPnL))}{" "}
            <small>
              ({isProjectedProfit ? "+" : "-"}
              {Math.abs(projection.projectedPnLPct).toFixed(2)}%)
            </small>
          </strong>
          <span className="pss-metric-sub">
            vs. Invested {formatINR(totalInvestment)}
          </span>
        </div>

        {projection.topMover && (
          <div className="pss-metric">
            <span className="pss-metric-label">Largest Position Swing</span>
            <strong className="pss-metric-val">
              {projection.topMover.name}
            </strong>
            <span className="pss-metric-sub">
              {isStressed
                ? `${
                    projection.topMover.deltaVal >= 0 ? "+" : "-"
                  }${formatINR(
                    Math.abs(projection.topMover.deltaVal)
                  )} (${formatINR(projection.topMover.stressedLtp)}/sh)`
                : `${projection.topMover.qty} qty @ ${formatINR(
                    projection.topMover.baseLtp
                  )}`}
            </span>
          </div>
        )}
      </div>
    </section>
  );
};

export default PortfolioStressSimulator;

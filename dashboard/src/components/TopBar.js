import React, { useState, useEffect } from "react";
import { TrendingUp, TrendingDown } from "@mui/icons-material";
import Menu from "./Menu";
import "../styles/TopBar.css";
import { formatIndianNumber, round2 } from "../utils/appUtils";

const INITIAL_INDICES = {
  nifty: { label: "NIFTY 50", prevClose: 24249.1, value: 24367.5 },
  sensex: { label: "SENSEX", prevClose: 79800.7, value: 80142.85 },
};

const tickIndex = (item, maxStep) => {
  const delta = (Math.random() - 0.49) * maxStep;
  const minBound = item.prevClose * 0.975;
  const maxBound = item.prevClose * 1.025;
  const nextValue = round2(
    Math.min(maxBound, Math.max(minBound, item.value + delta))
  );
  return { ...item, value: nextValue };
};

const IndexTicker = ({ data, className }) => {
  const change = round2(data.value - data.prevClose);
  const percent =
    data.prevClose > 0 ? round2((change / data.prevClose) * 100) : 0;
  const isPositive = change >= 0;
  const dirClass = isPositive ? "profit" : "loss";
  const sign = change > 0 ? "+" : change < 0 ? "-" : "";

  return (
    <div className={`index-item ${className}`}>
      <div className="index-head">
        <span className="index">{data.label}</span>
        <span className={`index-trend-icon ${dirClass}`} aria-hidden="true">
          {isPositive ? (
            <TrendingUp fontSize="inherit" />
          ) : (
            <TrendingDown fontSize="inherit" />
          )}
        </span>
      </div>
      <div className="index-values">
        <span className={`index-points ${dirClass}`}>
          {formatIndianNumber(data.value)}
        </span>
        <span className={`percent ${dirClass}`}>
          {sign}
          {Math.abs(percent).toFixed(2)}%
        </span>
      </div>
    </div>
  );
};

const TopBar = () => {
  const [indices, setIndices] = useState(INITIAL_INDICES);

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.hidden) return;
      setIndices((prev) => ({
        nifty: tickIndex(prev.nifty, 5.5),
        sensex: tickIndex(prev.sensex, 18),
      }));
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  return (
    <header className="topbar-container">
      <div className="indices-container" aria-label="Market indices">
        <IndexTicker data={indices.nifty} className="nifty" />
        <IndexTicker data={indices.sensex} className="sensex" />
      </div>

      <Menu />
    </header>
  );
};

export default TopBar;

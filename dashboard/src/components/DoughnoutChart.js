import React, { useMemo, useState, useEffect } from "react";
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from "chart.js";
import { Doughnut } from "react-chartjs-2";
import { formatINR, round2 } from "../utils/appUtils";
import "../styles/DoughnoutChart.css";

ChartJS.register(ArcElement, Tooltip, Legend);

const CHART_PALETTE = [
  "#387ed1", // Apex Blue
  "#10b981", // Emerald
  "#f59e0b", // Amber
  "#6366f1", // Indigo
  "#ff5722", // Accent Orange
  "#06b6d4", // Cyan
  "#ec4899", // Rose
  "#8b5cf6", // Violet
  "#14b8a6", // Teal
  "#64748b", // Slate
];

export function DoughnutChart({ data }) {
  const [hiddenLabels, setHiddenLabels] = useState(() => new Set());
  const [hoveredIndex, setHoveredIndex] = useState(null);

  const rawLabels = useMemo(
    () => (Array.isArray(data?.labels) ? data.labels : []),
    [data]
  );

  const rawValues = useMemo(
    () =>
      Array.isArray(data?.datasets?.[0]?.data)
        ? data.datasets[0].data.map((val) => Math.max(0, round2(val)))
        : [],
    [data]
  );

  const labelsKey = useMemo(() => JSON.stringify(rawLabels), [rawLabels]);

  // Drop stale hidden entries only when the actual symbol list changes
  useEffect(() => {
    const valid = new Set(JSON.parse(labelsKey));
    setHiddenLabels((prev) => {
      if (prev.size === 0) return prev;
      const next = new Set([...prev].filter((label) => valid.has(label)));
      return next.size === prev.size ? prev : next;
    });
    setHoveredIndex(null);
  }, [labelsKey]);

  const items = useMemo(() => {
    const visibleTotal = rawValues.reduce((sum, val, idx) => {
      const label = rawLabels[idx];
      return hiddenLabels.has(label) ? sum : sum + val;
    }, 0);

    return rawLabels.map((label, idx) => {
      const value = rawValues[idx] ?? 0;
      const isHidden = hiddenLabels.has(label);
      const share =
        !isHidden && visibleTotal > 0 ? round2((value / visibleTotal) * 100) : 0;

      return {
        label,
        value,
        isHidden,
        share,
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
      };
    });
  }, [rawLabels, rawValues, hiddenLabels]);

  const visibleItems = useMemo(
    () => items.filter((item) => !item.isHidden),
    [items]
  );

  const topItem = useMemo(() => {
    if (!visibleItems.length) return null;
    return visibleItems.reduce(
      (best, curr) => (curr.value > best.value ? curr : best),
      visibleItems[0]
    );
  }, [visibleItems]);

  const styledChartData = useMemo(() => {
    const baseDataset = data?.datasets?.[0] || {};
    return {
      labels: items.map((item) => item.label),
      datasets: [
        {
          ...baseDataset,
          data: items.map((item) => (item.isHidden ? 0 : item.value)),
          backgroundColor: items.map((item) => item.color),
          hoverBackgroundColor: items.map((item) => item.color),
          borderColor: "#ffffff",
          borderWidth: 2,
          hoverBorderColor: "#ffffff",
          hoverBorderWidth: 2,
          borderRadius: 4,
          hoverOffset: 6,
        },
      ],
    };
  }, [data, items]);

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: "72%",
      animation: {
        duration: 380,
      },
      layout: {
        padding: 6,
      },
      onHover: (_event, elements) => {
        const nextIndex = elements.length ? elements[0].index : null;
        setHoveredIndex((prev) => (prev === nextIndex ? prev : nextIndex));
      },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          backgroundColor: "#0f172a",
          titleColor: "#f8fafc",
          bodyColor: "#e2e8f0",
          borderColor: "rgba(148, 163, 184, 0.2)",
          borderWidth: 1,
          padding: 10,
          cornerRadius: 8,
          displayColors: true,
          boxPadding: 5,
          callbacks: {
            label: (ctx) => {
              const value = Number(ctx.parsed || 0);
              const datasetValues = ctx.dataset?.data || [];
              const total = datasetValues.reduce(
                (sum, v) => sum + Number(v || 0),
                0
              );
              const share =
                total > 0 ? ((value / total) * 100).toFixed(1) : "0.0";
              return ` ${formatINR(value)} (${share}%)`;
            },
          },
        },
      },
    }),
    []
  );

  const toggleSlice = (label) => {
    setHiddenLabels((prev) => {
      const next = new Set(prev);
      if (next.has(label)) {
        next.delete(label);
      } else {
        next.add(label);
      }
      return next;
    });
  };

  if (!items.length) {
    return <p className="dnc-empty">No chart data available</p>;
  }

  const activeItem =
    hoveredIndex !== null && items[hoveredIndex] && !items[hoveredIndex].isHidden
      ? items[hoveredIndex]
      : null;

  return (
    <div
      className="dnc-root"
      onMouseLeave={() => setHoveredIndex(null)}
      aria-label="Watchlist price distribution chart"
    >
      <div className="dnc-canvas-wrap">
        <Doughnut data={styledChartData} options={options} />

        <div className="dnc-center" aria-live="polite">
          {activeItem ? (
            <>
              <span className="dnc-center-label" title={activeItem.label}>
                {activeItem.label}
              </span>
              <strong className="dnc-center-val">
                {activeItem.share.toFixed(1)}%
              </strong>
              <span className="dnc-center-sub">
                {formatINR(activeItem.value)}
              </span>
            </>
          ) : (
            <>
              <span className="dnc-center-label">Tracked</span>
              <strong className="dnc-center-val">
                {visibleItems.length}{" "}
                <small>{visibleItems.length === 1 ? "Stock" : "Stocks"}</small>
              </strong>
              <span className="dnc-center-sub">
                {topItem ? `Top: ${topItem.label}` : "All hidden"}
              </span>
            </>
          )}
        </div>
      </div>

      {hiddenLabels.size > 0 && (
        <div className="dnc-filter-bar">
          <span className="dnc-filter-note">{hiddenLabels.size} hidden</span>
          <button
            type="button"
            className="dnc-reset-btn"
            onClick={() => setHiddenLabels(new Set())}
          >
            Show all
          </button>
        </div>
      )}

      <div className="dnc-legend" role="group" aria-label="Toggle instruments">
        {items.map((item, idx) => (
          <button
            key={item.label}
            type="button"
            className={`dnc-legend-item ${item.isHidden ? "hidden" : ""} ${
              hoveredIndex === idx ? "active" : ""
            }`}
            aria-pressed={!item.isHidden}
            title={`${item.label}: ${formatINR(item.value)} (${item.share.toFixed(
              1
            )}%)`}
            onClick={() => toggleSlice(item.label)}
            onMouseEnter={() => !item.isHidden && setHoveredIndex(idx)}
            onMouseLeave={() => setHoveredIndex(null)}
          >
            <span
              className="dnc-legend-dot"
              style={{ backgroundColor: item.color }}
              aria-hidden="true"
            />
            <span className="dnc-legend-name">{item.label}</span>
            <span className="dnc-legend-pct">
              {item.isHidden ? "—" : `${item.share.toFixed(1)}%`}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default DoughnutChart;

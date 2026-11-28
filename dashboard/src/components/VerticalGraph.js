import React, { useMemo, useState, useEffect } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { formatINR, round2 } from "../utils/appUtils";
import "../styles/VerticalGraph.css";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
);

const BAR_PALETTE = [
  { bg: "rgba(56, 126, 209, 0.85)", hover: "#2563eb", solid: "#387ed1" }, // Apex Blue
  { bg: "rgba(16, 185, 129, 0.85)", hover: "#059669", solid: "#10b981" }, // Emerald
  { bg: "rgba(245, 158, 11, 0.85)", hover: "#d97706", solid: "#f59e0b" }, // Amber
  { bg: "rgba(99, 102, 241, 0.85)", hover: "#4f46e5", solid: "#6366f1" }, // Indigo
  { bg: "rgba(255, 87, 34, 0.85)", hover: "#ea580c", solid: "#ff5722" }, // Accent Orange
];

const formatCompactINR = (val) => {
  const num = round2(val);
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";

  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return `${sign}₹${Number.isInteger(abs) ? abs : abs.toFixed(0)}`;
};

export function VerticalGraph({ data }) {
  const [hiddenIndices, setHiddenIndices] = useState(() => new Set());

  const labels = useMemo(
    () => (Array.isArray(data?.labels) ? data.labels : []),
    [data]
  );

  const rawDatasets = useMemo(
    () => (Array.isArray(data?.datasets) ? data.datasets : []),
    [data]
  );

  // Reset hidden series if the dataset count changes
  useEffect(() => {
    setHiddenIndices((prev) => {
      if (prev.size === 0) return prev;
      const next = new Set(
        [...prev].filter((idx) => idx >= 0 && idx < rawDatasets.length)
      );
      return next.size === prev.size ? prev : next;
    });
  }, [rawDatasets.length]);

  const seriesMeta = useMemo(
    () =>
      rawDatasets.map((ds, idx) => {
        const palette = BAR_PALETTE[idx % BAR_PALETTE.length];
        const values = Array.isArray(ds?.data)
          ? ds.data.map((v) => round2(v))
          : [];
        const total = round2(values.reduce((sum, v) => sum + v, 0));

        return {
          index: idx,
          label: ds?.label || `Series ${idx + 1}`,
          values,
          total,
          palette,
          isHidden: hiddenIndices.has(idx),
        };
      }),
    [rawDatasets, hiddenIndices]
  );

  const styledChartData = useMemo(
    () => ({
      labels,
      datasets: seriesMeta.map((series) => ({
        label: series.label,
        data: series.values,
        hidden: series.isHidden,
        backgroundColor: series.palette.bg,
        hoverBackgroundColor: series.palette.hover,
        borderColor: series.palette.solid,
        borderWidth: 0,
        borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 0, bottomRight: 0 },
        borderSkipped: "bottom",
        barPercentage: rawDatasets.length > 1 ? 0.78 : 0.62,
        categoryPercentage: 0.72,
        maxBarThickness: 38,
      })),
    }),
    [labels, seriesMeta, rawDatasets.length]
  );

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: 360,
      },
      interaction: {
        mode: "index",
        intersect: false,
      },
      plugins: {
        legend: {
          display: false,
        },
        title: {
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
          boxPadding: 5,
          usePointStyle: true,
          callbacks: {
            label: (ctx) => {
              const value = Number(ctx.parsed?.y || 0);
              const datasetValues = ctx.dataset?.data || [];
              const total = datasetValues.reduce(
                (sum, item) => sum + Math.abs(Number(item || 0)),
                0
              );
              const share =
                total > 0 ? ((Math.abs(value) / total) * 100).toFixed(1) : "0.0";
              return ` ${ctx.dataset.label}: ${formatINR(value)} (${share}%)`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: {
            display: false,
          },
          border: {
            color: "#e2e8f0",
          },
          ticks: {
            color: "#475569",
            maxRotation: 40,
            autoSkip: true,
            font: {
              family: "Inter, -apple-system, BlinkMacSystemFont, sans-serif",
              size: 11,
              weight: "600",
            },
          },
        },
        y: {
          beginAtZero: true,
          border: {
            display: false,
            dash: [4, 4],
          },
          grid: {
            color: "#f1f5f9",
            tickLength: 0,
          },
          ticks: {
            padding: 8,
            color: "#64748b",
            maxTicksLimit: 6,
            font: {
              family: "Inter, -apple-system, BlinkMacSystemFont, sans-serif",
              size: 11,
            },
            callback: (value) => formatCompactINR(value),
          },
        },
      },
    }),
    []
  );

  const toggleSeries = (idx) => {
    setHiddenIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  const hasData = seriesMeta.some((series) => series.values.length > 0);

  if (!hasData) {
    return <p className="vg-empty">No holdings data available to chart</p>;
  }

  const allHidden = hiddenIndices.size >= seriesMeta.length;

  return (
    <div className="vg-root" aria-label="Holdings comparison bar chart">
      <div className="vg-toolbar">
        <div className="vg-legend" role="group" aria-label="Toggle chart series">
          {seriesMeta.map((series) => (
            <button
              key={`${series.label}-${series.index}`}
              type="button"
              className={`vg-pill ${series.isHidden ? "hidden" : ""}`}
              aria-pressed={!series.isHidden}
              title={`${series.label}: ${formatINR(series.total)}`}
              onClick={() => toggleSeries(series.index)}
            >
              <span
                className="vg-pill-dot"
                style={{ backgroundColor: series.palette.solid }}
                aria-hidden="true"
              />
              <span className="vg-pill-label">{series.label}</span>
              <span className="vg-pill-total">
                {formatCompactINR(series.total)}
              </span>
            </button>
          ))}
        </div>

        {hiddenIndices.size > 0 && (
          <button
            type="button"
            className="vg-reset-btn"
            onClick={() => setHiddenIndices(new Set())}
          >
            Show all
          </button>
        )}
      </div>

      {allHidden ? (
        <div className="vg-hidden-state">
          All chart series are hidden. Click a pill above or{" "}
          <button
            type="button"
            className="vg-reset-btn"
            onClick={() => setHiddenIndices(new Set())}
          >
            show all
          </button>
          .
        </div>
      ) : (
        <div className="vg-canvas-wrap">
          <Bar options={options} data={styledChartData} />
        </div>
      )}
    </div>
  );
}

export default VerticalGraph;

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatINR, formatNumber, formatPct, formatShortINR } from "../utils/formatters";

const COLORS = {
  teal: "#147b70",
  tealLight: "#1ca990",
  navy: "#102542",
  grid: "#e2ebf4",
  axis: "#53667e",
};

function YearlyTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0].payload;
  return (
    <div className="dep-tooltip">
      <div className="dep-tooltip-title">
        {item.label} ({item.calendar_year})
      </div>
      <div className="dep-tooltip-row">
        <span>Estimated Value</span>
        <strong>{formatINR(item.estimated_value)}</strong>
      </div>
      {item.year_index > 0 ? (
        <>
          <div className="dep-tooltip-row">
            <span>Yearly Depreciation</span>
            <strong className="dep-loss">
              -{formatINR(item.depreciation)} ({formatPct(item.depreciation_pct)})
            </strong>
          </div>
          <div className="dep-tooltip-row">
            <span>Cumulative Loss</span>
            <strong>{formatPct(item.cumulative_depreciation_pct)}</strong>
          </div>
        </>
      ) : (
        <div className="dep-tooltip-row">
          <span>Baseline</span>
          <strong>Starting value</strong>
        </div>
      )}
    </div>
  );
}

export function YearlyDepreciationChart({ data }) {
  if (!data || data.length === 0) return null;
  return (
    <div className="dep-chart-box">
      <ResponsiveContainer width="100%" height={310}>
        <LineChart data={data} margin={{ top: 12, right: 18, left: 6, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} />
          <XAxis
            dataKey="calendar_year"
            tick={{ fill: COLORS.axis, fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: COLORS.grid }}
          />
          <YAxis
            tickFormatter={formatShortINR}
            tick={{ fill: COLORS.axis, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={66}
          />
          <Tooltip content={<YearlyTooltip />} />
          <Line
            type="monotone"
            dataKey="estimated_value"
            name="Estimated Value"
            stroke={COLORS.tealLight}
            strokeWidth={3}
            dot={{ r: 5, fill: "#fff", stroke: COLORS.teal, strokeWidth: 2.5 }}
            activeDot={{ r: 7, fill: COLORS.teal, stroke: "#fff", strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function MileageTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0].payload;
  return (
    <div className="dep-tooltip">
      <div className="dep-tooltip-title">{formatNumber(item.annual_kms)} km / year</div>
      <div className="dep-tooltip-row">
        <span>Projected Resale Value</span>
        <strong>{formatINR(item.final_estimated_value)}</strong>
      </div>
      <div className="dep-tooltip-row">
        <span>Total Depreciation</span>
        <strong className="dep-loss">
          -{formatINR(item.total_depreciation)} ({formatPct(item.total_depreciation_pct)})
        </strong>
      </div>
      <div className="dep-tooltip-row">
        <span>Diff vs Lowest Mileage</span>
        <strong>
          {item.difference_from_lowest_mileage === 0
            ? "Baseline"
            : formatINR(item.difference_from_lowest_mileage)}
        </strong>
      </div>
    </div>
  );
}

export function MileageImpactChart({ scenarios }) {
  if (!scenarios || scenarios.length === 0) return null;
  const chartData = scenarios.map((item) => ({
    ...item,
    name: `${Math.round(item.annual_kms / 1000)}k km/yr`,
  }));

  return (
    <div className="dep-chart-box">
      <ResponsiveContainer width="100%" height={290}>
        <BarChart data={chartData} margin={{ top: 12, right: 16, left: 6, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fill: COLORS.axis, fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: COLORS.grid }}
          />
          <YAxis
            tickFormatter={formatShortINR}
            tick={{ fill: COLORS.axis, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={66}
          />
          <Tooltip content={<MileageTooltip />} />
          <Bar
            dataKey="final_estimated_value"
            name="Projected Resale Value"
            fill={COLORS.teal}
            radius={[8, 8, 0, 0]}
            maxBarSize={68}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}


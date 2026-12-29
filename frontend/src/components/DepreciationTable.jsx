import { formatINR, formatNumber, formatPct } from "../utils/formatters";

function DepreciationTable({ rows }) {
  if (!rows || rows.length === 0) return null;

  return (
    <div className="dep-table-wrap">
      <table className="dep-table">
        <thead>
          <tr>
            <th>Year</th>
            <th className="num">Est. Mileage</th>
            <th className="num">Estimated Value</th>
            <th className="num">Depreciation</th>
            <th className="num">Depreciation %</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className={row.year_index === 0 ? "is-current" : ""}>
              <td>
                <strong>{row.label}</strong>
                <span className="dep-table-sub">
                  {row.calendar_year} · {row.vehicle_age} yr{row.vehicle_age === 1 ? "" : "s"} old
                </span>
              </td>
              <td className="num">{formatNumber(row.projected_kms)} km</td>
              <td className="num">
                <strong>{formatINR(row.estimated_value)}</strong>
              </td>
              <td className="num dep-loss">
                {row.year_index === 0 ? "—" : formatINR(row.depreciation)}
              </td>
              <td className="num">
                {row.year_index === 0 ? "—" : formatPct(row.depreciation_pct)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default DepreciationTable;

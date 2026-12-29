export function formatINR(value) {
  if (!Number.isFinite(Number(value))) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(Number(value)));
}

export function formatShortINR(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  if (Math.abs(num) >= 10000000) return `₹${(num / 10000000).toFixed(2)}Cr`;
  if (Math.abs(num) >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  if (Math.abs(num) >= 1000) return `₹${(num / 1000).toFixed(0)}k`;
  return `₹${Math.round(num)}`;
}

export function formatNumber(value) {
  if (!Number.isFinite(Number(value))) return "—";
  return new Intl.NumberFormat("en-IN").format(Math.round(Number(value)));
}

export function formatPct(value) {
  if (!Number.isFinite(Number(value))) return "—";
  return `${Number(value).toFixed(1)}%`;
}

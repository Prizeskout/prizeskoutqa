/** A small day-by-day line for a stat tile. Draws only the values it is given. */
export function DashboardV2Sparkline({
  values,
  days,
  label,
  format,
}: {
  values: number[];
  days: string[];
  label: string;
  format: (value: number) => string;
}) {
  if (values.length < 2) return null;
  const width = 120, height = 30, pad = 2;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const x = (index: number) => pad + (index / (values.length - 1)) * (width - pad * 2);
  const y = (value: number) => height - pad - ((value - min) / span) * (height - pad * 2);
  const line = values.map((value, index) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
  const area = `${x(0).toFixed(1)},${height} ${line} ${x(values.length - 1).toFixed(1)},${height}`;
  const peak = values.indexOf(max);
  const last = values.length - 1;
  const describe = `${label} by day, ${days[0]} to ${days[last]}: lowest ${format(min)}, highest ${format(max)} on ${days[peak]}, latest ${format(values[last]!)}.`;
  return (
    <svg className="ps-v2-sparkline" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={describe}>
      <title>{describe}</title>
      <polygon points={area} />
      <polyline points={line} />
      <circle cx={x(last)} cy={y(values[last]!)} r="2.2" />
    </svg>
  );
}

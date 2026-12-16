/** Tiny hand-rolled SVG charts (no chart library). All values are demo data. */
export function Sparkline({ data, label }: { data: number[]; label: string }) {
  const w = 120, h = 36, pad = 3;
  const max = Math.max(...data), min = Math.min(...data);
  const span = Math.max(max - min, 1);
  const pts = data.map((v, i) => [pad + (i / (data.length - 1)) * (w - pad * 2), h - pad - ((v - min) / span) * (h - pad * 2)]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0]},${h} L${pts[0][0]},${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-9 w-full" role="img" aria-label={label} preserveAspectRatio="none">
      <path d={area} fill="rgba(96,165,250,.12)" />
      <path d={line} fill="none" stroke="#60a5fa" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.4" fill="#60a5fa" />
    </svg>
  );
}

export function Meter({ value, label }: { value: number; label: string }) {
  const bars = 20;
  const on = Math.round((value / 100) * bars);
  return (
    <svg viewBox="0 0 100 10" className="h-2.5 w-full" role="img" aria-label={label} preserveAspectRatio="none">
      {Array.from({ length: bars }, (_, i) => (
        <rect key={i} x={i * 5 + 0.5} y="0" width="3.6" height="10" rx="1" fill={i < on ? "#60a5fa" : "#1a2232"} />
      ))}
    </svg>
  );
}

// Server-safe SVG/CSS charts (no chart library). Colors come from existing tokens.
export const C = { blue: "#4f8fe8", green: "#2fbf71", red: "#e5484d", amber: "#f5a524", violet: "#8e6bd8", teal: "#1fb5a8" };

export function Kpi({ label, value, hint, color, spark }: { label: string; value: string | number; hint?: string; color?: string; spark?: number[] }) {
  return (
    <div className="brut-card relative overflow-hidden p-3">
      <div className="font-mono text-[11px] uppercase text-muted">{label}</div>
      <div className="text-3xl font-bold leading-tight" style={color ? { color: `color-mix(in srgb, ${color} 62%, var(--ink))` } : undefined}>{value}</div>
      {hint && <div className="text-xs text-muted">{hint}</div>}
      {spark && spark.length > 1 && <Spark data={spark} color={color ?? C.blue} />}
    </div>
  );
}

export function Spark({ data, color }: { data: number[]; color: string }) {
  const w = 100, h = 24, max = Math.max(1, ...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - 2 - (v / max) * (h - 4)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="absolute bottom-1 right-2 h-6 w-24 opacity-80" preserveAspectRatio="none" aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Two-series weekly line/area chart with axis labels. */
export function Trend({ data }: { data: { k: string; created: number; completed: number }[] }) {
  const W = 560, H = 190, L = 28, B = 22, T = 8, R = 8;
  const max = Math.max(4, ...data.flatMap((d) => [d.created, d.completed]));
  const x = (i: number) => L + (i / Math.max(1, data.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const line = (key: "created" | "completed") => data.map((d, i) => `${x(i)},${y(d[key])}`).join(" ");
  const area = `${x(0)},${y(0)} ${line("completed")} ${x(data.length - 1)},${y(0)}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Created versus completed tasks per week">
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} stroke="currentColor" strokeOpacity={0.15} />
          <text x={L - 4} y={y(max * f) + 4} textAnchor="end" fontSize={10} fill="currentColor" opacity={0.6}>{Math.round(max * f)}</text>
        </g>
      ))}
      <polygon points={area} fill={C.green} opacity={0.18} />
      <polyline points={line("created")} fill="none" stroke={C.blue} strokeWidth={2.5} strokeDasharray="5 4" />
      <polyline points={line("completed")} fill="none" stroke={C.green} strokeWidth={3} />
      {data.map((d, i) => (
        <g key={d.k}>
          <circle cx={x(i)} cy={y(d.completed)} r={3} fill={C.green} />
          {i % 2 === 0 && <text x={x(i)} y={H - 6} textAnchor="middle" fontSize={10} fill="currentColor" opacity={0.7}>{d.k}</text>}
        </g>
      ))}
    </svg>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-3 text-xs">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1">
          <span className="inline-block h-2.5 w-4" style={{ background: i.dashed ? `repeating-linear-gradient(90deg, ${i.color} 0 4px, transparent 4px 7px)` : i.color }} />{i.label}
        </span>
      ))}
    </div>
  );
}

export function Donut({ data, center, unit = "open" }: { data: { label: string; value: number; color: string }[]; center: string; unit?: string }) {
  const total = data.reduce((a, d) => a + d.value, 0) || 1;
  const r = 42, circ = 2 * Math.PI * r;
  const segs = data.filter((d) => d.value > 0).map((d, i, arr) => ({ ...d, len: (d.value / total) * circ, off: arr.slice(0, i).reduce((a, x) => a + (x.value / total) * circ, 0) }));
  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg viewBox="0 0 120 120" className="size-36 shrink-0" role="img" aria-label="Open tasks by section">
        <circle cx={60} cy={60} r={r} fill="none" stroke="currentColor" strokeOpacity={0.1} strokeWidth={16} />
        {segs.map((d) => <circle key={d.label} cx={60} cy={60} r={r} fill="none" stroke={d.color} strokeWidth={16} strokeDasharray={`${d.len} ${circ - d.len}`} strokeDashoffset={-d.off} transform="rotate(-90 60 60)" />)}
        <text x={60} y={58} textAnchor="middle" fontSize={20} fontWeight={700} fill="currentColor">{center}</text>
        <text x={60} y={74} textAnchor="middle" fontSize={9} fill="currentColor" opacity={0.6}>{unit}</text>
      </svg>
      <ul className="grid min-w-0 flex-1 gap-1 text-xs">
        {data.map((d) => (
          <li key={d.label} className="flex items-center gap-2"><span className="size-3 shrink-0 border border-ink" style={{ background: d.color }} /><span className="min-w-0 flex-1 truncate">{d.label}</span><b className="font-mono">{d.value}</b></li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal stacked bars (e.g. open vs overdue per person). */
export function StackBars({ rows, a, b, aLabel, bLabel }: { rows: { label: string; a: number; b: number }[]; a: string; b: string; aLabel: string; bLabel: string }) {
  const max = Math.max(1, ...rows.map((r) => r.a + r.b));
  return (
    <div className="grid gap-2">
      <Legend items={[{ label: aLabel, color: a }, { label: bLabel, color: b }]} />
      <ul className="grid gap-1.5">
        {rows.length === 0 && <li className="font-mono text-sm text-muted">No data.</li>}
        {rows.map((r) => (
          <li key={r.label} className="grid grid-cols-[7rem_1fr_2.5rem] items-center gap-2 text-sm">
            <span className="truncate font-bold" title={r.label}>{r.label}</span>
            <span className="flex h-4 bg-ink/10">
              <span style={{ width: `${(r.a / max) * 100}%`, background: a }} />
              <span style={{ width: `${(r.b / max) * 100}%`, background: b }} />
            </span>
            <span className="text-right font-mono text-xs">{r.a + r.b}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Overdue age as a heat strip: darker = older. */
export function HeatStrip({ cells }: { cells: { label: string; n: number }[] }) {
  const max = Math.max(1, ...cells.map((c) => c.n));
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {cells.map((c, i) => (
        <div key={c.label} className="border-2 border-ink p-2 text-center text-[#111]" style={{ background: `rgba(229,72,77,${c.n ? 0.15 + 0.7 * (c.n / max) : 0.05})` }}>
          <div className="text-xl font-bold" style={{ color: i === 3 && c.n ? "#7a0d12" : undefined }}>{c.n}</div>
          <div className="font-mono text-[10px]">{c.label}</div>
        </div>
      ))}
    </div>
  );
}

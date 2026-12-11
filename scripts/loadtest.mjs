// Usage: node scripts/loadtest.mjs <base> <cookieFile> <concurrency> <seconds> path1 path2 ...
import { readFileSync } from "node:fs";
const [base, cookieFile, conc, secs, ...paths] = process.argv.slice(2);
const cookie = readFileSync(cookieFile, "utf8").split("\n").filter((l) => l && !l.startsWith("# ") ).map((l) => l.replace(/^#HttpOnly_/, "").split("\t")).filter((p) => p.length >= 7).map((p) => `${p[5]}=${p[6]}`).join("; ");
const stats = new Map(paths.map((p) => [p, { ms: [], err: 0, bytes: 0 }]));
const end = Date.now() + Number(secs) * 1000;
let n = 0;
async function worker() {
  while (Date.now() < end) {
    const p = paths[n++ % paths.length];
    const t = performance.now();
    try {
      const r = await fetch(base + p, { headers: { cookie }, redirect: "manual" });
      const body = await r.text();
      const s = stats.get(p);
      s.bytes += body.length;
      if (r.status !== 200) s.err++;
      s.ms.push(performance.now() - t);
    } catch { stats.get(p).err++; }
  }
}
await Promise.all(Array.from({ length: Number(conc) }, worker));
const pct = (a, x) => a.length ? a.sort((m, n2) => m - n2)[Math.min(a.length - 1, Math.floor(a.length * x))] : 0;
let total = 0, errs = 0;
const rows = [...stats].map(([p, s]) => { total += s.ms.length; errs += s.err; return { path: p.slice(0, 48), n: s.ms.length, err: s.err, p50: Math.round(pct(s.ms, 0.5)), p95: Math.round(pct(s.ms, 0.95)), max: Math.round(Math.max(0, ...s.ms)), kb: Math.round(s.bytes / Math.max(1, s.ms.length) / 1024) }; });
console.table(rows);
console.log(`requests=${total} errors=${errs} rps=${(total / Number(secs)).toFixed(1)}`);

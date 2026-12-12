import { and, asc, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { commercialDaily } from "@/db/schema";

export type DayRow = { day: string; net: number | null; conv: number | null; spend: number | null; base: number | null; adds: number | null; churn: number | null; gm0: number | null };
export type Range = "mtd" | "qtd" | "ytd";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

/** Accepts the dashboard history format {start, net[], conv[], spend[], base[], adds[], churn[], gm0[]} (arrays aligned by day from `start`)
 *  or {days: [{day, net, ...}]}. Returns clean rows; throws on anything unusable. */
export function parseCommercial(input: unknown): DayRow[] {
  if (!input || typeof input !== "object") throw new Error("Expected a JSON object");
  const o = input as Record<string, unknown>;
  if (Array.isArray(o.days)) {
    return o.days.slice(0, 5000).map((r) => {
      const x = r as Record<string, unknown>;
      if (typeof x.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x.day)) throw new Error("Each day needs a day like 2026-12-06");
      return { day: x.day, net: num(x.net), conv: num(x.conv), spend: num(x.spend), base: num(x.base), adds: num(x.adds), churn: num(x.churn), gm0: num(x.gm0) };
    });
  }
  if (typeof o.start !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.start) || !Array.isArray(o.net)) throw new Error("Expected {start, net[], ...} or {days: [...]}");
  const n = o.net.length;
  if (n > 5000) throw new Error("Too many days");
  const arr = (k: string) => (Array.isArray(o[k]) ? (o[k] as unknown[]) : []);
  const [conv, spend, base, adds, churn, gm0] = ["conv", "spend", "base", "adds", "churn", "gm0"].map(arr);
  return Array.from({ length: n }, (_, i) => ({
    day: addDays(o.start as string, i), net: num(o.net && (o.net as unknown[])[i]), conv: num(conv[i]), spend: num(spend[i]),
    base: num(base[i]), adds: num(adds[i]), churn: num(churn[i]), gm0: num(gm0[i]),
  }));
}

export async function saveCommercial(rows: DayRow[]) {
  for (let i = 0; i < rows.length; i += 400) {
    const chunk = rows.slice(i, i + 400);
    await db.insert(commercialDaily).values(chunk.map((r) => ({ ...r, updatedAt: new Date() })))
      .onConflictDoUpdate({
        target: commercialDaily.day,
        set: {
          net: sql`excluded.net`, conv: sql`excluded.conv`, spend: sql`excluded.spend`, base: sql`excluded.base`,
          adds: sql`excluded.adds`, churn: sql`excluded.churn`, gm0: sql`excluded.gm0`, updatedAt: new Date(),
        },
      });
  }
  return rows.length;
}

export async function loadCommercial(from: string, to: string): Promise<DayRow[]> {
  const r = await db.select().from(commercialDaily).where(and(gte(commercialDaily.day, from), lte(commercialDaily.day, to))).orderBy(asc(commercialDaily.day));
  return r.map(({ updatedAt: _u, ...x }) => { void _u; return x; });
}

export async function latestCommercialDay(year?: number): Promise<string | null> {
  const q = db.select({ d: sql<string | null>`max(${commercialDaily.day}) filter (where ${commercialDaily.net} is not null)` }).from(commercialDaily);
  const [r] = await (year ? q.where(and(gte(commercialDaily.day, `${year}-01-01`), lte(commercialDaily.day, `${year}-12-31`))) : q);
  return r?.d ?? null;
}

export type Totals = { net: number; conv: number; spend: number; gm0: number; gm0Pct: number | null; base: number | null; adds: number; churn: number | null; avgSpend: number | null; days: number };

export function totals(rows: DayRow[]): Totals {
  const live = rows.filter((r) => r.net != null);
  const sum = (f: (r: DayRow) => number | null) => live.reduce((s, r) => s + (f(r) ?? 0), 0);
  const net = sum((r) => r.net);
  const gm0 = sum((r) => (r.gm0 != null ? r.gm0 : (r.net ?? 0) - (r.spend ?? 0)));
  const spendDays = live.filter((r) => r.spend != null);
  const churnDays = live.filter((r) => r.churn != null);
  const baseDay = [...live].reverse().find((r) => r.base != null);
  const spend = sum((r) => r.spend);
  return {
    net, conv: sum((r) => r.conv), spend, gm0, gm0Pct: net ? gm0 / net : null, base: baseDay?.base ?? null, adds: sum((r) => r.adds),
    churn: churnDays.length ? churnDays.reduce((s, r) => s + (r.churn ?? 0), 0) / churnDays.length : null,
    avgSpend: spendDays.length ? spend / spendDays.length : null, days: live.length,
  };
}

export function rangeBounds(range: Range, end: string): { start: string; end: string } {
  const [y, m] = end.split("-").map(Number);
  const startMonth = range === "ytd" ? 1 : range === "qtd" ? Math.floor((m - 1) / 3) * 3 + 1 : m;
  return { start: `${y}-${String(startMonth).padStart(2, "0")}-01`, end };
}
export const shiftYear = (day: string, by = -1) => { const [y, m, d] = day.split("-").map(Number); const t = new Date(Date.UTC(y + by, m - 1, d)); if (t.getUTCMonth() !== m - 1) t.setUTCDate(0); return iso(t); };

export type MonthPoint = { month: number; label: string; net: number | null; gm0: number | null; gm0Pct: number | null; spend: number | null; partial: boolean; prevNet: number | null; prevGm0: number | null };

export function monthly(rows: DayRow[], prevRows: DayRow[], year: number, end: string): MonthPoint[] {
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const [ey, em, ed] = end.split("-").map(Number);
  return names.map((label, i) => {
    const m = i + 1;
    const pick = (rs: DayRow[], y: number) => rs.filter((r) => r.net != null && r.day.startsWith(`${y}-${String(m).padStart(2, "0")}`));
    const cur = pick(rows, year);
    const t = cur.length ? totals(cur) : null;
    const prev = pick(prevRows, year - 1);
    const pt = prev.length ? totals(prev) : null;
    const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
    return {
      month: m, label, net: t?.net ?? null, gm0: t?.gm0 ?? null, gm0Pct: t?.gm0Pct ?? null, spend: t?.spend ?? null,
      partial: year === ey && m === em && ed < lastDay, prevNet: pt?.net ?? null, prevGm0: pt?.gm0 ?? null,
    };
  });
}

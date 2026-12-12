import { redirect } from "next/navigation";
import { currentBoard } from "@/lib/boards";
import { requireUser } from "@/lib/session";
import { CommercialDashboard } from "@/components/commercial-dashboard";
import { latestCommercialDay, loadCommercial, monthly, rangeBounds, shiftYear, totals, type Range } from "@/lib/commercial";

export const dynamic = "force-dynamic";

export default async function CommercialPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const me = await requireUser();
  if ((me as { role?: string }).role !== "admin") redirect("/board");
  const sp = await searchParams;
  const range: Range = sp.range === "qtd" || sp.range === "ytd" ? sp.range : "mtd";
  const boardYear = (await currentBoard()).year;
  const latest = await latestCommercialDay(boardYear);
  const ingestReady = (process.env.COMMERCIAL_INGEST_TOKEN?.length ?? 0) >= 20;
  const empty = { net: 0, conv: 0, spend: 0, gm0: 0, gm0Pct: null, base: null, adds: 0, churn: null, avgSpend: null, days: 0 };
  if (!latest) {
    return <CommercialDashboard range={range} totals={empty} prev={null} months={monthly([], [], boardYear, `${boardYear}-01-01`)} startDay="-" endDay={`no data for ${boardYear} yet`} year={boardYear} isAdmin ingestReady={ingestReady} />;
  }
  const { start, end } = rangeBounds(range, latest);
  const year = Number(end.slice(0, 4));
  const [rows, prevRows] = await Promise.all([loadCommercial(`${year}-01-01`, end), loadCommercial(`${year - 1}-01-01`, `${year - 1}-12-31`)]);
  const inRange = rows.filter((r) => r.day >= start && r.day <= end);
  const ps = shiftYear(start), pe = shiftYear(end);
  const prevInRange = prevRows.filter((r) => r.day >= ps && r.day <= pe);
  return (
    <CommercialDashboard
      range={range} totals={totals(inRange)} prev={prevInRange.some((r) => r.net != null) ? totals(prevInRange) : null}
      months={monthly(rows, prevRows, year, end)} startDay={start} endDay={end} year={year} isAdmin ingestReady={ingestReady}
    />
  );
}

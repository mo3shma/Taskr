export {};
/* Year simulation through the real library (src/lib/sim.ts) and real automation engine. LOCAL Postgres only.
   Run: DATABASE_URL=postgres://postgres@localhost:5433/<db> npx tsx scripts/yearsim.ts   (needs a stub node_modules/server-only) */
const url = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error("Refusing to run: DATABASE_URL must be local");

async function main() {
  const { db } = await import("@/db");
  const { automations } = await import("@/db/schema");
  const { eq } = await import("drizzle-orm");
  const { installTemplates } = await import("@/lib/automations/templates");
  const { selfTest } = await import("@/lib/automations/selftest");
  const { SIM_DAYS, simRoadmap, simulateDays } = await import("@/lib/sim");
  const { loadInsights } = await import("@/lib/insights-data");
  const { loadRoadmap } = await import("@/lib/roadmap");
  const { workspaceSnapshot } = await import("@/lib/ai-context");
  await installTemplates();
  const [a] = await db.select().from(automations);
  const st = await selfTest(a);
  console.log("self-test:", st.ok ? "PASSED" : "FAILED");
  await db.update(automations).set({ enabled: true, verifiedAt: new Date() }).where(eq(automations.id, a.id));
  const t0 = performance.now();
  const tot: Record<string, number> = {};
  for (let d = 0; d < SIM_DAYS; d += 10) {
    const s = performance.now();
    const r = await simulateDays(d, Math.min(SIM_DAYS, d + 10));
    for (const [k, v] of Object.entries(r)) tot[k] = (tot[k] ?? 0) + v;
    if (d % 60 === 0) console.log(`day ${d}: chunk ${Math.round(performance.now() - s)}ms`, JSON.stringify(tot));
  }
  await simRoadmap();
  console.log("sim total", Math.round((performance.now() - t0) / 1000) + "s", JSON.stringify(tot));
  const time = async <R,>(k: string, f: () => Promise<R>) => { const s = performance.now(); await f(); console.log(k, Math.round(performance.now() - s) + "ms"); };
  await time("loadInsights", async () => loadInsights((await (await import("../src/lib/boards")).listBoards())[0].id));
  await time("loadRoadmap", async () => loadRoadmap(new Date().getUTCFullYear(), null, (await (await import("../src/lib/boards")).listBoards())[0].id));
  await time("workspaceSnapshot", async () => workspaceSnapshot((await (await import("../src/lib/boards")).listBoards())[0].id));
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });

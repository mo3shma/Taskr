import { currentBoardId } from "@/lib/boards";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, automations, tasks } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import { describeTrigger, type Trigger } from "@/lib/automations/types";
import { DryRun, RunNow, SelfTest } from "@/components/automation-tools";
import { deleteAutomation, installStarters, runScheduledNow, runSelfTest, setEmailEnabled, testAutomation, toggleAutomation } from "./actions";

export default async function AutomationsPage() {
  await requireAdmin();
  const boardId = await currentBoardId();
  const [list, recent, [mail]] = await Promise.all([
    db.select().from(automations).where(eq(automations.boardId, boardId)).orderBy(desc(automations.enabled), automations.name),
    db.select({ id: tasks.id, title: tasks.title }).from(tasks).where(eq(tasks.boardId, boardId)).orderBy(desc(tasks.createdAt)).limit(25),
    db.select().from(appSettings).where(eq(appSettings.key, "email_enabled")),
  ]);
  const keys = !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;
  return (
    <div className="grid max-w-3xl gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Automations</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/automations/new" className="brut-btn">New automation</Link>
          <Link href="/automations/runs" className="brut-flat flex min-h-10 items-center px-3 text-sm font-semibold">Run log</Link>
        </div>
      </div>
      <p className="text-sm text-muted">When something happens to a task, Taskr can change it, notify people, or call other tools. Overdue and due-soon checks run once a day.</p>

      <ul className="grid gap-3">
        {list.map((a) => (
          <li key={a.id} className="brut-card grid gap-2 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{a.name}</span>
                  {a.enabled && a.verifiedAt ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white"><span className="size-2 animate-pulse rounded-full bg-white" />LIVE</span>
                  ) : a.enabled ? (
                    <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-black">ON · NOT VERIFIED</span>
                  ) : (
                    <span className="rounded-full bg-zinc-500 px-2.5 py-0.5 text-xs font-bold text-white">OFF</span>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  {a.enabled && a.verifiedAt ? `Self-test passed ${a.verifiedAt.toISOString().slice(0, 16).replace("T", " ")} UTC. ` : a.enabled ? "Run the self-test to confirm it works. " : a.verifyNote?.includes("✗") || a.verifyNote?.includes("Error") ? "Last self-test FAILED, so it stayed off. " : "Turning it on runs a self-test first. "}
                  {a.lastRunAt ? `Last fired ${a.lastRunAt.toISOString().slice(0, 16).replace("T", " ")} UTC.` : "Has not fired on a real task yet."}
                </div>
                <div className="font-mono text-xs text-muted">When: {describeTrigger(a.trigger as Trigger)}</div>
                {a.description && <p className="mt-1 text-sm">{a.description}</p>}
                <div className="mt-1 text-xs text-muted">{a.runCount} runs{a.lastRunAt ? ` · last ${a.lastRunAt.toISOString().slice(0, 16).replace("T", " ")} UTC` : ""}</div>
              </div>
              <form action={toggleAutomation}>
                <input type="hidden" name="id" value={a.id} />
                <button className={`min-h-9 border-2 border-ink px-3 text-sm font-bold ${a.enabled ? "bg-accent text-[#111]" : "bg-card"}`}>{a.enabled ? "Turn off" : "Test & turn on"}</button>
              </form>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/automations/${a.id}`} className="brut-flat flex min-h-9 items-center px-3 text-sm font-semibold">Edit</Link>
              <Link href={`/automations/runs?id=${a.id}`} className="brut-flat flex min-h-9 items-center px-3 text-sm font-semibold">Runs</Link>
              <form action={deleteAutomation}>
                <input type="hidden" name="id" value={a.id} />
                <button className="brut-flat min-h-9 px-3 text-sm font-semibold">Delete</button>
              </form>
            </div>
            <SelfTest id={a.id} run={runSelfTest} label="Run self-test now" />
            <DryRun id={a.id} tasks={recent} test={testAutomation} />
          </li>
        ))}
        {list.length === 0 && <li className="brut-card p-4 text-sm">No automations yet. Restore the UAT rule below, or create your own.</li>}
      </ul>

      <section className="brut-card grid gap-2 p-4">
        <h2 className="text-lg font-bold">Defaults</h2>
        <p className="text-sm text-muted">Brings back the Completed → UAT rule if it was deleted. Existing ones are not touched.</p>
        <form action={installStarters}><button className="brut-btn">Restore the UAT rule</button></form>
        <RunNow run={runScheduledNow} />
      </section>

      <section className="brut-card grid gap-2 p-4">
        <h2 className="text-lg font-bold">Email</h2>
        <p className="text-sm text-muted">Provider keys (RESEND_API_KEY, EMAIL_FROM): <b>{keys ? "set" : "not set"}</b>. Email actions send nothing until you switch this on.</p>
        <form action={setEmailEnabled} className="flex items-center gap-2">
          <input type="hidden" name="on" value={mail?.value === "1" ? "0" : "1"} />
          <button className="brut-flat min-h-9 px-3 text-sm font-semibold">{mail?.value === "1" ? "Email is ON, turn off" : "Email is OFF, turn on"}</button>
        </form>
      </section>
    </div>
  );
}

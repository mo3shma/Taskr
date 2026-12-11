import { requireUser } from "@/lib/session";
import { aiEnabled } from "@/lib/ai";
import { AiPanel } from "@/components/ai-panel";
import { InsightsDashboard } from "@/components/insights-dashboard";
import { loadInsights } from "@/lib/insights-data";
import { loadStats } from "@/lib/stats-data";
import { withNone } from "@/lib/tasks";
import { getSections } from "@/lib/sections";
import { loadAiRead } from "@/lib/ai-cache";
import { currentBoardId } from "@/lib/boards";
import { aiRead, askQuestion } from "./actions";

export default async function InsightsPage() {
  await requireUser();
  const boardId = await currentBoardId();
  const columns = withNone(await getSections(boardId));
  const [ins, data, cached] = await Promise.all([loadInsights(boardId), loadStats(boardId, { days: 84, sections: [] }), loadAiRead(boardId)]);
  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-bold">Insights</h1>
        <p className="text-xs text-muted">Live numbers from your tasks (top-level tasks only). Tap anything to see the tasks behind it. The AI read uses titles, names and counts, never descriptions.</p>
      </div>
      <InsightsDashboard data={data} ins={ins} columns={columns} ai={<AiPanel enabled={aiEnabled()} read={aiRead} ask={askQuestion} initial={cached?.read} initialAt={cached?.at} />} />
    </div>
  );
}

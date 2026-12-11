import { requireUser } from "@/lib/session";
import { aiEnabled } from "@/lib/ai";
import { AiPanel } from "@/components/ai-panel";
import { askQuestion, riskFlags, weeklySummary } from "./actions";

export default async function InsightsPage() {
  await requireUser();
  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="text-3xl font-bold">AI insights</h1>
      <p className="text-sm text-muted">Reads task titles, dates, sections and assignees (not descriptions) and answers from that data only.</p>
      <AiPanel enabled={aiEnabled()} weekly={weeklySummary} risks={riskFlags} ask={askQuestion} />
    </div>
  );
}

import { currentBoardId } from "@/lib/boards";
import { requireUser } from "@/lib/session";
import { withNone } from "@/lib/tasks";
import { getSections } from "@/lib/sections";
import { loadStats } from "@/lib/stats-data";
import { StatsDashboard } from "@/components/stats-dashboard";

export default async function StatsPage() {
  await requireUser();
  const boardId = await currentBoardId();
  const [columns, initial] = await Promise.all([getSections(boardId).then(withNone), loadStats(boardId, { days: 90, sections: [] })]);
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-bold">Stats</h1>
      <StatsDashboard initial={initial} columns={columns} />
    </div>
  );
}

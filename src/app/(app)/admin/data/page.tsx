import { requireAdmin } from "@/lib/session";
import { SIM_DAYS } from "@/lib/sim";
import { DataTools } from "@/components/data-tools";
import { simChunk, wipeAllTasks, wipeSim } from "./actions";

export const maxDuration = 60;

export default async function DataPage() {
  await requireAdmin();
  return (
    <div className="grid max-w-3xl gap-4">
      <h1 className="text-2xl font-bold">Data tools</h1>
      <DataTools wipe={wipeAllTasks} sim={simChunk} wipeSim={wipeSim} days={SIM_DAYS} />
    </div>
  );
}

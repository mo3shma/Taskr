import { NewTaskView } from "@/components/new-task-view";
import { TaskModal } from "@/components/task-modal";

export default async function InterceptedNewTask({ searchParams }: { searchParams: Promise<{ section?: string; title?: string }> }) {
  const sp = await searchParams;
  return (
    <TaskModal>
      <NewTaskView section={sp.section} title={sp.title} />
    </TaskModal>
  );
}

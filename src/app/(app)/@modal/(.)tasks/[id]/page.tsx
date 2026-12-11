import { TaskModal } from "@/components/task-modal";
import { TaskView } from "@/components/task-view";

export default async function InterceptedTask({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <TaskModal key={id}>
      <TaskView id={id} inModal />
    </TaskModal>
  );
}

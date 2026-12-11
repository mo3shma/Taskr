import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TaskView } from "@/components/task-view";

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="mx-auto grid max-w-[56rem] gap-4">
      <Link href="/board" className="inline-flex w-fit items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Board</Link>
      <TaskView id={id} />
    </div>
  );
}

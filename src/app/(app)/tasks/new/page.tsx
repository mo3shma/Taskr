import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { NewTaskView } from "@/components/new-task-view";

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<{ section?: string; title?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="mx-auto grid max-w-[56rem] gap-4">
      <Link href="/board" className="inline-flex w-fit items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Board</Link>
      <NewTaskView section={sp.section} title={sp.title} />
    </div>
  );
}

import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { automations, taskOptions, user } from "@/db/schema";
import { AutomationBuilder } from "@/components/automation-builder";
import { requireAdmin } from "@/lib/session";
import { getSections } from "@/lib/sections";
import { currentBoardId } from "@/lib/boards";
import type { Action, Conditions, Trigger } from "@/lib/automations/types";
import { saveAutomation } from "../actions";

export default async function EditAutomation({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const isNew = id === "new";
  const [a] = isNew || !/^[0-9a-f-]{36}$/i.test(id) ? [] : await db.select().from(automations).where(eq(automations.id, id));
  if (!isNew && !a) notFound();
  const [users, opts] = await Promise.all([db.select({ id: user.id, name: user.name }).from(user).orderBy(user.name), db.select().from(taskOptions)]);
  const optionNames: Record<string, string[]> = {};
  for (const o of opts) (optionNames[o.kind] ??= []).push(o.name);
  return (
    <div className="grid gap-3">
      <h1 className="text-2xl font-bold">{isNew ? "New automation" : "Edit automation"}</h1>
      <AutomationBuilder
        save={saveAutomation}
        users={users.map((u) => ({ value: u.id, label: u.name }))}
        sections={(await getSections(await currentBoardId())).map((s) => ({ value: s.value, label: s.label }))}
        optionNames={optionNames}
        initial={a && { id: a.id, name: a.name, description: a.description, trigger: a.trigger as Trigger, conditions: a.conditions as Conditions, actions: a.actions as Action[] }}
      />
    </div>
  );
}

import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/** Move all task links from an imported placeholder (ph_*) to another user and delete the placeholder. */
export async function mergePlaceholder(fromId: string, toId: string) {
  if (!fromId.startsWith("ph_") || fromId === toId) throw new Error("Only imported placeholder members can be merged");
  await db.execute(sql`delete from task_assignees a using task_assignees b where a.user_id = ${fromId} and b.user_id = ${toId} and b.task_id = a.task_id`);
  await db.execute(sql`update task_assignees set user_id = ${toId} where user_id = ${fromId}`);
  await db.execute(sql`update tasks set created_by = ${toId} where created_by = ${fromId}`);
  await db.execute(sql`delete from "user" where id = ${fromId}`);
}

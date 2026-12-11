/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  attachments, placeholderClaims, projects, taskAssignees, taskOptionLinks, taskOptions, tasks, user,
} from "@/db/schema";

const NOTION = process.env.NOTION_API_BASE || "https://api.notion.com/v1";
const VERSION = "2025-09-03";
// Notion "Tasks" data source (set NOTION_TASKS_DATA_SOURCE_ID to override).
const DEFAULT_DS = "32d70dd1-b30e-800d-bf28-000bdd746ace";

type Page = { id: string; created_time: string; last_edited_time: string; properties: Record<string, any> };

export async function nf<T>(path: string, init?: RequestInit): Promise<T> {
  const token = process.env.NOTION_TOKEN;
  if (!token) throw new Error("NOTION_TOKEN is not set");
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${NOTION}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, "Notion-Version": VERSION, "content-type": "application/json" },
      signal: AbortSignal.timeout(25000),
    });
    if (res.status === 429) { await new Promise((r) => setTimeout(r, 1000 * (attempt + 1))); continue; }
    if (!res.ok) throw new Error(`Notion API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json() as Promise<T>;
  }
  throw new Error("Notion API rate limited");
}

export const importConfigured = () => !!process.env.NOTION_TOKEN;

const plain = (rt: any[] | undefined) => (rt ?? []).map((t) => t.plain_text ?? "").join("");
const names = (p: any) => ((p?.multi_select as any[]) ?? []).map((o) => String(o.name).trim()).filter(Boolean);
const SECTION: Record<string, string> = {
  "sprint backlog": "sprint_backlog", "product backlog": "product_backlog", "tech issues": "tech_issues", uat: "uat",
  "closed - weekly meeting only": "closed_weekly_meeting", hold: "hold", "in progress": "in_progress", done: "done",
};

export type ImportResult = { linksAdded: number; tasks: number; skippedExisting: number; subtasks: number; people: number; placeholders: number; projects: number; options: number };

export async function importFromNotion(adminId: string): Promise<ImportResult> {
  const ds = process.env.NOTION_TASKS_DATA_SOURCE_ID || DEFAULT_DS;
  const batch = `notion-${new Date().toISOString().slice(0, 10)}`;

  // 1. Fetch every page
  const pages: Page[] = [];
  let cursor: string | undefined;
  do {
    const r = await nf<{ results: Page[]; has_more: boolean; next_cursor: string | null }>(`/data_sources/${ds}/query`, {
      method: "POST",
      body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }),
    });
    pages.push(...r.results);
    cursor = r.has_more ? (r.next_cursor ?? undefined) : undefined;
  } while (cursor);

  // 2. People: match by email, otherwise create a placeholder member (claimed on first sign-in)
  const notionPeople = new Map<string, { name: string; email: string | null }>();
  for (const pg of pages) {
    for (const key of ["Assignee", "collabritives "]) {
      for (const u of (pg.properties[key]?.people as any[]) ?? []) {
        if (u.object === "user" && u.type !== "bot") notionPeople.set(u.id, { name: u.name ?? "Unknown", email: u.person?.email?.toLowerCase() ?? null });
      }
    }
  }
  const existing = await db.select({ id: user.id, email: user.email }).from(user);
  const byEmail = new Map(existing.map((e) => [e.email.toLowerCase(), e.id]));
  const personMap = new Map<string, string>();
  let placeholders = 0;
  for (const [nid, p] of notionPeople) {
    const hit = p.email ? byEmail.get(p.email) : undefined;
    if (hit) { personMap.set(nid, hit); continue; }
    const id = `ph_${nid.replace(/-/g, "")}`;
    await db.insert(user).values({ id, name: p.name, email: `${id}@placeholder.invalid`, emailVerified: false, role: "member" }).onConflictDoNothing();
    await db.insert(placeholderClaims).values({ userId: id, realEmail: p.email, notionUserId: nid }).onConflictDoNothing();
    personMap.set(nid, id);
    placeholders++;
  }

  // 3. Projects (relation ids -> titles)
  const projectNotionIds = new Set<string>();
  for (const pg of pages) for (const r of pg.properties["Project"]?.relation ?? []) projectNotionIds.add(r.id);
  const projectMap = new Map<string, string>();
  for (const pid of projectNotionIds) {
    const page = await nf<Page>(`/pages/${pid}`);
    const title = plain(Object.values(page.properties).find((x: any) => x.type === "title")?.["title"]) || "Untitled project";
    const [found] = await db.select({ id: projects.id }).from(projects).where(eq(projects.name, title)).limit(1);
    if (found) projectMap.set(pid, found.id);
    else {
      const [row] = await db.insert(projects).values({ name: title, createdBy: adminId }).returning({ id: projects.id });
      projectMap.set(pid, row.id);
    }
  }

  // 4. Options
  const wanted: { kind: string; name: string }[] = [];
  const optionsFor = (pg: Page) => [
    ...names(pg.properties["Label"]).map((name) => ({ kind: "label", name })),
    ...names(pg.properties["Geographic Region"]).map((name) => ({ kind: "region", name })),
    ...names(pg.properties["Task Weight"]).map((name) => ({ kind: "weight", name })),
    ...names(pg.properties["Tags"]).map((name) => ({ kind: "tag", name })),
  ];
  for (const pg of pages) wanted.push(...optionsFor(pg));
  const uniq = [...new Map(wanted.map((o) => [`${o.kind}:${o.name}`, o])).values()];
  if (uniq.length) await db.insert(taskOptions).values(uniq).onConflictDoNothing();
  const optRows = await db.select().from(taskOptions);
  const optMap = new Map(optRows.map((o) => [`${o.kind}:${o.name}`, o.id]));

  // 5. Tasks (idempotent by notion_page_id)
  const already = new Set(
    (await db.select({ n: tasks.notionPageId }).from(tasks).where(sql`${tasks.notionPageId} is not null`)).map((r) => r.n),
  );
  const fresh = pages.filter((p) => !already.has(p.id));
  const idMap = new Map<string, string>();
  const CH = 100;
  for (let i = 0; i < fresh.length; i += CH) {
    const chunk = fresh.slice(i, i + CH);
    const values = chunk.map((pg, k) => {
      const pr = pg.properties;
      const status = ({ "Not started": "not_started", "In progress": "in_progress", Done: "done" } as Record<string, string>)[pr["Completed?"]?.status?.name] ?? "not_started";
      const due = pr["Due"]?.date;
      const prio = String(pr["Priority"]?.select?.name ?? "").toLowerCase();
      const type = String(pr["Task type"]?.select?.name ?? "");
      return {
        title: plain(pr["Task name"]?.title).trim() || "(untitled)",
        description: plain(pr["Text"]?.rich_text) || null,
        section: (SECTION[String(pr["Section"]?.select?.name ?? "").trim().toLowerCase()] ?? null) as any,
        status: status as any,
        priority: (["low", "medium", "high"].includes(prio) ? prio : "medium") as any,
        taskType: (type === "approval" ? "approval" : type === "milestone" ? "milestone" : "default") as any,
        dueStart: due?.start ? String(due.start).slice(0, 10) : null,
        dueEnd: due?.end ? String(due.end).slice(0, 10) : due?.start ? String(due.start).slice(0, 10) : null,
        projectId: projectMap.get(pr["Project"]?.relation?.[0]?.id) ?? null,
        position: (i + k + 1) * 1000,
        triage: plain(pr["Assignee_status"]?.rich_text).trim().toLowerCase() || null,
        notionPageId: pg.id,
        importBatchId: batch,
        createdAt: new Date(pg.created_time),
        updatedAt: new Date(pg.last_edited_time),
        completedAt: status === "done" ? new Date(pg.last_edited_time) : null,
      };
    });
    const rows = await db.insert(tasks).values(values).returning({ id: tasks.id, n: tasks.notionPageId });
    for (const r of rows) idMap.set(r.n!, r.id);
  }

  // 6. Parent links, assignees, option links for the newly imported tasks
  let subtasks = 0;
  for (const pg of fresh) {
    const id = idMap.get(pg.id)!;
    const parentNid = pg.properties["Parent-task"]?.relation?.[0]?.id;
    if (parentNid) {
      let pid = idMap.get(parentNid);
      if (!pid) {
        const [r] = await db.select({ id: tasks.id }).from(tasks).where(eq(tasks.notionPageId, parentNid)).limit(1);
        pid = r?.id;
      }
      if (pid) { await db.update(tasks).set({ parentId: pid }).where(eq(tasks.id, id)); subtasks++; }
    }
  }
  const assigneeRows: { taskId: string; userId: string; role: "assignee" | "collaborator" }[] = [];
  const linkRows: { taskId: string; optionId: string }[] = [];
  for (const pg of fresh) {
    const taskId = idMap.get(pg.id)!;
    const seen = new Set<string>();
    for (const [key, role] of [["Assignee", "assignee"], ["collabritives ", "collaborator"]] as const) {
      for (const u of (pg.properties[key]?.people as any[]) ?? []) {
        const uid = personMap.get(u.id);
        if (uid && !seen.has(uid)) { seen.add(uid); assigneeRows.push({ taskId, userId: uid, role }); }
      }
    }
    for (const o of optionsFor(pg)) {
      const optionId = optMap.get(`${o.kind}:${o.name}`);
      if (optionId) linkRows.push({ taskId, optionId });
    }
  }
  for (let i = 0; i < assigneeRows.length; i += 500) await db.insert(taskAssignees).values(assigneeRows.slice(i, i + 500)).onConflictDoNothing();
  for (let i = 0; i < linkRows.length; i += 500) await db.insert(taskOptionLinks).values(linkRows.slice(i, i + 500)).onConflictDoNothing();

  // 7. Notion "Files": only external URLs can be kept as links (Notion-hosted file URLs expire after an hour)
  let linksAdded = 0;
  for (const pg of pages) {
    const files = ((pg.properties["Files"]?.files as any[]) ?? []).filter((f) => f.type === "external" && f.external?.url);
    if (!files.length) continue;
    const [t] = await db.select({ id: tasks.id }).from(tasks).where(eq(tasks.notionPageId, pg.id)).limit(1);
    if (!t) continue;
    const have = new Set((await db.select({ u: attachments.url }).from(attachments).where(eq(attachments.taskId, t.id))).map((r) => r.u));
    for (const f of files) {
      if (have.has(f.external.url)) continue;
      await db.insert(attachments).values({ taskId: t.id, url: f.external.url, name: String(f.name || new URL(f.external.url).hostname).slice(0, 200), uploadedBy: adminId });
      linksAdded++;
    }
  }

  return {
    linksAdded,
    tasks: fresh.length, skippedExisting: pages.length - fresh.length, subtasks, people: notionPeople.size,
    placeholders, projects: projectMap.size, options: uniq.length,
  };
}

/** Admin-only wipe of previously imported data (never touches tasks created in Taskr). */
export async function removeImported() {
  const ids = (await db.select({ id: tasks.id }).from(tasks).where(sql`${tasks.importBatchId} like 'notion-%'`)).map((r) => r.id);
  if (ids.length) await db.delete(tasks).where(inArray(tasks.id, ids));
  return ids.length;
}

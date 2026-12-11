/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { attachments, comments, projects, tasks, user } from "@/db/schema";
import { nf } from "@/lib/notion-import";

const rt = (arr: any[] | undefined) =>
  (arr ?? [])
    .map((t) => {
      let s: string = t.plain_text ?? "";
      if (!s) return "";
      const a = t.annotations ?? {};
      if (a.code) s = "`" + s + "`";
      if (a.bold) s = `**${s}**`;
      if (a.italic) s = `*${s}*`;
      if (a.strikethrough) s = `~~${s}~~`;
      if (t.href) s = `[${s}](${t.href})`;
      return s;
    })
    .join("");

async function children(id: string): Promise<any[]> {
  const out: any[] = [];
  let cursor: string | undefined;
  do {
    const r = await nf<any>(`/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`);
    out.push(...r.results);
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor && out.length < 500);
  return out;
}

async function blocksToMd(id: string, depth: number, budget: { n: number }): Promise<string> {
  const blocks = await children(id);
  const lines: string[] = [];
  let num = 0;
  const pad = "  ".repeat(depth);
  for (const b of blocks) {
    if (budget.n-- <= 0) { lines.push(`${pad}…`); break; }
    const t = b.type;
    const d = b[t] ?? {};
    num = t === "numbered_list_item" ? num + 1 : 0;
    let line = "";
    switch (t) {
      case "paragraph": line = rt(d.rich_text); break;
      case "heading_1": line = `# ${rt(d.rich_text)}`; break;
      case "heading_2": line = `## ${rt(d.rich_text)}`; break;
      case "heading_3": line = `### ${rt(d.rich_text)}`; break;
      case "bulleted_list_item": line = `${pad}- ${rt(d.rich_text)}`; break;
      case "numbered_list_item": line = `${pad}${num}. ${rt(d.rich_text)}`; break;
      case "to_do": line = `${pad}- [${d.checked ? "x" : " "}] ${rt(d.rich_text)}`; break;
      case "quote": line = `> ${rt(d.rich_text)}`; break;
      case "callout": line = `> ${d.icon?.emoji ? d.icon.emoji + " " : ""}${rt(d.rich_text)}`; break;
      case "toggle": line = `**${rt(d.rich_text)}**`; break;
      case "code": line = "```" + (d.language && d.language !== "plain text" ? d.language : "") + "\n" + (d.rich_text ?? []).map((x: any) => x.plain_text).join("") + "\n```"; break;
      case "divider": line = "---"; break;
      case "bookmark": case "link_preview": case "embed": line = d.url ? `[${d.url}](${d.url})` : ""; break;
      case "child_page": line = `📄 ${d.title ?? "Sub-page"}`; break;
      case "link_to_page": line = ""; break;
      case "table": {
        const rows = await children(b.id);
        const cells = rows.map((r) => (r.table_row?.cells ?? []).map((c: any[]) => rt(c).replace(/\|/g, "\\|").replace(/\n/g, " ")));
        if (cells.length) {
          const w = Math.max(...cells.map((r) => r.length));
          const fill = (r: string[]) => `| ${[...r, ...Array(w - r.length).fill("")].join(" | ")} |`;
          line = [fill(cells[0]), `|${" --- |".repeat(w)}`, ...cells.slice(1).map(fill)].join("\n");
        }
        break;
      }
      case "image": case "file": case "pdf": case "video": case "audio": {
        const cap = rt(d.caption);
        const ext = d.type === "external" ? d.external?.url : null;
        line = ext ? `[${cap || d.name || t}](${ext})` : `📎 ${cap || d.name || t} (file hosted in Notion)`;
        break;
      }
      default: line = d.rich_text ? rt(d.rich_text) : "";
    }
    if (line) lines.push(line.startsWith(pad) || !pad ? line : pad + line);
    if (b.has_children && t !== "table" && t !== "child_page" && depth < 3) {
      const sub = await blocksToMd(b.id, depth + 1, budget);
      if (sub) lines.push(sub);
    }
    // blank line between top-level non-list blocks
    if (depth === 0 && !["bulleted_list_item", "numbered_list_item", "to_do"].includes(t)) lines.push("");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

async function allComments(pageId: string): Promise<any[]> {
  const out: any[] = [];
  let cursor: string | undefined;
  do {
    const r = await nf<any>(`/comments?block_id=${pageId}&page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`);
    out.push(...r.results);
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return out;
}

export type SyncResult = {
  processed: number; remaining: number; bodies: number; comments: number; projectLinks: number; fileLinks: number;
  commentsDenied: boolean; errors: string[];
};

/** Resets markers so every imported task is processed again. */
export async function resetSync() {
  await db.update(tasks).set({ notionSyncedAt: null }).where(isNotNull(tasks.notionPageId));
}

export async function syncNotionBatch(adminId: string, limit = 12): Promise<SyncResult> {
  const todo = await db
    .select({ id: tasks.id, n: tasks.notionPageId, description: tasks.description })
    .from(tasks)
    .where(and(isNotNull(tasks.notionPageId), isNull(tasks.notionSyncedAt)))
    .limit(limit);
  const res: SyncResult = { processed: 0, remaining: 0, bodies: 0, comments: 0, projectLinks: 0, fileLinks: 0, commentsDenied: false, errors: [] };
  const nameCache = new Map<string, string>();
  const projCache = new Map<string, string | null>();

  const userFor = async (nid: string): Promise<{ id: string; name: string }> => {
    const ph = `ph_${nid.replace(/-/g, "")}`;
    const [row] = await db.select({ id: user.id, name: user.name }).from(user).where(eq(user.id, ph)).limit(1);
    if (row) return row;
    let name = nameCache.get(nid);
    if (!name) {
      try { name = (await nf<any>(`/users/${nid}`)).name ?? "Notion user"; } catch { name = "Notion user"; }
      nameCache.set(nid, name!);
    }
    const [byName] = await db.select({ id: user.id, name: user.name }).from(user).where(eq(user.name, name!)).limit(1);
    return byName ?? { id: adminId, name: name! };
  };

  const one = async (t: (typeof todo)[number]) => {
    const pg = await nf<any>(`/pages/${t.n}`);
    const props = pg.properties ?? {};
    // project
    const rel = props["Project"]?.relation?.[0]?.id as string | undefined;
    let projectId: string | null = null;
    if (rel) {
      if (!projCache.has(rel)) {
        try {
          const p = await nf<any>(`/pages/${rel}`);
          const title = rt(Object.values<any>(p.properties).find((x) => x.type === "title")?.title).replace(/[*`~]/g, "") || "Untitled project";
          const [f] = await db.select({ id: projects.id }).from(projects).where(eq(projects.name, title)).limit(1);
          projCache.set(rel, f?.id ?? (await db.insert(projects).values({ name: title, createdBy: adminId }).returning({ id: projects.id }))[0].id);
        } catch { projCache.set(rel, null); }
      }
      projectId = projCache.get(rel) ?? null;
    }
    // body
    let body = "";
    try { body = await blocksToMd(t.n!, 0, { n: 300 }); } catch (e) { res.errors.push(`body ${t.n}: ${(e as Error).message.slice(0, 80)}`); }
    const textProp = (props["Text"]?.rich_text ?? []).map((x: any) => x.plain_text ?? "").join("") || null;
    const patch: Record<string, unknown> = { notionSyncedAt: new Date() };
    if (projectId) { patch.projectId = projectId; res.projectLinks++; }
    // only touch the description if nobody edited it in Taskr
    if (body && (t.description ?? null) === textProp && !(t.description ?? "").includes(body)) {
      patch.description = [textProp, body].filter(Boolean).join("\n\n");
      res.bodies++;
    }
    // comments
    try {
      for (const c of await allComments(t.n!)) {
        const text = rt(c.rich_text).trim();
        if (!text) continue;
        const who = await userFor(c.created_by?.id ?? "");
        const prefix = who.id === adminId && c.created_by?.id ? `**${who.name}** (from Notion):\n\n` : "";
        const ins = await db.insert(comments).values({
          taskId: t.id, userId: who.id, body: prefix + text, notionId: c.id, createdAt: new Date(c.created_time),
        }).onConflictDoNothing().returning({ id: comments.id });
        if (ins.length) res.comments++;
      }
    } catch (e) {
      const m = (e as Error).message;
      if (/403|restricted|insufficient/i.test(m)) res.commentsDenied = true;
      else res.errors.push(`comments ${t.n}: ${m.slice(0, 80)}`);
    }
    // Notion-hosted files can't be copied (their URLs expire): link back to the page
    const hosted = ((props["Files"]?.files as any[]) ?? []).filter((f) => f.type !== "external");
    if (hosted.length) {
      const url = `https://www.notion.so/${String(t.n).replace(/-/g, "")}`;
      const have = await db.select({ id: attachments.id }).from(attachments).where(and(eq(attachments.taskId, t.id), eq(attachments.url, url))).limit(1);
      if (!have.length) {
        await db.insert(attachments).values({ taskId: t.id, url, name: `${hosted.length} file(s) in the Notion page`, uploadedBy: adminId });
        res.fileLinks++;
      }
    }
    await db.update(tasks).set(patch).where(eq(tasks.id, t.id));
    res.processed++;
  };

  for (let i = 0; i < todo.length; i += 3) {
    await Promise.all(todo.slice(i, i + 3).map((t) => one(t).catch((e) => { res.errors.push(`${t.n}: ${(e as Error).message.slice(0, 80)}`); })));
  }
  // tasks that errored stay unmarked and would loop forever: mark them so the run finishes
  if (todo.length) await db.update(tasks).set({ notionSyncedAt: new Date() }).where(inArray(tasks.id, todo.map((t) => t.id)));
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(tasks).where(and(isNotNull(tasks.notionPageId), isNull(tasks.notionSyncedAt)));
  res.remaining = n;
  return res;
}

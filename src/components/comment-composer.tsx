"use client";

import { useRef, useState, useTransition } from "react";
import { Bold, Italic, Link2, List, ListOrdered, Table } from "lucide-react";
import { addComment } from "@/app/(app)/tasks/actions";
import { CommentBody } from "./comment-body";
import { htmlTableToMarkdown, tsvToMarkdown } from "@/lib/md-table";

const TABLE = "\n| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n";

function Btn({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" title={title} aria-label={title} onClick={onClick} className="rounded p-1 text-muted hover:bg-accent hover:text-ink">{children}</button>;
}

export function CommentComposer({ taskId, initials }: { taskId: string; initials: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [preview, setPreview] = useState(false);
  const [pending, start] = useTransition();

  function edit(fn: (sel: string) => { text: string; select?: [number, number] }) {
    const el = ref.current;
    if (!el) return;
    const [a, b] = [el.selectionStart, el.selectionEnd];
    const r = fn(text.slice(a, b));
    const next = text.slice(0, a) + r.text + text.slice(b);
    setText(next);
    requestAnimationFrame(() => { el.focus(); const sel = r.select ?? [r.text.length, r.text.length]; el.setSelectionRange(a + sel[0], a + sel[1]); });
  }
  const wrap = (m: string) => edit((s) => ({ text: `${m}${s || "text"}${m}`, select: [m.length, m.length + (s || "text").length] }));
  const lines = (f: (l: string, i: number) => string) => edit((s) => ({ text: (s || "item").split("\n").map(f).join("\n") }));

  function onPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const html = e.clipboardData.getData("text/html");
    const plain = e.clipboardData.getData("text/plain");
    let md: string | null = null;
    if (html && /<table/i.test(html)) md = htmlTableToMarkdown(html);
    if (!md && plain && plain.includes("\t") && plain.trim().split("\n").length >= 1) md = tsvToMarkdown(plain);
    if (!md) return;
    e.preventDefault();
    edit(() => ({ text: `\n${md}\n` }));
  }

  function submit() {
    const body = text.trim();
    if (!body || pending) return;
    const fd = new FormData();
    fd.set("taskId", taskId);
    fd.set("body", body);
    start(async () => { await addComment(fd); setText(""); setPreview(false); });
  }


  return (
    <div className="mt-3 flex items-start gap-2">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-[10px] font-semibold">{initials}</span>
      <div className="min-w-0 flex-1 rounded-md border border-ink bg-card">
        <div className="flex items-center gap-0.5 border-b border-ink/20 px-1 py-0.5">
          <Btn title="Bold" onClick={() => wrap("**")}><Bold size={14} /></Btn>
          <Btn title="Italic" onClick={() => wrap("*")}><Italic size={14} /></Btn>
          <Btn title="Bulleted list" onClick={() => lines((l) => `- ${l.replace(/^(- |\d+\. )/, "")}`)}><List size={14} /></Btn>
          <Btn title="Numbered list" onClick={() => lines((l, i) => `${i + 1}. ${l.replace(/^(- |\d+\. )/, "")}`)}><ListOrdered size={14} /></Btn>
          <Btn title="Link" onClick={() => edit((s) => ({ text: `[${s || "text"}](https://)` }))}><Link2 size={14} /></Btn>
          <Btn title="Insert table" onClick={() => edit(() => ({ text: TABLE }))}><Table size={14} /></Btn>
          <button type="button" onClick={() => setPreview((p) => !p)} className="ml-auto rounded px-1.5 py-0.5 text-xs text-muted hover:bg-accent">{preview ? "Edit" : "Preview"}</button>
        </div>
        {preview ? (
          <div className="min-h-16 px-2 py-1.5">{text.trim() ? <CommentBody body={text} /> : <span className="text-sm text-muted">Nothing to preview</span>}</div>
        ) : (
          <textarea
            ref={ref} value={text} onChange={(e) => setText(e.target.value)} onPaste={onPaste} rows={3} maxLength={20000}
            onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); submit(); } }}
            placeholder="Add a comment… paste a table from Sheets or Excel, or use the toolbar"
            className="block w-full resize-y bg-transparent px-2 py-1.5 text-sm outline-none"
          />
        )}
        <div className="flex items-center justify-end gap-2 border-t border-ink/20 px-1.5 py-1">
          <span className="text-xs text-muted">Ctrl+Enter to send</span>
          <button type="button" onClick={submit} disabled={pending || !text.trim()} className="brut-btn">{pending ? "Sending…" : "Comment"}</button>
        </div>
      </div>
    </div>
  );
}

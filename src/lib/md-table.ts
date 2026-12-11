const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim();

function toMarkdown(rows: string[][]): string | null {
  const w = Math.max(0, ...rows.map((r) => r.length));
  if (!rows.length || w < 1) return null;
  const pad = (r: string[]) => Array.from({ length: w }, (_, i) => esc(r[i] ?? ""));
  const [head, ...body] = rows.map(pad);
  return [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...body.map((r) => `| ${r.join(" | ")} |`)].join("\n");
}

/** Tab-separated text (what Sheets/Excel put on the clipboard as text) -> Markdown table. Needs a tab to count as a table. */
export function tsvToMarkdown(text: string): string | null {
  const rows = text.replace(/\r/g, "").replace(/\n+$/, "").split("\n").map((l) => l.split("\t"));
  if (!rows.some((r) => r.length > 1)) return null;
  return toMarkdown(rows);
}

const decode = (s: string) => s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const strip = (s: string) => decode(s.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, ""));

/** HTML clipboard (Sheets, Excel, web tables) -> Markdown table. First <table> only. */
export function htmlTableToMarkdown(html: string): string | null {
  const t = html.match(/<table[\s\S]*?<\/table>/i)?.[0];
  if (!t) return null;
  const rows = [...t.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((m) => [...m[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => strip(c[1])));
  return toMarkdown(rows.filter((r) => r.length));
}

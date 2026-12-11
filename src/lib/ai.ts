import "server-only";

// Gemini access, server-side only. Key comes from GEMINI_API_KEY (Vercel env); never logged or sent to the client.
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export function aiEnabled() {
  return !!process.env.GEMINI_API_KEY;
}

async function call(system: string, prompt: string, json: boolean): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("AI is not configured (GEMINI_API_KEY missing).");
  const res = await fetch(`${process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com"}/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, ...(json ? { responseMimeType: "application/json" } : {}) },
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error(`AI request failed (${res.status})`);
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  if (!text) throw new Error("AI returned an empty answer");
  return text;
}

export async function aiText(system: string, prompt: string) {
  return call(system, prompt, false);
}

export async function aiJson<T>(system: string, prompt: string): Promise<T> {
  const raw = await call(system, prompt, true);
  return JSON.parse(raw.replace(/^```json\s*|```$/g, "").trim()) as T;
}

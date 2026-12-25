import { json } from "./shared.mjs";

// Reads photos, PDFs or text with Claude through Netlify's built-in AI Gateway.
// No API key needed: Netlify sets ANTHROPIC_API_KEY / ANTHROPIC_BASE_URL itself.
const MODEL = process.env.RECIPE_MODEL || "claude-sonnet-5-5";
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

function parseJson(text) {
  try { return JSON.parse(text); } catch {}
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(text.slice(a, b + 1)); } catch {} }
  return null;
}

// The photos, PDFs and text sent by the page. Returns { error } when something isn't readable.
export function readBody(body, maxImages) {
  const images = Array.isArray(body?.images) ? body.images.slice(0, maxImages) : [];
  const pdfs = Array.isArray(body?.pdfs) ? body.pdfs.slice(0, 3) : [];
  const text = typeof body?.text === "string" ? body.text.slice(0, 60000) : "";
  if (!images.length && !pdfs.length && !text.trim()) return { error: "Add a photo or some text first." };
  if (images.some((im) => !TYPES.includes(im?.type) || typeof im?.data !== "string") || pdfs.some((d) => typeof d !== "string")) return { error: "Unsupported file type." };
  const files = [
    ...images.map((im) => ({ type: "image", source: { type: "base64", media_type: im.type, data: im.data } })),
    ...pdfs.map((data) => ({ type: "document", source: { type: "base64", media_type: "application/pdf", data } })),
  ];
  return { files, text };
}

// Now and then Netlify starts a run without the usual key. The gateway's own pair
// is documented as always present, so use that before giving up.
function access() {
  const env = process.env;
  if (env.ANTHROPIC_API_KEY) return { key: env.ANTHROPIC_API_KEY, base: env.ANTHROPIC_BASE_URL || "https://api.anthropic.com" };
  if (env.NETLIFY_AI_GATEWAY_KEY && (env.ANTHROPIC_BASE_URL || env.NETLIFY_AI_GATEWAY_URL))
    return { key: env.NETLIFY_AI_GATEWAY_KEY, base: env.ANTHROPIC_BASE_URL || env.NETLIFY_AI_GATEWAY_URL.replace(/\/$/, "") + "/anthropic" };
  return {};
}
// The page asks this as soon as you open "Add", so the reader is awake before it's needed.
export const awake = () => json({ ready: !!access().key });

// Returns { data } or { res } (a ready-made error reply).
export async function ask(content, max_tokens) {
  const { key, base } = access();
  if (!key) {
    console.error("recipe reader: no AI key in this run", Object.keys(process.env).filter((k) => /ANTHROPIC|AI_GATEWAY/.test(k)));
    return { res: json({ error: "The recipe reader is waking up. Try again in a moment.", retry: true }, 503) };
  }
  // Try the stronger model first; if Netlify turns it down (some plans limit
  // which models or how much per minute), fall back to the smaller, cheaper one.
  const models = [...new Set([MODEL, "claude-haiku-5-5"])];
  let res, out, why = "";
  for (const model of models) {
    try {
      res = await fetch(base.replace(/\/$/, "") + "/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model, max_tokens, messages: [{ role: "user", content }] }),
      });
    } catch (e) {
      console.error("recipe reader: network error", model, String(e));
      return { res: json({ error: "Couldn't reach the recipe reader. Try again in a moment." }, 502) };
    }
    out = await res.json().catch(() => null);
    if (res.ok) break;
    why = (out?.error?.message || out?.message || JSON.stringify(out) || "").slice(0, 300);
    console.error("recipe reader: refused", model, res.status, why);
  }
  if (!res.ok) {
    const busy = res.status === 429;
    return { res: json({
      error: (busy ? "The recipe reader is busy. Wait a minute and try again." : "The recipe reader couldn't take this one.") +
        (why ? " (Netlify says: " + why + ")" : ""),
    }, busy ? 429 : 502) };
  }
  const reply = (out?.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
  return { data: parseJson(reply) };
}

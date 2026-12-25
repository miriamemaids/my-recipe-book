import { getStore } from "@netlify/blobs";

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

// Netlify shares site-wide storage between the live site and every preview.
// Previews get their own copies ("preview-…") so trying things out can never
// change the real recipe book.
export function isPreview(context, req) {
  const c = context?.deploy?.context;
  if (c) return c !== "production";
  const host = new URL(req.url).hostname;
  return host.includes("--") && !host.startsWith("main--");
}
export const liveStore = (name) => getStore({ name, consistency: "strong" });
export const store = (name, preview) => liveStore((preview ? "preview-" : "") + name);

export const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
export const okId = (v) => typeof v === "string" && /^[a-z0-9-]{3,60}$/.test(v);
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// Read → change → write, checking nobody else saved in between (two phones, one
// shopping list). If someone did, start again from their version.
export async function mutate(s, key, read, change) {
  let lastTag = null;
  for (let i = 0; i < 8; i++) {
    const hit = await s.getWithMetadata(key, { type: "json" });
    const data = await read(hit ? hit.data : null);
    const out = await change(data);
    if (out?.error) return out;
    const tag = hit?.etag;
    // Same version refused twice means the check itself isn't working here: save anyway.
    const opts = !hit ? { onlyIfNew: true } : tag && tag !== lastTag ? { onlyIfMatch: tag } : {};
    const res = await s.setJSON(key, data, opts);
    if (res?.modified !== false) return { data, ...out };
    lastTag = tag;
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 120));
  }
  return { error: "Someone else is saving at the same time. Try again.", status: 409 };
}

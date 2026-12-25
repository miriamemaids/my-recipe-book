import { json, store, isPreview, str } from "../lib/shared.mjs";

// Keeps the original menu documents. Each gets a long random address, is never
// cached by anyone in between, and is told apart by its contents, not its name.
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MAX = 4.4 * 1024 * 1024; // Netlify's limit for one upload

function sniff(buf, name) {
  const b = new Uint8Array(buf.slice(0, 12)), at = (i, s) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (at(0, "%PDF")) return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x89 && at(1, "PNG")) return "image/png";
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  if (at(0, "PK") && /\.docx$/i.test(name)) return DOCX;
  if (/\.(txt|text|md)$/i.test(name)) {
    try { const t = new TextDecoder("utf-8", { fatal: true }).decode(buf); if (!t.includes("\0")) return "text/plain"; } catch {}
  }
  return "";
}

export default async (req, context) => {
  const s = store("menu-files", isPreview(context, req));
  if (req.method === "GET") {
    const id = context.params.id || "";
    const hit = /^[a-z0-9-]+$/.test(id) ? await s.getWithMetadata(id, { type: "arrayBuffer" }) : null;
    if (!hit) return new Response("Not found", { status: 404 });
    const { type, name } = hit.metadata || {};
    return new Response(hit.data, { headers: {
      "content-type": type === "text/plain" ? "text/plain; charset=utf-8" : type || "application/octet-stream",
      "content-disposition": (type === DOCX ? "attachment" : "inline") + "; filename*=UTF-8''" + encodeURIComponent(name || "menu"),
      "cache-control": "private, no-store", "x-content-type-options": "nosniff", "x-robots-tag": "noindex",
    } });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let name = "menu";
  try { name = str(decodeURIComponent(req.headers.get("x-file-name") || ""), 160).replace(/[\r\n"\\/]/g, " ").trim() || "menu"; } catch {}
  const data = await req.arrayBuffer();
  if (!data.byteLength) return json({ error: "That file is empty." }, 400);
  if (data.byteLength > MAX) return json({ error: "“" + name + "” is too large. Each file can be up to 4 MB." }, 413);
  const type = sniff(data, name);
  if (!type) return json({ error: "“" + name + "” isn't a photo, PDF, Word (.docx) or text file." }, 400);
  const id = crypto.randomUUID();
  await s.set(id, data, { metadata: { type, name } });
  return json({ url: "/api/file/" + id, name, type, size: data.byteLength });
};

export const config = { path: ["/api/file", "/api/file/:id"] };

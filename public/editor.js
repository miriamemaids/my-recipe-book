// Adding recipes (photo, screenshot, document, link, text, typing) and editing them.
import { S, $, esc, store, icon, api, book, upload, shrink, b64, read, wakeReader, sheet, busy, toast, cats, saidKind, isScan, newId, plural, go } from "./core.js";
import { forget } from "./recipes.js";

/* ---------- reading files ---------- */
// Pulls the plain text out of a Word file (a .docx is a zip with the words in word/document.xml).
export async function docxText(file) {
  const buf = await file.arrayBuffer(), v = new DataView(buf);
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("That Word file couldn't be opened.");
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n > 0 && v.getUint32(p, true) === 0x02014b50; n--) {
    const size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
    if (name === "word/document.xml") {
      const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = new Blob([new Uint8Array(buf, start, size)]);
      const xml = v.getUint16(p + 10, true) === 0 ? await raw.text() : await new Response(raw.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      return [...doc.getElementsByTagName("w:p")].map((para) => [...para.getElementsByTagName("*")].map((x) => (x.nodeName === "w:t" ? x.textContent : x.nodeName === "w:tab" ? "\t" : x.nodeName === "w:br" ? "\n" : "")).join("")).join("\n").trim();
    }
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  throw new Error("That Word file couldn't be read. Try copying its text instead.");
}
export const isImage = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);
// Turns chosen files into what the reader accepts. photos = the shrunken pictures, to keep.
export async function readable(files, max = 1568) {
  const out = { images: [], pdfs: [], text: "", photos: [] }; let total = 0;
  for (const f of files) {
    if (isImage(f)) { const b = await shrink(f, max); out.photos.push(b); total += b.size; out.images.push({ type: "image/jpeg", data: await b64(b) }); }
    else if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") { total += f.size; out.pdfs.push(await b64(f)); }
    else if (/\.docx$/i.test(f.name)) out.text += "\n" + (await docxText(f));
    else if (/\.(txt|text|md)$/i.test(f.name) || /^text\//.test(f.type)) out.text += "\n" + (await f.text());
    else throw new Error("“" + f.name + "” can't be read here. Use a photo, PDF, Word (.docx) or text file.");
  }
  if (total > 4.2e6) throw new Error("Those files are too big to read in one go. Try fewer pages, or photos of them.");
  out.text = out.text.trim();
  return out;
}

/* ---------- add ---------- */
export function openAdd() {
  wakeReader("/api/extract");
  const way = (id, ic, t, d) => `<button class="way" data-w="${id}">${icon(ic)}<span><b>${t}</b><span>${d}</span></span></button>`;
  const s = sheet({ title: "Add a recipe", body: `<div class="ways">
    ${way("camera", "camera", "Take a photo", "Cookbook page or handwritten card")}${way("image", "image", "Photo or screenshot", "Choose from your phone")}
    ${way("link", "link", "Website link", "Kosher.com and most recipe sites")}${way("doc", "file-text", "Document", "PDF, Word or text file")}
    ${way("text", "clipboard-paste", "Paste recipe text", "From a message or an email")}${way("type", "pencil", "Type it in", "Start with a blank card")}</div>` });
  s.el.addEventListener("click", (e) => {
    const w = e.target.closest("[data-w]")?.dataset.w; if (!w) return;
    s.close();
    if (w === "type") openEditor(null); else if (w === "link") addLink(); else if (w === "text") addText();
    else pickFiles(w === "doc" ? ".pdf,.docx,.txt" : "image/*", w === "camera", addFiles);
  });
}
export function pickFiles(accept, camera, then) {
  const i = document.createElement("input");
  i.type = "file"; i.accept = accept; if (camera) i.capture = "environment"; else i.multiple = true;
  i.hidden = true; document.body.append(i);
  i.onchange = () => { const f = [...i.files]; i.remove(); if (f.length) then(f); };
  i.addEventListener("cancel", () => i.remove());
  i.click();
}
export function snap() { wakeReader("/api/extract"); pickFiles("image/*", true, addFiles); }

function addFiles(first) {
  let files = first.slice(0, 4);
  const s = sheet({ title: "Read this recipe", guard: true, body: `<div class="thumbs"></div><p class="hint">Is there another page, or a back to the card? Add up to 4.</p><div class="chip-row"><button class="btn btn-secondary small" data-more="camera">${icon("camera")}Take another</button><button class="btn btn-secondary small" data-more="image">${icon("plus")}Add file</button></div>`,
    foot: `<button class="btn btn-secondary" data-close>Cancel</button><button class="btn btn-primary" data-go>Read recipe</button>` });
  const paint = () => {
    s.q(".thumbs").innerHTML = files.map((f, i) => `<span class="thumb">${isImage(f) ? `<img src="${URL.createObjectURL(f)}" alt="Page ${i + 1}">` : `<span class="doc">${icon("file-text")}${esc(f.name)}</span>`}<button data-rm="${i}" aria-label="Remove">${icon("x")}</button></span>`).join("");
    s.qa("[data-rm]").forEach((b) => (b.onclick = () => { files.splice(+b.dataset.rm, 1); paint(); }));
    s.q("[data-go]").disabled = !files.length;
    s.qa("[data-more]").forEach((b) => (b.disabled = files.length >= 4));
  };
  paint();
  s.qa("[data-more]").forEach((b) => (b.onclick = () => pickFiles(b.dataset.more === "camera" ? "image/*" : "image/*,.pdf,.docx,.txt", b.dataset.more === "camera", (f) => { files = [...files, ...f].slice(0, 4); paint(); })));
  s.q("[data-go]").onclick = () => { s.close(); readJob(async (slow) => {
    const x = await readable(files);
    const d = await read("/api/extract", { images: x.images, pdfs: x.pdfs, text: x.text, categories: cats() }, slow);
    return { ...fromReader(d.recipe), pages: x.photos };
  }, () => addFiles(files)); };
}
function addText(text = "") {
  const s = sheet({ title: "Paste recipe text", guard: true, body: `<label class="form-label" for="pasteIn">Recipe text</label><textarea class="form-textarea" id="pasteIn" rows="10" placeholder="Paste the ingredients and directions here">${esc(text)}</textarea>`, foot: `<button class="btn btn-secondary" data-close>Cancel</button><button class="btn btn-primary" data-go>Read recipe</button>` });
  s.q("[data-go]").onclick = () => {
    const t = s.q("#pasteIn").value.trim();
    if (!t) return s.err("Paste the recipe first.");
    s.close();
    if (/^https?:\/\/\S+$/.test(t)) return linkJob(t);
    readJob(async (slow) => fromReader((await read("/api/extract", { text: t, categories: cats() }, slow)).recipe), () => addText(t));
  };
}
function addLink(url = "") {
  const s = sheet({ title: "Website link", cls: "small", body: `<form id="linkF"><label class="form-label" for="linkIn">Link to the recipe</label><input class="form-input" id="linkIn" type="url" inputmode="url" placeholder="https://" value="${esc(url)}" required><p class="hint">If a site doesn't work, paste the recipe text or use a screenshot.</p></form>`, foot: `<button class="btn btn-secondary" data-close>Cancel</button><button class="btn btn-primary" form="linkF">Get recipe</button>` });
  s.q("#linkIn").focus();
  s.q("#linkF").onsubmit = (e) => { e.preventDefault(); const u = s.q("#linkIn").value.trim(); s.close(); linkJob(u); };
}
const linkJob = (url) => readJob(async () => {
  const d = await api("/api/import", { url, review: true });
  if (d.duplicate) return { already: d.id };
  return { ...d.draft, photoKind: "dish", web: true };
}, () => addLink(url));

const fromReader = (x = {}) => ({
  title: String(x.title || ""), category: String(x.category || ""), tags: Array.isArray(x.tags) ? x.tags.map(String) : [],
  servings: Number(x.servings) > 0 ? Number(x.servings) : 4, yieldLabel: String(x.yieldLabel || "servings"), time: String(x.time || ""),
  ingredients: (Array.isArray(x.ingredients) ? x.ingredients : []).map(String).join("\n"), steps: (Array.isArray(x.steps) ? x.steps : []).map(String).join("\n"),
  notes: String(x.notes || ""), unclear: Array.isArray(x.unclear) ? x.unclear.map(String) : [],
});
// Reads in the background: wait and watch, or close it, carry on, and get a message when it's done.
export function readJob(work, retry, what = "recipe", done = openDraft) {
  let watching = true;
  const s = sheet({ title: "Reading your " + what, cls: "small", body: `<div class="busy"><span class="spin"></span><div><b id="busyT">Reading…</b><p class="hint">Usually 10 to 20 seconds. You can carry on and I'll tell you when it's ready.</p></div></div>`, foot: `<button class="btn btn-secondary" data-close>Keep browsing</button>`, onClose: () => { if (watching) { watching = false; toast("Reading your " + what + ". I'll let you know."); } } });
  const slow = () => { const t = s.q("#busyT"); if (t) t.textContent = "Still working on it…"; };
  const finish = (msg, label, act) => { const w = watching; watching = false; s.close(); if (w) act(); else toast(msg, label, act, true); };
  work(slow).then((d) => {
    if (d.already) finish("That recipe is already in your book.", "Open", () => { go("recipe-" + d.already); toast("That recipe is already in your book."); });
    else finish("Your " + what + " is ready to check.", "Check it", () => done(d));
  }).catch((e) => {
    const again = () => { const q = sheet({ title: "That didn't work", cls: "small", body: `<p>${esc(e.message)}</p>`, foot: `<button class="btn btn-secondary" data-close>Close</button><button class="btn btn-primary" data-again>Try again</button>` }); q.q("[data-again]").onclick = () => { q.close(); retry(); }; };
    finish("Couldn't read that " + what + ".", "See why", again);
  });
}
const openDraft = (d) => openEditor(null, d);

/* ---------- editor ---------- */
export async function saveFields(r, more) { return book({ action: "save", recipe: { ...r, ...more } }); }
export function openEditor(r, draft) {
  const d = r || draft || {}, pages = draft?.pages || [];
  let photo = d.photo || "", photoKind = r ? (r.photo ? (isScan(r) ? "scan" : "dish") : undefined) : d.photoKind, blob = null, sure = false;
  const f = (id, label, val, extra = "") => `<div><label class="form-label" for="${id}">${label}</label><input class="form-input" id="${id}" value="${esc(val ?? "")}" ${extra}></div>`;
  const s = sheet({ title: r ? "Edit recipe" : draft ? "Check and save" : "New recipe", guard: true, cls: "wide", body: `<form id="editF">
    ${draft ? `<div class="notice">${draft.unclear?.length ? `${icon("info")}<span>Please double-check these, they were hard to read: <b>${esc(draft.unclear.join(", "))}</b></span>` : `${icon("info")}<span>Give this a quick look before saving, especially the amounts.</span>`}</div>` : ""}
    ${pages.length ? `<button type="button" class="btn btn-secondary small" id="seePages">${icon("image")}Compare with the original</button><div id="pages" class="thumbs big" hidden></div>` : ""}
    ${f("eTitle", "Name", d.title, "required")}
    <div class="form-row">${f("eCat", "Category", d.category, 'list="catList" placeholder="Desserts"')}<datalist id="catList">${[...new Set([...cats(), "Appetizers", "Breakfast", "Main dishes", "Sides", "Soups", "Salads", "Baking", "Desserts", "Drinks"])].map((c) => `<option value="${esc(c)}">`).join("")}</datalist>
      <div><label class="form-label" for="eKind">Meat, dairy or pareve</label><select class="form-select" id="eKind">${[["", "Not set (guess for me)"], ["meat", "Meat"], ["dairy", "Dairy"], ["pareve", "Pareve"]].map(([k, l]) => `<option value="${k}" ${saidKind(d) === k ? "selected" : ""}>${l}</option>`).join("")}</select></div></div>
    <div class="form-row three">${f("eServ", "Makes", d.servings || 4, 'type="number" min="0.5" step="any" required')}${f("eYield", "What it makes", d.yieldLabel || "servings")}${f("eTime", "Total time", d.time, 'placeholder="45 min"')}</div>
    <label class="form-label" for="eIng">Ingredients</label><textarea class="form-textarea" id="eIng" rows="9" placeholder="2 cups flour&#10;1 1/2 tsp salt&#10;## For the glaze&#10;1 cup powdered sugar">${esc(d.ingredients)}</textarea><p class="hint">One per line, amount first. Start a line with ## for a heading.</p>
    <label class="form-label" for="eSteps">Directions</label><textarea class="form-textarea" id="eSteps" rows="9" placeholder="One step per line">${esc(d.steps)}</textarea>
    <label class="form-label" for="eNotes">Recipe notes</label><textarea class="form-textarea" id="eNotes" rows="3">${esc(d.notes)}</textarea>
    ${r ? `<label class="check"><input type="checkbox" id="eAdj" ${r.adjusted ? "checked" : ""}><span>Show “Recipe adjusted” on this recipe</span></label><div id="eByBox" ${r.adjusted ? "" : "hidden"}><label class="form-label" for="eBy">Adjusted by (optional)</label><input class="form-input" id="eBy" maxlength="60" value="${esc(r.adjusted ? r.adjusted.by : store.get("rb-name", ""))}" placeholder="Your name"></div>` : ""}
    ${f("eTags", "Tags", (d.tags || []).filter((t) => !/^(meat|dairy|pareve|parve|fleishigs?|milchigs?)$/i.test(t)).join(", "), 'placeholder="chanukah, chocolate"')}${f("eSrc", "Source link", d.source, 'type="url" placeholder="https://"')}
    <span class="form-label">Picture of the food</span><div class="photo-edit"><div id="ePrev"></div><button type="button" class="btn btn-secondary small" id="ePick">${icon("camera")}Choose a picture</button><button type="button" class="link" id="eDrop">Remove</button></div></form>`,
    foot: `<button class="btn btn-secondary" data-close>Cancel</button><button class="btn btn-primary" form="editF" id="saveBtn">Save recipe</button>` });
  const q = s.q, prev = () => { const src = blob ? URL.createObjectURL(blob) : photo && photoKind !== "scan" ? photo : ""; q("#ePrev").innerHTML = src ? `<img src="${esc(src)}" alt="">` : ""; q("#eDrop").hidden = !src; q("#ePick").lastChild.textContent = src ? "Change picture" : "Choose a picture"; };
  prev();
  if (pages.length) q("#seePages").onclick = () => { const p = q("#pages"); if (!p.innerHTML) p.innerHTML = pages.map((b) => `<img src="${URL.createObjectURL(b)}" alt="Original page">`).join(""); p.hidden = !p.hidden; };
  q("#ePick").onclick = () => pickFiles("image/*", false, async ([file]) => { try { blob = await shrink(file); prev(); } catch (e) { s.err(e.message); } });
  q("#eDrop").onclick = () => { blob = null; if (photoKind !== "scan") photo = ""; prev(); };
  // Changing the amounts or directions ticks the label by itself; untick it for a simple typo.
  const was = r && [r.ingredients, r.steps].join("|"), changed = () => [q("#eIng").value, q("#eSteps").value].join("|") !== was; let chose = false;
  if (r) {
    const box = q("#eAdj"), show = () => (q("#eByBox").hidden = !box.checked);
    box.onchange = () => { chose = true; show(); };
    q("#eIng").oninput = q("#eSteps").oninput = () => { if (!chose) { box.checked = !!r.adjusted || changed(); show(); } };
  }
  q("#editF").onsubmit = (e) => {
    e.preventDefault();
    const title = q("#eTitle").value.trim(); if (!title) return;
    const twin = !r && S.recipes.find((x) => x.title.trim().toLowerCase() === title.toLowerCase());
    if (twin && !sure) { sure = true; q("#saveBtn").textContent = "Save as a second one"; return s.err("You already have a recipe called “" + twin.title + "”. Change the name, or save this as a second one."); }
    s.err("");
    busy(q("#saveBtn"), async () => {
      let originals = [...(r?.originals || d.originals || [])];
      // Keep the pages it was read from, tucked away behind "See original".
      if (!d.kept) { for (const p of pages) originals.push((await upload("/api/photo", p)).url); d.kept = true; d.originals = originals; }
      if (blob) { if (photo && photoKind === "scan") originals.push(photo); photo = (await upload("/api/photo", blob)).url; photoKind = "dish"; blob = null; }
      const k = q("#eKind").value, tags = q("#eTags").value.split(",").map((t) => t.trim()).filter(Boolean);
      const recipe = { ...(r || {}), id: r?.id || (d.newId ||= newId()), title, category: q("#eCat").value.trim() || "Other", time: q("#eTime").value.trim(), servings: parseFloat(q("#eServ").value) || 4, yieldLabel: q("#eYield").value.trim() || "servings",
        ingredients: q("#eIng").value, steps: q("#eSteps").value, notes: q("#eNotes").value.trim(), tags: k ? [k, ...tags] : tags, source: q("#eSrc").value.trim(), credit: d.credit || "", photo, photoKind: photo ? photoKind : "", originals: [...new Set(originals)], createdAt: r?.createdAt };
      if (r) {
        const by = q("#eBy").value.trim(), on = q("#eAdj").checked;
        if (on && by) store.set("rb-name", by);
        recipe.adjusted = on ? { by, at: r.adjusted && !changed() ? r.adjusted.at : Date.now() } : null;
      }
      await book({ action: "save", recipe });
      forget(recipe.id); s.close();
      if (location.hash === "#recipe-" + recipe.id) dispatchEvent(new Event("repaint")); else go("recipe-" + recipe.id);
      toast(r ? "Saved." : "Recipe added.");
    }, s.err);
  };
}

// Bringing in an old Yom Tov menu: files or text → suggestions → you check and correct → saved with the originals.
import { S, esc, icon, read, wakeReader, upload, shrink, saveMenu, sheet, busy, toast, go, newId, rById } from "./core.js";
import { readable, isImage, readJob, pickFiles } from "./editor.js";
import { holidaySelect, wireHoliday, COURSES, guessCourse } from "./menus.js";

const OK = /\.(jpe?g|png|webp|heic|heif|pdf|docx|txt|text|md)$/i, MAX = 4.2 * 1024 * 1024, UNK = "unknown";
export function openUpload(holiday, was) {
  wakeReader("/api/extract-menu");
  let files = was?.files || [];
  const now = new Date().getFullYear(), y = was?.year ?? String(now - 1);
  const s = sheet({ title: "Upload Old Menu", guard: true, cls: "wide", body: `
    <div class="form-row"><div><label class="form-label" for="uH">1. Holiday</label>${holidaySelect("uH", was?.holiday || holiday || "Pesach")}</div><div><label class="form-label" for="uY">2. Year</label><select class="form-select" id="uY"><option value="${UNK}">Unknown Year</option>${Array.from({ length: 60 }, (_, i) => now + 1 - i).map((n) => `<option ${String(n) === y ? "selected" : ""}>${n}</option>`).join("")}</select></div></div>
    <span class="form-label">3. The menu</span><button type="button" class="upload-zone" id="zone">${icon("upload")}<span class="upload-zone-title">Choose photos or files</span><span class="upload-zone-description">Photos, screenshots, handwritten pages, PDF, Word (.docx) or text. Up to 10, 4 MB each.</span></button>
    <button type="button" class="btn btn-secondary small" id="uCam">${icon("camera")}Take a photo</button><div id="uFiles"></div>
    <label class="form-label" for="uT">Or paste the text</label><textarea class="form-textarea" id="uT" rows="4" placeholder="First Night: gefilte fish, chicken soup…">${esc(was?.text || "")}</textarea>
    <p class="hint">Your book opens for anyone who has its web address, so uploaded menus can be seen there too.</p>`,
    foot: `<button class="btn btn-secondary" id="uHand">Type it in myself</button><button class="btn btn-primary" id="uGo">Read the menu</button>` });
  const q = s.q; if (y === UNK) q("#uY").value = UNK; wireHoliday(s, "uH");
  const add = (list) => {
    const bad = list.filter((f) => !(OK.test(f.name) || /^image\/|pdf$/.test(f.type))), big = list.filter((f) => !isImage(f) && f.size > MAX);
    files = [...files, ...list.filter((f) => !bad.includes(f) && !big.includes(f))].slice(0, 10);
    s.err(bad.length ? "Can't use “" + bad[0].name + "”. Use photos, PDF, Word (.docx) or text files." : big.length ? "“" + big[0].name + "” is over 4 MB. Take photos of its pages instead." : ""); paint();
  };
  const paint = () => { q("#uFiles").innerHTML = files.map((f, i) => `<div class="upload-file-row">${isImage(f) ? `<img src="${URL.createObjectURL(f)}" alt="">` : icon("file-text")}<span>${esc(f.name)}</span><button class="btn-icon plain" data-rm="${i}" aria-label="Remove ${esc(f.name)}">${icon("x")}</button></div>`).join(""); s.qa("[data-rm]").forEach((b) => (b.onclick = () => { files.splice(+b.dataset.rm, 1); paint(); })); };
  paint();
  q("#zone").onclick = () => pickFiles("image/*,.pdf,.docx,.txt", false, add); q("#uCam").onclick = () => pickFiles("image/*", true, add);
  for (const t of ["dragover", "dragleave", "drop"]) q("#zone").addEventListener(t, (e) => { e.preventDefault(); q("#zone").classList.toggle("drag-over", t === "dragover"); if (t === "drop") add([...e.dataTransfer.files]); });
  const base = () => ({ holiday: q("#uH").value, year: q("#uY").value, files, text: q("#uT").value.trim() });
  q("#uHand").onclick = () => { const b = base(); s.close(); review(b, {}); };
  q("#uGo").onclick = () => {
    const b = base(); if (!files.length && !b.text) return s.err("Choose a file or paste the menu first.");
    s.close();
    readJob(async (slow) => {
      try { const x = await readable(files.slice(0, 6)); return { menu: (await read("/api/extract-menu", { images: x.images, pdfs: x.pdfs, text: (b.text + "\n" + x.text).trim() }, slow)).menu, skipped: files.length > 6 }; }
      // Reading failed: carry on by hand, with the files still attached.
      catch (e) { return { menu: {}, failed: e.message }; }
    }, () => {}, "menu", (d) => review(b, d.menu || {}, d.failed || (d.skipped ? "Only the first 6 files were read. All of them will be kept with the menu." : "")));
  };
}

/* ---------- finding the recipe a dish probably is ---------- */
const wordsOf = (t) => new Set(String(t).toLowerCase().replace(/\[\?\]/g, "").split(/[^\p{L}]+/u).map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w)).filter((w) => w.length > 2 && !/^(with|and|the|for|easy|best|homemade|recipe|our|over)$/.test(w)));
export function suggest(name) {
  const a = wordsOf(name); if (!a.size) return [];
  return S.recipes.map((r) => { const b = wordsOf(r.title); let n = 0; a.forEach((w) => b.has(w) && n++); return { r, n: n / Math.max(1, (a.size + b.size) / 2), all: n === a.size }; }).filter((x) => x.n >= 0.45 || x.all).sort((x, y) => y.n - x.n).slice(0, 4).map((x) => ({ r: x.r, sure: x.n >= 0.99 }));
}

/* ---------- check and correct ---------- */
function review(b, x, trouble = "") {
  const num = (v) => (Number(v) > 0 ? Number(v) : 0), text = (v) => (typeof v === "string" ? v : "");
  const mk = (d = {}) => { const name = text(d.name).trim(), hit = suggest(name)[0]; return { id: newId(), name, course: COURSES.some((c) => c[0] === d.course) ? d.course : "", planned: num(d.amount), memo: text(d.note), recipeId: hit?.sure ? hit.r.id : "" }; };
  const meals = (Array.isArray(x.meals) ? x.meals : []).map((m) => ({ id: newId(), name: text(m?.name), dishes: (Array.isArray(m?.dishes) ? m.dishes : []).map(mk).filter((d) => d.name) })).filter((m) => m.name || m.dishes.length);
  if (!meals.length) meals.push({ id: newId(), name: "", dishes: [mk()] });
  const unclear = Array.isArray(x.unclear) ? x.unclear.map(String).filter(Boolean) : [], blank = !x.meals;
  const year = b.year !== UNK ? b.year : /^\d{4}$/.test(x.year) ? x.year : UNK;
  const urls = b.files.filter(isImage).map((f) => URL.createObjectURL(f));
  const s = sheet({ title: blank ? "Type in the menu" : "Check the menu", guard: true, cls: "wide tall", body: `<form id="rF">
    ${trouble ? `<div class="notice">${icon("info")}<span>${esc(trouble)}${blank ? " Your files will still be kept with the menu." : ""}</span></div>` : ""}
    ${blank ? "" : `<div class="notice">${icon("info")}<span>${unclear.length ? "Please check these, they were hard to read: <b>" + esc(unclear.join(", ")) + "</b>" : "Nothing is saved yet. Fix anything that was read wrong."}</span></div>`}
    ${urls.length || b.text ? `<details class="scope"><summary>Compare with the original</summary>${urls.map((u) => `<img class="page-img" src="${u}" alt="Original page">`).join("")}${b.text ? `<p class="pre">${esc(b.text)}</p>` : ""}</details>` : ""}
    <label class="form-label" for="rT">Menu name</label><input class="form-input" id="rT" value="${esc((b.holiday === "Other" ? "Menu" : b.holiday) + (year === UNK ? " (year unknown)" : " " + year))}" required>
    <div class="form-row three"><div><label class="form-label" for="rD">Date (if known)</label><input class="form-input" id="rD" type="date" value="${esc(/^\d{4}-\d\d-\d\d$/.test(x.date) ? x.date : "")}"></div><div><label class="form-label" for="rA">Adults</label><input class="form-input" id="rA" type="number" min="0" value="${num(x.adults) || (!num(x.kids) && num(x.guests)) || ""}"></div><div><label class="form-label" for="rK">Children</label><input class="form-input" id="rK" type="number" min="0" value="${num(x.kids) || ""}"></div></div>
    <div id="rM"></div><button type="button" class="btn btn-secondary small" id="rAdd">${icon("plus")}Add a meal</button>
    <label class="form-label" for="rN">Notes and preparation</label><textarea class="form-textarea" id="rN" rows="4">${esc(text(x.notes))}</textarea></form>`,
    foot: `<button class="btn btn-secondary" data-close>Cancel</button><button class="btn btn-primary" form="rF" id="rG">Save menu</button>` });
  const q = s.q;
  const link = (d) => { const l = suggest(d.name), r = rById(d.recipeId); return `<select class="form-select link-to" data-k="recipeId" aria-label="Recipe for this dish"><option value="">No recipe linked${l.length && !r ? ` (${l.length} possible)` : ""}</option>${r && !l.some((o) => o.r.id === r.id) ? `<option value="${esc(r.id)}" selected>${esc(r.title)}</option>` : ""}${l.map((o) => `<option value="${esc(o.r.id)}" ${o.r.id === d.recipeId ? "selected" : ""}>${esc(o.r.title)}</option>`).join("")}<optgroup label="All recipes">${[...S.recipes].sort((a, c) => a.title.localeCompare(c.title)).map((o) => `<option value="${esc(o.id)}">${esc(o.title)}</option>`).join("")}</optgroup></select>`; };
  const paint = () => { const y = s.body.scrollTop; q("#rM").innerHTML = meals.map((m, i) => `<fieldset class="review-meal"><div class="review-row"><input class="form-input strong" data-meal="${i}" value="${esc(m.name)}" placeholder="Meal, e.g. First Night" aria-label="Meal name"><button type="button" class="btn-icon plain" data-delmeal="${i}" aria-label="Remove meal">${icon("trash-2")}</button></div>
    ${m.dishes.map((d, j) => `<div class="review-dish" data-d="${i}.${j}"><div class="review-row"><input class="form-input${/\[\?\]/.test(d.name) ? " unsure" : ""}" data-k="name" value="${esc(d.name)}" placeholder="Dish" aria-label="Dish"><button type="button" class="btn-icon plain" data-deldish aria-label="Remove dish">${icon("x")}</button></div><div class="review-row"><select class="form-select" data-k="course" aria-label="Course"><option value="">Course</option>${COURSES.map(([k, l]) => `<option value="${k}" ${k === d.course ? "selected" : ""}>${l}</option>`).join("")}</select><span class="link-slot">${link(d)}</span></div>${d.memo ? `<input class="form-input" data-k="memo" value="${esc(d.memo)}" aria-label="Note">` : ""}</div>`).join("")}
    <button type="button" class="link" data-adddish="${i}">+ Add a dish</button></fieldset>`).join(""); s.body.scrollTop = y; };
  paint();
  q("#rM").addEventListener("input", (e) => { const t = e.target; if (t.dataset.meal !== undefined) { meals[t.dataset.meal].name = t.value; return; } const box = t.closest("[data-d]"); if (!box) return; const [i, j] = box.dataset.d.split("."), d = meals[i].dishes[j]; d[t.dataset.k] = t.value; if (t.dataset.k === "name") t.classList.toggle("unsure", /\[\?\]/.test(t.value)); if (t.dataset.k === "recipeId" && t.value && !d.course) { d.course = guessCourse(rById(t.value)); box.querySelector("[data-k=course]").value = d.course; } });
  q("#rM").addEventListener("change", (e) => { const t = e.target, box = t.closest("[data-d]"); if (box && t.dataset.k === "name") { const [i, j] = box.dataset.d.split("."); box.querySelector(".link-slot").innerHTML = link(meals[i].dishes[j]); } });
  q("#rM").addEventListener("click", (e) => { const t = e.target.closest("button"); if (!t) return; if (t.dataset.adddish !== undefined) { meals[t.dataset.adddish].dishes.push(mk()); paint(); [...q("#rM").querySelectorAll(`[data-d^="${t.dataset.adddish}."] [data-k=name]`)].pop().focus(); } else if (t.dataset.delmeal !== undefined) { meals.splice(+t.dataset.delmeal, 1); paint(); } else if (t.dataset.deldish !== undefined) { const [i, j] = t.closest("[data-d]").dataset.d.split("."); meals[i].dishes.splice(+j, 1); paint(); } });
  q("#rAdd").onclick = () => { meals.push({ id: newId(), name: "", dishes: [mk()] }); paint(); };
  const kept = new Map(), id = newId();
  q("#rF").onsubmit = (e) => { e.preventDefault(); busy(q("#rG"), async () => {
    q("#rG").textContent = b.files.length ? "Saving files…" : "Saving…";
    try {
      for (const f of b.files) if (!kept.has(f)) { let blob = f, name = f.name; if (isImage(f) && (f.size > MAX || !/^image\/(jpeg|png|webp)$/.test(f.type))) { blob = await shrink(f, 2600, 0.88); name = name.replace(/\.\w+$/, "") + ".jpg"; } kept.set(f, await upload("/api/file", blob, { "x-file-name": encodeURIComponent(name) })); }
      if (b.text && !kept.has("text")) kept.set("text", await upload("/api/file", new Blob([b.text], { type: "text/plain" }), { "x-file-name": "Pasted%20menu.txt" }));
      const adults = +q("#rA").value || 0, kids = +q("#rK").value || 0, used = meals.filter((m) => m.name.trim() || m.dishes.some((d) => d.name.trim() || d.recipeId)), split = used.length > 1 || !!used[0]?.name.trim();
      await saveMenu({ id, title: q("#rT").value.trim(), holiday: b.holiday, year, date: q("#rD").value, adults, kids, guests: adults + kids, notes: q("#rN").value, attachments: [...kept.values()],
        meals: split ? used.map((m, i) => ({ id: m.id, name: m.name.trim() || "Meal " + (i + 1) })) : [],
        dishes: used.flatMap((m) => m.dishes.filter((d) => d.name.trim() || d.recipeId).map((d) => ({ id: d.id, name: d.name.replace(/\s*\[\?\]/g, "").trim(), recipeId: d.recipeId, course: d.course, planned: d.planned, memo: d.memo, mealId: split ? m.id : "" }))) });
      s.close(); go("menu-" + id); toast("Menu saved, with its original.");
    } finally { q("#rG") && (q("#rG").textContent = "Save menu"); }
  }, s.err); };
}

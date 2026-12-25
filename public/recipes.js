// The recipe collection, a single recipe, and cooking mode.
import { S, $, esc, store, icon, frac, val, scaleLine, lines, plural, fmtDay, book, api, upload, img, dishPhoto, originals, adjustedText, sheet, confirmSheet, busy, toast, copy, SMART, KINDS, kind, dietLabel, cats, catIcon, favs, favBtn, go } from "./core.js";
import { openEditor, saveFields } from "./editor.js";
import { shopRecipe } from "./lists.js";
import { onMenusHtml } from "./menus.js";

export const filter = { q: "", cat: "", fav: false, kind: "", recent: false };
let allCats = false;
export const mults = {};
export const from = { menu: "" };
export const TAGS = [["loved", "Loved it"], ["again", "Make again"], ["tweak", "Needs changes"], ["never", "Don't make again"]];
const TAGNAME = Object.fromEntries(TAGS);
const TOPICS = [["", "General note"], ["swap", "Substitution"], ["adjust", "Adjustment"], ["family", "Family preferences"], ["success", "How it came out"], ["freeze", "Freezing"], ["next", "For next time"]];
const TOPICNAME = Object.fromEntries(TOPICS);

/* ---------- collection ---------- */
export const card = (r) => {
  const p = dishPhoto(r), tag = (r.log || []).find((n) => n.tag)?.tag;
  return `<article class="recipe-card">
    <a class="card-link" href="#recipe-${esc(r.id)}" aria-label="${esc(r.title)}"></a>
    ${p ? img(p, 480, "recipe-image") : `<div class="recipe-image placeholder">${icon(catIcon(r.category))}</div>`}
    <div class="recipe-card-body"><h3 class="recipe-card-title">${esc(r.title)}</h3>
      <div class="recipe-meta"><span>${esc(r.category)}</span>${r.time ? `<span class="t">${icon("clock")}${esc(r.time)}</span>` : ""}</div>
      <div class="recipe-meta labels">${dietLabel(r)}${tag ? `<span class="verdict ${tag}">${esc(TAGNAME[tag])}</span>` : ""}</div></div>
    ${favBtn(r)}</article>`;
};
const haystack = (r) => [r.title, r.ingredients, r.category, (r.tags || []).join(" "), r.notes, r.credit, KINDS[kind(r)], (r.log || []).map((n) => n.text).join(" "),
  SMART.filter((s) => s[3] && s[2](r)).map((s) => s[3]).join(" "), S.menus.filter((m) => m.dishes.some((d) => d.recipeId === r.id)).map((m) => m.holiday + " " + m.title).join(" ")].join(" ").toLowerCase();
export function matches(r, q) { const h = haystack(r); return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => h.includes(w)); }

export function paintHome(page, favPage) {
  if (favPage) Object.assign(filter, { fav: true }); else if (filter.fav && page.dataset.screen === "favorites") filter.fav = false;
  page.innerHTML = `
    <div class="page-head"><div><h1>${favPage ? "Favorites" : "My Recipes"}</h1><p class="sub" id="count"></p></div></div>
    <div class="search-row"><label class="recipe-search">${icon("search")}<input id="q" type="search" placeholder="Search recipes, ingredients, notes…" aria-label="Search recipes" autocomplete="off" value="${esc(filter.q)}"></label>
      <button class="btn-icon cam" data-cam aria-label="Take a photo of a recipe">${icon("camera")}</button></div>
    <div class="filter-bar" id="chips" role="group" aria-label="Quick filters"></div>
    <div id="results"></div>`;
  $("q").oninput = (e) => { filter.q = e.target.value; results(favPage); };
  $("chips").onclick = (e) => {
    const b = e.target.closest("[data-f]"); if (!b) return;
    const [k, v] = b.dataset.f.split(":");
    if (k === "all") Object.assign(filter, { fav: !!favPage, kind: "", cat: "", recent: false });
    else if (k === "fav") filter.fav = !filter.fav;
    else if (k === "recent") filter.recent = !filter.recent;
    else if (k === "kind") filter.kind = filter.kind === v ? "" : v;
    else filter.cat = filter.cat === "s:" + v ? "" : "s:" + v;
    results(favPage);
  };
  results(favPage);
}
function results(favPage) {
  const f = filter, chip = (id, label, on) => `<button class="filter-chip${on ? " active" : ""}" data-f="${id}" aria-pressed="${on}">${esc(label)}</button>`;
  const any = f.q || f.cat || f.kind || f.recent || (f.fav && !favPage);
  const bar = $("chips"), x = bar.scrollLeft;
  bar.innerHTML = chip("all", "All", !any) + (favPage ? "" : chip("fav", "Favorites", f.fav)) + chip("recent", "Recently Added", f.recent) +
    Object.entries(KINDS).map(([k, l]) => chip("kind:" + k, l, f.kind === k)).join("") + SMART.map(([k, l]) => chip("smart:" + k, l, f.cat === "s:" + k)).join("");
  bar.scrollLeft = x;
  const smart = f.cat.startsWith("s:") ? SMART.find((s) => s[0] === f.cat.slice(2)) : null;
  let list = S.recipes.filter((r) => (!f.fav || favs.has(r.id)) && (!f.kind || kind(r) === f.kind) && (!f.cat || (smart ? smart[2](r) : r.category === f.cat)) && (!f.q.trim() || matches(r, f.q)));
  const newest = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);
  if (f.recent) list = list.sort(newest).slice(0, 40); else list.sort((a, b) => a.title.localeCompare(b.title));
  const cs = cats(), view = store.get("rb-view", "grid");
  $("count").textContent = favPage ? plural(favs.size && S.recipes.filter((r) => favs.has(r.id)).length, "recipe") + " saved on this device" : plural(S.recipes.length, "recipe") + " in " + plural(cs.length, "category", "categories");
  const catCard = (c) => `<button class="category-card${f.cat === c ? " active" : ""}" data-cat="${esc(c)}" aria-pressed="${f.cat === c}"><span class="category-icon">${icon(catIcon(c))}</span><span class="category-name">${esc(c)}</span><span class="category-count">${S.recipes.filter((r) => r.category === c).length}</span></button>`;
  const home = !favPage && !f.q && !f.fav && !f.recent && !f.kind && !smart;
  const recent = !any && !favPage && S.recipes.length > 12 ? [...S.recipes].sort(newest).slice(0, 6) : [];
  const name = f.recent ? "Recently added" : smart ? smart[1] : f.cat ? f.cat : favPage ? "" : any ? "Results" : "All recipes";
  $("results").innerHTML = `
    ${home && cs.length > 1 ? `<section><div class="section-header"><h2>Categories</h2>${cs.length > 8 ? `<button class="link" id="moreCats">${allCats ? "Show fewer" : "Show all " + cs.length}</button>` : ""}</div><div class="category-grid${allCats ? " all" : ""}" id="cats">${cs.map(catCard).join("")}</div></section>` : ""}
    ${recent.length ? `<section><div class="section-header"><h2>Recently added</h2></div><div class="recent-row">${recent.map(card).join("")}</div></section>` : ""}
    <section><div class="section-header"><h2>${esc(name)}${any || favPage ? ` <span class="n">${list.length}</span>` : ""}</h2><div class="head-tools">
      ${any ? `<button class="btn btn-secondary small" id="clear">${icon("x")}Clear</button>` : ""}
      <div class="view-toggle" role="group" aria-label="View"><button data-view="grid" aria-pressed="${view === "grid"}" aria-label="Grid view">${icon("layout-grid")}</button><button data-view="list" aria-pressed="${view === "list"}" aria-label="List view">${icon("list")}</button></div></div></div>
    ${list.length ? `<div class="${view === "list" ? "recipe-list" : "recipe-grid"}">${list.map(card).join("")}</div>`
      : `<div class="empty">${icon(favPage && !any ? "heart" : "search")}<h3>${favPage && !any ? "No favorites yet" : S.recipes.length ? "No recipes match" : "Your book is empty"}</h3><p>${favPage && !any ? "Tap the heart on any recipe to keep it here." : S.recipes.length ? "Try a different word, or clear the filters." : "Add your first recipe from a photo, a link, or by typing it."}</p></div>`}</section>`;
  $("results").onclick = (e) => {
    const c = e.target.closest("[data-cat]"), v = e.target.closest("[data-view]");
    if (c) { f.cat = f.cat === c.dataset.cat ? "" : c.dataset.cat; results(favPage); if (f.cat) document.querySelector("#results section:last-child").scrollIntoView({ behavior: "smooth", block: "start" }); }
    else if (v) { store.set("rb-view", v.dataset.view); results(favPage); }
    else if (e.target.closest("#clear")) { Object.assign(f, { q: "", cat: "", kind: "", recent: false, fav: !!favPage }); $("q").value = ""; results(favPage); }
    else if (e.target.closest("#moreCats")) { allCats = !allCats; results(favPage); }
  };
}

/* ---------- which ingredients each step uses, so you don't have to scroll up while cooking ---------- */
const STOP = new Set("a an and or of the for to into with in on at as by plus about optional taste divided more extra fresh large medium small whole cold warm hot room temperature chopped diced minced sliced melted softened beaten packed sifted finely roughly cup cups tablespoon tablespoons teaspoon teaspoons tbsp tsp oz ounce ounces lb lbs pound pounds g gram grams kg ml l liter liters can".split(" "));
function stem(w) {
  w = w.toLowerCase().replace(/[^a-z֐-׿]/g, "");
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 4 && /(oes|ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}
const words = (t) => String(t).split(/[\s,;:.()\/–-]+/).map(stem).filter((w) => w.length > 1);
function stepAmounts(steps, ings) {
  const items = [];
  ings.forEach((x, i) => {
    if (x.header || !x.amount) return;
    const label = x.rest.replace(/\([^)]*\)/g, " ").split(",")[0].replace(/\s+/g, " ").trim();
    const core = words(label).filter((w) => !STOP.has(w));
    if (core.length) items.push({ i, amount: x.amount, pack: x.pack, label, head: core[core.length - 1], toks: new Set(words(x.rest)) });
  });
  const used = new Set();
  return steps.map((st) => {
    if (isSec(st)) return [];
    const EXC = /\b(except|without|but not|reserving|saving)\b[^.;]*/gi;
    const excluded = new Set(words((st.match(EXC) || []).join(" ")));
    const text = st.replace(EXC, " ");
    if (/\b(everything|all (of )?the ingredients|all ingredients)\b/i.test(text)) { items.forEach((it) => { if (!excluded.has(it.head)) used.add(it.i); }); return []; }
    const sw = new Set(words(text)), groups = {};
    for (const it of items) if (sw.has(it.head)) (groups[it.head] ||= []).push(it);
    const picks = Object.values(groups).filter((g) => g.some((it) => !used.has(it.i)) || g.length > 1).map((g) => {
      const score = (it) => [...it.toks].filter((t) => sw.has(t)).length, best = Math.max(...g.map(score)), top = g.filter((it) => score(it) === best);
      return top.find((it) => !used.has(it.i)) || top[0];
    });
    picks.forEach((p) => used.add(p.i));
    // When the step already says how much ("add 3/4 cup flour", "half of the flour", "the rest of the sugar"),
    // the full amount from the list would be wrong there.
    const toks = text.toLowerCase().split(/[\s,;:.()]+/), PART = /^(half|rest|remaining|some|third|quarter|reserved|leftover|more|little)$/;
    const told = (it) => toks.some((w, k) => stem(w) === it.head && toks.slice(Math.max(0, k - 5), k).some((x) => /^[\d½⅓⅔¼¾⅛]/.test(x) || PART.test(x)));
    return picks.filter((p) => !told(p)).sort((a, b) => a.i - b.i);
  });
}
const isSec = (s) => /:$/.test(s) && s.length < 50;
// How much of a store package an amount is, e.g. 2 cups powdered sugar ≈ ½ box (a 1-lb box holds about 3¾ cups, per Domino).
const PACKS = [[/\b(powdered|confectioners?'?|icing|10-?x)\b.*\bsugar\b/i, 3.75, "box", "boxes"]];
function packHint(x) {
  if (!x || x.cups == null || x.cups < 0.2) return "";
  const p = PACKS.find(([re]) => re.test(x.rest)); if (!p) return "";
  const n = Math.round((x.cups / p[1]) * 4) / 4;
  return n ? "≈ " + frac(n) + " " + (n > 1 ? p[3] : p[2]) : "";
}
export const scaled = (r, m) => lines(r.ingredients).map((l) => scaleLine(l, m)).filter(Boolean).map((x) => (x.header ? x : { ...x, pack: packHint(x), stuck: m !== 1 && !x.amount && /\d|[½⅓⅔¼¾⅛]/.test(x.rest) }));
export const curMult = (r) => mults[r.id] || 1;

/* ---------- cooking checkmarks: only about cooking, kept for a day on this device ---------- */
const DAY = 864e5;
function checksOf(r) {
  const all = store.get("rb-cook", {}), c = all[r.id];
  return c && Date.now() - c.at < DAY ? { i: new Set(c.i), s: new Set(c.s) } : { i: new Set(), s: new Set() };
}
function saveChecks(r, c) {
  const all = store.get("rb-cook", {});
  for (const k in all) if (Date.now() - all[k].at > DAY) delete all[k];
  if (c.i.size || c.s.size) all[r.id] = { at: Date.now(), i: [...c.i], s: [...c.s] }; else delete all[r.id];
  store.set("rb-cook", all);
}
export const forget = (id) => { delete mults[id]; const all = store.get("rb-cook", {}); delete all[id]; store.set("rb-cook", all); };

const ingHtml = (ings, ch) => ings.map((x, i) => x.header ? `<h3 class="ing-section">${esc(x.header)}</h3>`
  : `<label class="ingredient-row${ch.i.has(i) ? " checked" : ""}"><input type="checkbox" data-i="${i}" ${ch.i.has(i) ? "checked" : ""}><span class="ingredient-text">${x.amount ? `<span class="ingredient-quantity">${esc(x.amount)}</span> ` : ""}${esc(x.rest)}${x.pack ? ` <span class="pack">(${esc(x.pack)})</span>` : ""}${x.stuck ? ' <span class="stuck">original amount, not scaled</span>' : ""}</span></label>`).join("");
const progHtml = (ings, ch) => { const n = ings.filter((x) => !x.header).length, d = ings.filter((x, i) => !x.header && ch.i.has(i)).length; return `<div class="progress-row"><span>${d} of ${n} used</span><button class="link" data-reset ${d || ch.s.size ? "" : "hidden"}>Reset checkmarks</button></div><div class="progress-track"><div class="progress-fill" style="width:${n ? (d / n) * 100 : 0}%"></div></div>`; };
function stepsHtml(r, ings, ch) {
  const st = lines(r.steps), uses = stepAmounts(st, ings); let k = 0;
  return st.map((s, i) => isSec(s) ? `<h3 class="ing-section">${esc(s.replace(/:$/, ""))}</h3>` : `<button type="button" class="direction-step${ch.s.has(i) ? " done" : ""}" data-s="${i}" aria-pressed="${ch.s.has(i)}"><span class="step-number"><b>${++k}</b>${icon("check")}</span><span class="step-text">${esc(s)}${uses[i].length ? `<span class="uses">${uses[i].map((u) => `<span class="use"><b>${esc(u.amount)}</b> ${esc(u.label)}</span>`).join("")}</span>` : ""}</span></button>`).join("");
}
function wireChecks(root, r, ings) {
  const ch = checksOf(r);
  const prog = () => root.querySelectorAll("[data-prog]").forEach((p) => (p.innerHTML = progHtml(ings, ch)));
  prog();
  root.addEventListener("change", (e) => { const c = e.target.closest("[data-i]"); if (!c) return; const i = +c.dataset.i; c.checked ? ch.i.add(i) : ch.i.delete(i); c.closest(".ingredient-row").classList.toggle("checked", c.checked); saveChecks(r, ch); prog(); });
  root.addEventListener("click", (e) => {
    const s = e.target.closest("[data-s]");
    if (s) { const i = +s.dataset.s; ch.s.has(i) ? ch.s.delete(i) : ch.s.add(i); s.classList.toggle("done"); s.setAttribute("aria-pressed", ch.s.has(i)); saveChecks(r, ch); prog(); }
    if (e.target.closest("[data-reset]")) { ch.i.clear(); ch.s.clear(); saveChecks(r, ch); root.querySelectorAll("[data-i]").forEach((c) => { c.checked = false; c.closest(".ingredient-row").classList.remove("checked"); }); root.querySelectorAll("[data-s]").forEach((x) => { x.classList.remove("done"); x.setAttribute("aria-pressed", "false"); }); prog(); }
  });
}

/* ---------- one recipe ---------- */
const MULTS = [[1 / 3, "⅓×"], [0.5, "½×"], [1, "1×"], [1.5, "1½×"], [2, "2×"], [3, "3×"]];
let customOpen = "";
export function paintRecipe(page, r) {
  const m = curMult(r), serv = r.servings * m, ch = checksOf(r), ings = scaled(r, m), unit = r.yieldLabel || "servings";
  const src = /^https?:\/\//.test(r.source || "") ? r.source : "", p = dishPhoto(r), orig = originals(r);
  const on = (v) => Math.abs(m - v) < 1e-6, custom = !MULTS.some(([v]) => on(v)), backMenu = from.menu && S.menus.some((x) => x.id === from.menu);
  page.innerHTML = `<article class="recipe-detail">
    <button class="btn btn-ghost back" id="backBtn">${icon("chevron-left")}${backMenu ? "Back to menu" : "All recipes"}</button>
    ${p ? img(p, 1200, "recipe-hero", r.title) : ""}
    <header class="recipe-detail-header"><h1>${esc(r.title)}</h1>
      <div class="recipe-meta">${dietLabel(r)}<span>${esc(r.category)}</span>${r.time ? `<span class="t">${icon("clock")}${esc(r.time)}</span>` : ""}<span class="t">${icon("users")}${esc(frac(r.servings))} ${esc(unit)}</span></div>
      ${r.credit ? `<p class="credit">${src ? `<a href="${esc(src)}" target="_blank" rel="noopener">${esc(r.credit)}</a>` : esc(r.credit)}</p>` : ""}
      ${r.adjusted ? `<p class="adjusted">${icon("square-pen")}${esc(adjustedText(r))}</p>` : ""}
      ${(r.tags || []).length ? `<div class="tags">${r.tags.map((t) => `<button class="tag" data-tagq="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : ""}</header>
    <div class="recipe-actions">
      <button class="btn btn-primary" id="cookBtn">${icon("chef-hat")}Start cooking</button>
      <button class="btn btn-accent" id="shopBtn">${icon("shopping-basket")}Add to shopping list</button>
      <button class="btn btn-secondary${favs.has(r.id) ? " is-fav" : ""}" data-fav="${esc(r.id)}" aria-pressed="${favs.has(r.id)}">${icon("heart")}${favs.has(r.id) ? "Favorite" : "Save"}</button>
      <button class="btn btn-secondary" id="shareBtn">${icon("share-2")}Share</button>
      <button class="btn btn-secondary" id="editBtn">${icon("pencil")}Edit</button>
      <button class="btn btn-secondary" id="printBtn">${icon("printer")}Print</button>
      ${orig.length ? `<button class="btn btn-secondary" id="origBtn">${icon("image")}See original</button>` : ""}
    </div>
    <section class="quantity-panel" aria-label="Recipe size"><div class="quantity-options">${MULTS.map(([v, l]) => `<button class="quantity-option${on(v) ? " active" : ""}" data-m="${v}" aria-pressed="${on(v)}">${l}</button>`).join("")}<button class="quantity-option${custom ? " active" : ""}" id="customBtn" aria-pressed="${custom}">${custom ? esc(frac(m)) + "×" : "Custom"}</button></div>
      ${customOpen === r.id ? `<form class="custom-row" id="customF"><label for="cIn">Multiply by</label><input class="form-input" id="cIn" inputmode="decimal" placeholder="e.g. 2 1/2" value="${custom ? esc(frac(m)) : ""}"><button class="btn btn-primary">Set</button></form>` : ""}
      <div class="stepper"><span>Makes</span><button class="btn-icon" id="sMinus" aria-label="Fewer">−</button><input id="sIn" class="form-input" inputmode="text" value="${esc(frac(serv))}" aria-label="${esc(unit)}"><button class="btn-icon" id="sPlus" aria-label="More">+</button><span>${esc(unit)}</span></div>
      ${m !== 1 ? `<p class="hint">Showing ${esc(frac(m))}× the saved recipe, which stays as it is. Oven temperature and cooking times aren't changed, and a different pan size may need more or less time.</p>` : ""}</section>
    <div class="recipe-detail-grid">
      <section class="content-panel"><h2>Ingredients</h2><div data-prog></div><div class="ingredients">${ingHtml(ings, ch)}</div></section>
      <div class="stack"><section class="content-panel"><h2>Directions</h2>${stepsHtml(r, ings, ch)}</section>
        ${r.notes ? `<section class="content-panel"><h2>Recipe notes</h2><p class="pre">${esc(r.notes)}</p></section>` : ""}
        ${onMenusHtml(r)}
        <section class="content-panel no-print" id="log">${notesHtml(r)}</section>
        ${src ? `<p class="src">Original recipe: <a href="${esc(src)}" target="_blank" rel="noopener">${esc(src.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60))}</a></p>` : ""}
        <button class="btn btn-ghost danger-text no-print" id="delBtn">${icon("trash-2")}Delete recipe</button></div>
    </div></article>`;
  const again = () => { const y = scrollY; paintRecipe(page, r); scrollTo(0, y); };
  const setM = (v) => { if (v > 0) mults[r.id] = Math.max(0.05, Math.min(50, v)); again(); };
  wireChecks(page.firstElementChild, r, ings);
  $("backBtn").onclick = () => go(backMenu ? "menu-" + from.menu : "");
  page.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { customOpen = ""; setM(+b.dataset.m); }));
  $("customBtn").onclick = () => { customOpen = customOpen === r.id ? "" : r.id; again(); $("cIn")?.focus(); };
  if ($("customF")) $("customF").onsubmit = (e) => { e.preventDefault(); const v = val($("cIn").value) || parseFloat($("cIn").value); if (!(v > 0)) { toast("Type a number, like 2½ or 1/4."); return; } customOpen = ""; setM(v); };
  const step = r.servings >= 4 ? 1 : 0.5;
  $("sMinus").onclick = () => setM(Math.max(step, Math.ceil(serv / step - 1 - 1e-6) * step) / r.servings);
  $("sPlus").onclick = () => setM(Math.floor(serv / step + 1 + 1e-6) * step / r.servings);
  $("sIn").onchange = (e) => { const v = val(e.target.value) || parseFloat(e.target.value); if (v > 0) setM(v / r.servings); else e.target.value = frac(serv); };
  page.querySelectorAll("[data-tagq]").forEach((b) => (b.onclick = () => { Object.assign(filter, { q: b.dataset.tagq, cat: "", fav: false, kind: "", recent: false }); go(""); }));
  $("cookBtn").onclick = () => cook(r, again);
  $("shopBtn").onclick = () => shopRecipe(r, curMult(r));
  $("shareBtn").onclick = () => shareSheet(r);
  $("editBtn").onclick = () => openEditor(r);
  $("printBtn").onclick = () => print();
  if ($("origBtn")) $("origBtn").onclick = () => originalSheet(r);
  $("delBtn").onclick = () => delRecipe(r);
  wireNotes(r, again);
}
export function originalSheet(r) {
  const o = originals(r);
  const s = sheet({ title: "Original recipe", cls: "wide", body: `<p class="hint">The photo this recipe was read from. Tap it to zoom in.</p>${r.adjusted ? `<div class="notice">${icon("info")}<span>${esc(adjustedText(r))}. The saved recipe is different from this original on purpose.</span></div>` : ""}${o.map((u) => `<figure class="original"><a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Original of ${esc(r.title)}"></a><button class="btn btn-secondary small" data-dish="${esc(u)}">This is a photo of the food. Use it as the picture</button></figure>`).join("")}` });
  s.qa("[data-dish]").forEach((b) => (b.onclick = () => busy(b, async () => { const u = b.dataset.dish; await saveFields(r, { photo: u, photoKind: "dish", originals: o.filter((x) => x !== u) }); s.close(); dispatchEvent(new Event("repaint")); toast("Now showing as the recipe's picture."); })));
}
async function delRecipe(r) {
  if (!(await confirmSheet("Delete this recipe?", `“${r.title}” will be removed from your book for everyone who uses it.`, "Delete"))) return;
  busy(null, async () => {
    await book({ action: "delete", id: r.id }); go("");
    toast("Deleted “" + r.title + "”", "Undo", () => busy(null, async () => { await book({ action: "save", recipe: r }); dispatchEvent(new Event("repaint")); toast("Restored."); }));
  });
}

/* ---------- personal notes and voice notes, kept apart from the recipe itself ---------- */
let draft = { id: "", tag: "", topic: "", text: "", blob: null, url: "", secs: 0 }, rec = null;
function resetDraft(id) { if (draft.url) URL.revokeObjectURL(draft.url); draft = { id, tag: "", topic: "", text: "", blob: null, url: "", secs: 0 }; }
function notesHtml(r) {
  if (draft.id !== r.id && !rec) resetDraft(r.id);
  return `<h2>Our notes</h2><p class="hint">Your own changes and reminders. The recipe above stays as written.</p>
    ${(r.log || []).length ? `<ul class="notes-list">${r.log.map((n) => `<li><div class="note-head"><span>${n.tag ? `<span class="verdict ${esc(n.tag)}">${esc(TAGNAME[n.tag] || "")}</span>` : ""}${n.topic ? `<span class="topic">${esc(TOPICNAME[n.topic] || "")}</span>` : ""}${esc(fmtDay(n.at))}</span><button class="link" data-del="${esc(n.id)}">Delete</button></div>${n.text ? `<p class="pre">${esc(n.text)}</p>` : ""}${/^\/api\/photo\/[a-z0-9-]+$/.test(n.audio || "") ? `<audio controls preload="none" src="${esc(n.audio)}"></audio>` : ""}</li>`).join("")}</ul>` : ""}
    <div class="note-form"><div class="chip-row">${TAGS.map(([k, l]) => `<button type="button" class="filter-chip${draft.tag === k ? " active" : ""}" data-tag="${k}" aria-pressed="${draft.tag === k}">${l}</button>`).join("")}</div>
      <label class="form-label" for="noteTopic">What's it about?</label><select class="form-select" id="noteTopic">${TOPICS.map(([k, l]) => `<option value="${k}" ${draft.topic === k ? "selected" : ""}>${l}</option>`).join("")}</select>
      <textarea class="form-textarea" id="noteText" rows="3" aria-label="Note" placeholder="e.g. Kids loved it. Next time use less sugar.">${esc(draft.text)}</textarea>
      <div class="rec"><button class="btn ${rec ? "btn-danger" : "btn-secondary"}" id="recBtn">${rec ? 'Stop recording <span id="recT">0:00</span>' : icon("mic") + (draft.blob ? "Record again" : "Voice note")}</button>${draft.blob ? `<audio controls src="${esc(draft.url)}"></audio><button class="link" id="recDrop">Remove recording</button>` : ""}<button class="btn btn-primary" id="noteSave">Save note</button></div></div>`;
}
function wireNotes(r, again) {
  const keep = () => { draft.text = $("noteText").value; draft.topic = $("noteTopic").value; };
  const log = $("log");
  log.querySelectorAll("[data-tag]").forEach((b) => (b.onclick = () => { keep(); draft.tag = draft.tag === b.dataset.tag ? "" : b.dataset.tag; again(); }));
  $("noteText").oninput = keep; $("noteTopic").onchange = keep;
  $("recBtn").onclick = async () => {
    keep();
    if (rec) { rec.mr.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast("This browser can't record audio. You can use your keyboard's mic button instead."); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast("Microphone is blocked. Allow it for this site in your browser settings."); return; }
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
    const mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined), chunks = [], started = Date.now();
    const back = () => { if (location.hash === "#recipe-" + r.id) again(); };
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop()); clearInterval(rec?.timer); rec = null;
      const blob = new Blob(chunks, { type: (mr.mimeType || type || "audio/webm").split(";")[0] });
      if (draft.url) URL.revokeObjectURL(draft.url);
      Object.assign(draft, { blob, url: URL.createObjectURL(blob), secs: Math.round((Date.now() - started) / 1000) });
      back();
    };
    mr.start(1000);
    rec = { mr, timer: setInterval(() => { const t = Math.round((Date.now() - started) / 1000); if ($("recT")) $("recT").textContent = Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); if (t >= 300) mr.stop(); }, 500) };
    again();
  };
  if ($("recDrop")) $("recDrop").onclick = () => { keep(); URL.revokeObjectURL(draft.url); Object.assign(draft, { blob: null, url: "", secs: 0 }); again(); };
  $("noteSave").onclick = (e) => {
    keep();
    if (rec) { toast("Stop the recording first."); return; }
    if (!draft.text.trim() && !draft.blob && !draft.tag) { toast("Pick a label, type something, or record a voice note."); return; }
    busy(e.currentTarget, async () => {
      const audio = draft.blob ? (await upload("/api/photo", draft.blob)).url : "";
      await book({ action: "add-note", id: r.id, note: { tag: draft.tag, topic: draft.topic, text: draft.text.trim(), audio, secs: draft.secs, at: Date.now() } });
      resetDraft(r.id); dispatchEvent(new Event("repaint")); toast("Note saved.");
    });
  };
  log.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
    if (!(await confirmSheet("Delete this note?", "This can't be undone.", "Delete"))) return;
    busy(b, async () => { await book({ action: "delete-note", id: r.id, noteId: b.dataset.del }); dispatchEvent(new Event("repaint")); toast("Note deleted."); });
  }));
}

/* ---------- sharing ---------- */
function recipeText(r, noLink) {
  const m = curMult(r); let k = 0;
  const ing = scaled(r, m).map((x) => (x.header ? "\n" + x.header + ":" : "• " + (x.amount ? x.amount + " " : "") + x.rest + (x.pack ? " (" + x.pack + ")" : ""))).join("\n");
  const st = lines(r.steps).map((s) => (isSec(s) ? "\n" + s : ++k + ". " + s)).join("\n");
  return `${r.title}\nMakes ${frac(r.servings * m)} ${r.yieldLabel || "servings"}${m !== 1 ? ` (${frac(m)}× the original)` : ""}${r.time ? " · " + r.time : ""}${r.adjusted ? "\n" + adjustedText(r) : ""}\n\nINGREDIENTS\n${ing}\n\nDIRECTIONS\n${st}${r.notes ? "\n\nNOTES\n" + r.notes : ""}${r.credit ? "\n\n" + r.credit + (r.source ? " – " + r.source : "") : ""}${noLink ? "" : `\n\n${location.origin}/#recipe-${r.id}`}`;
}
function shareSheet(r) {
  const url = location.origin + "/#recipe-" + r.id, phone = /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent);
  const way = (id, ic, t, d) => `<button class="way" data-w="${id}">${icon(ic)}<span><b>${t}</b><span>${d}</span></span></button>`;
  const s = sheet({ title: "Share recipe", cls: "small", body: `<div class="ways">${way("link", "link", navigator.share ? "Share a link" : "Copy a link", "Anyone with it can open the recipe")}${way("sms", "message-square", "Send as a text", "The whole recipe written out")}${way("copy", "copy", "Copy the recipe", "Paste it into WhatsApp or an email")}</div>` });
  s.el.addEventListener("click", async (e) => {
    const w = e.target.closest("[data-w]")?.dataset.w; if (!w) return;
    s.close();
    if (w === "copy" || (w === "sms" && !phone)) copy(recipeText(r, w === "sms"), "Recipe copied. Paste it where you like.");
    else if (w === "sms") location.href = "sms:" + (/iPhone|iPad|iPod/i.test(navigator.userAgent) ? "&" : "?") + "body=" + encodeURIComponent(recipeText(r, true));
    else {
      if (navigator.share) { try { await navigator.share({ title: r.title, text: r.title + " – from my recipe book", url }); return; } catch (err) { if (err.name === "AbortError") return; } }
      copy(url, "Link copied.");
    }
  });
}

/* ---------- cooking mode ---------- */
let wake = null, wantWake = false;
async function setWake(on) {
  wantWake = on;
  try { if (on && !wake) { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => { wake = null; }); } else if (!on && wake) { await wake.release(); wake = null; } }
  catch { wantWake = false; toast("This phone won't keep the screen on here."); return false; }
  return on;
}
document.addEventListener("visibilitychange", () => { if (wantWake && !wake && document.visibilityState === "visible") setWake(true); });
function cook(r, done) {
  const m = curMult(r), ings = scaled(r, m), ch = checksOf(r), can = "wakeLock" in navigator;
  const d = document.createElement("dialog"); d.className = "cooking-mode"; d.setAttribute("aria-label", "Cooking mode");
  d.innerHTML = `<div class="cook-head"><div><h1>${esc(r.title)}</h1><p>${esc(frac(r.servings * m))} ${esc(r.yieldLabel || "servings")}${m !== 1 ? ` · ${esc(frac(m))}×` : ""}</p></div><button class="btn btn-secondary" data-exit>${icon("x")}Exit</button></div>
    <div class="cook-tabs" role="tablist"><button role="tab" data-t="i" aria-selected="true">Ingredients</button><button role="tab" data-t="s" aria-selected="false">Directions</button></div>
    <div class="cook-body"><section data-p="i"><div data-prog></div>${ingHtml(ings, ch)}</section><section data-p="s" hidden>${stepsHtml(r, ings, ch)}${r.notes ? `<h3 class="ing-section">Recipe notes</h3><p class="pre">${esc(r.notes)}</p>` : ""}</section></div>
    ${can ? `<label class="cook-wake"><input type="checkbox" id="wakeIn"> Keep the screen on</label>` : ""}`;
  document.body.append(d); d.showModal();
  wireChecks(d, r, ings);
  const body = d.querySelector(".cook-body"), pos = { i: 0, s: 0 }; let cur = "i";
  d.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { pos[cur] = body.scrollTop; cur = b.dataset.t; d.querySelectorAll("[data-t]").forEach((x) => x.setAttribute("aria-selected", x === b)); d.querySelectorAll("[data-p]").forEach((x) => (x.hidden = x.dataset.p !== cur)); body.scrollTop = pos[cur]; }));
  if (can) { const w = d.querySelector("#wakeIn"); w.checked = true; setWake(true).then((ok) => (w.checked = !!ok)); w.onchange = async () => { w.checked = await setWake(w.checked); }; }
  d.querySelector("[data-exit]").onclick = () => d.close();
  d.addEventListener("close", () => { if (wantWake || wake) setWake(false); d.remove(); done(); });
}

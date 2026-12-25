// Shopping lists: choosing what to buy from a recipe or a menu, the lists themselves, and sending one to Notes.
import { S, $, esc, store, icon, lists, book, plural, rById, sheet, confirmSheet, askSheet, busy, toast, copy, download, go, saveMenu, today } from "./core.js";
import { itemsFrom, mergeInto, amountOf, setAmount, byAisle, listText, AISLES } from "./shopping.js";

/* ---------- have it / need to buy ---------- */
const rowsHtml = (items, have) => byAisle(items).map(([a, l]) => `<div class="shopping-group"><h3 class="shopping-group-title">${a}</h3><div class="shopping-selection">${l.map((i) => {
  const need = !have.has(i.key), from = [...new Set(i.sources.map((s) => s.title))];
  return `<div class="shopping-item${need ? " is-needed" : ""}"><input type="checkbox" data-need="${esc(i.id)}" ${need ? "checked" : ""} aria-label="Need to buy ${esc(i.name)}">
    <div class="shopping-item-details"><div class="shopping-item-name">${esc(i.name)}</div><div class="shopping-item-source">${esc(from.length > 1 ? i.sources.map((s) => s.title + ": " + s.text).join(" · ") : i.sources.map((s) => s.text).join(" + "))}</div></div>
    <input class="form-input qty" data-qty="${esc(i.id)}" value="${esc(amountOf(i))}" placeholder="Amount" aria-label="Amount of ${esc(i.name)}"><button class="${need ? "need-badge" : "have-badge"}" data-flip="${esc(i.id)}">${need ? "Need to buy" : "Have it"}</button></div>`; }).join("")}</div></div>`).join("");

// opts: title, top (extra html above), build() → { items, refs, kept }, before() runs before saving
function shopSheet(opts) {
  const memKey = "rb-have-" + opts.mem, have = new Set(store.get(memKey, ["water"]));
  const open = S.lists.filter((l) => !l.archived).sort((a, b) => b.updatedAt - a.updatedAt);
  let items = [], refs = [], edits = new Map(), dest = open[0]?.id || "new", replace = true;
  const s = sheet({ title: opts.title, guard: true, cls: "wide tall", body: `${opts.top || ""}<div class="select-row"><span id="nSel" aria-live="polite"></span><span><button class="link" data-all="1">Select all</button><button class="link" data-all="0">Deselect all</button></span></div><div id="rows"></div>`,
    foot: `<div class="dest"><label class="form-label" for="dest">Add to</label><select class="form-select" id="dest">${open.map((l) => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join("")}<option value="new">New list…</option></select><input class="form-input" id="newName" placeholder="Name, e.g. Shabbos" aria-label="Name of the new list" value="${esc(opts.name || "")}"></div>
      <label class="again" id="again" hidden><input type="checkbox" checked> <span>Already on this list. Update it instead of adding it twice</span></label>
      <div class="foot-row"><button class="btn btn-secondary" id="toNotes">${icon("share-2")}Notes</button><button class="btn btn-primary" id="addGo">Add to list</button></div>` });
  const q = s.q, needed = () => items.filter((i) => !have.has(i.key));
  const foot = () => {
    const n = needed().length; q("#nSel").textContent = n + " of " + items.length + " to buy";
    q("#addGo").disabled = !items.length; q("#toNotes").disabled = !n; q("#newName").hidden = dest !== "new";
    const l = S.lists.find((x) => x.id === dest); q("#again").hidden = !(l && l.items.some((i) => i.sources.some((x) => refs.includes(x.ref))));
    q("#addGo").textContent = dest === "new" ? "Create list" : "Add to list";
  };
  const paint = () => { const y = s.body.scrollTop; q("#rows").innerHTML = items.length ? rowsHtml(items, have) : `<p class="hint">Nothing to buy here yet.</p>`; s.body.scrollTop = y; foot(); };
  const rebuild = () => { const b = opts.build(); refs = b.refs; items = b.items.map((i) => (edits.has(i.key + i.kind) ? setAmount(i, edits.get(i.key + i.kind)) : i)); paint(); };
  s.rebuild = rebuild;
  q("#dest").value = dest;
  q("#dest").onchange = (e) => { dest = e.target.value; foot(); if (dest === "new") q("#newName").focus(); };
  q("#again input").onchange = (e) => (replace = e.target.checked);
  const flip = (id) => { const i = items.find((x) => x.id === id); have.has(i.key) ? have.delete(i.key) : have.add(i.key); paint(); };
  q("#rows").addEventListener("click", (e) => { const f = e.target.closest("[data-flip]"); if (f) flip(f.dataset.flip); });
  q("#rows").addEventListener("change", (e) => { const t = e.target; if (t.dataset.need) flip(t.dataset.need); else if (t.dataset.qty) { const k = items.findIndex((x) => x.id === t.dataset.qty); edits.set(items[k].key + items[k].kind, t.value); items[k] = setAmount(items[k], t.value); t.value = amountOf(items[k]); } });
  s.qa("[data-all]").forEach((b) => (b.onclick = () => { items.forEach((i) => (b.dataset.all === "1" ? have.delete(i.key) : have.add(i.key))); paint(); }));
  const settle = () => store.set(memKey, [...have]);
  q("#toNotes").onclick = () => { settle(); exportSheet(opts.name || opts.title, needed()); };
  q("#addGo").onclick = (e) => {
    const name = q("#newName").value.trim(), pick = needed();
    if (dest === "new" && !name) { q("#newName").focus(); return s.err("Give the new list a name."); }
    if (!pick.length && !(dest !== "new" && !q("#again").hidden && replace)) return s.err("Tick at least one thing you need to buy.");
    busy(e.currentTarget, async () => {
      settle(); await opts.before?.();
      const twice = !q("#again").hidden && !replace;
      const d = await lists(dest === "new" ? { action: "create", name, items: pick } : { action: "add", id: dest, items: pick, refs: twice ? [] : [...refs, ...(opts.gone?.(dest) || [])] });
      const id = d.id || dest, l = S.lists.find((x) => x.id === id); s.close();
      toast(plural(pick.length, "item") + " on “" + l.name + "”.", "Open list", () => go("list-" + id));
    }, s.err);
  };
  rebuild();
  return s;
}
export function shopRecipe(r, m) {
  const ref = "r:" + r.id;
  shopSheet({ title: "Shopping for " + r.title, mem: r.id, name: "", build: () => ({ refs: [ref], items: mergeInto([], itemsFrom(r.ingredients, m, { ref, recipeId: r.id, title: r.title })) }) });
}
export function shopMenu(menu, onlyMeal) {
  const mealName = (id) => menu.meals.find((x) => x.id === id)?.name || (menu.meals.length ? "Not in a meal yet" : "The menu");
  const groups = [...menu.meals.map((x) => x.id), ""].map((id) => [id, menu.dishes.filter((d) => d.mealId === id)]).filter(([, l]) => l.length);
  const on = new Set(menu.dishes.filter((d) => onlyMeal === undefined || d.mealId === onlyMeal).map((d) => d.id)), typed = {};
  const nameOf = (d) => rById(d.recipeId)?.title || d.name || "Dish";
  const loose = (d) => !rById(d.recipeId);
  const build = () => {
    const items = [], refs = [];
    for (const d of menu.dishes) if (on.has(d.id)) {
      const ref = "m:" + menu.id + ":" + d.id, r = rById(d.recipeId); refs.push(ref);
      const text = r ? r.ingredients : typed[d.id] ?? d.ingredients ?? "";
      items.push(...itemsFrom(text, r && d.planned ? d.planned / r.servings : 1, { ref, recipeId: d.recipeId, menuId: menu.id, mealId: d.mealId, dishId: d.id, title: nameOf(d) }));
    }
    return { refs, items: mergeInto([], items) };
  };
  const s = shopSheet({ title: "Shopping for " + menu.title, mem: menu.id, name: menu.title, build,
    // Dishes that were taken off the menu since last time come off the list too.
    gone: (id) => [...new Set((S.lists.find((l) => l.id === id)?.items || []).flatMap((i) => i.sources).filter((x) => x.menuId === menu.id && !menu.dishes.some((d) => d.id === x.dishId)).map((x) => x.ref))],
    before: async () => { if (!Object.keys(typed).length) return; const m = structuredClone(S.menus.find((x) => x.id === menu.id)); m.dishes.forEach((d) => { if (typed[d.id] !== undefined) d.ingredients = typed[d.id]; }); await saveMenu(m); },
    top: `<details class="scope" ${groups.length > 1 || menu.dishes.some(loose) ? "open" : ""}><summary>Choose meals and dishes</summary>${groups.map(([id, l]) => `<fieldset><label class="check"><input type="checkbox" data-meal="${esc(id)}"><b>${esc(mealName(id))}</b></label>${l.map((d) => { const r = rById(d.recipeId); return `<label class="check sub"><input type="checkbox" data-dish="${esc(d.id)}" ${on.has(d.id) ? "checked" : ""}><span>${esc(nameOf(d))}${r && d.planned ? ` <span class="hint">${esc(d.planned)} ${esc(r.yieldLabel || "servings")}</span>` : ""}</span></label>${r ? "" : `<div class="loose"><p class="hint">No recipe linked. Type what you need for it, one per line.</p><textarea class="form-textarea" rows="2" data-loose="${esc(d.id)}" aria-label="Ingredients for ${esc(nameOf(d))}">${esc(d.ingredients || "")}</textarea></div>`}`; }).join("")}</fieldset>`).join("")}</details>` });
  const sync = () => s.qa("[data-meal]").forEach((c) => { const l = menu.dishes.filter((d) => d.mealId === c.dataset.meal), n = l.filter((d) => on.has(d.id)).length; c.checked = n === l.length; c.indeterminate = n > 0 && n < l.length; });
  sync();
  s.q(".scope").addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.meal !== undefined) menu.dishes.filter((d) => d.mealId === t.dataset.meal).forEach((d) => { t.checked ? on.add(d.id) : on.delete(d.id); s.q(`[data-dish="${d.id}"]`).checked = t.checked; });
    else if (t.dataset.dish) t.checked ? on.add(t.dataset.dish) : on.delete(t.dataset.dish);
    else if (t.dataset.loose) typed[t.dataset.loose] = t.value;
    sync(); s.rebuild();
  });
}

/* ---------- to Notes ---------- */
export function exportSheet(name, items) {
  const text = listText(name, items, new Date().toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })), can = !!navigator.share;
  const s = sheet({ title: "Send to Notes", body: `<p class="hint">${can ? "Tap Share and pick your Notes app. Some Notes apps let you add to a note you already have; others only make a new one." : "Copy the list, then paste it into your Notes app."}</p><pre class="export">${esc(text)}</pre>`,
    foot: `<button class="btn btn-secondary" data-x="txt">${icon("download")}Text file</button><button class="btn ${can ? "btn-secondary" : "btn-primary"}" data-x="copy">${icon("copy")}Copy</button>${can ? `<button class="btn btn-primary" data-x="share">${icon("share-2")}Share</button>` : ""}` });
  s.el.addEventListener("click", async (e) => {
    const x = e.target.closest("[data-x]")?.dataset.x;
    if (x === "txt") download(name.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() + " " + today() + ".txt", text);
    else if (x === "copy") copy(text, "Copied. Open Notes and paste.");
    else if (x === "share") { try { await navigator.share({ title: name, text }); s.close(); } catch (err) { if (err.name !== "AbortError") copy(text, "Sharing isn't available here, so it's copied instead."); } }
  });
}

/* ---------- all lists ---------- */
let showOld = false;
export async function newList() { const name = await askSheet("New shopping list", "Name", "", "Create list"); if (name) busy(null, async () => { const d = await lists({ action: "create", name }); go("list-" + d.id); }); }
export function paintLists(page) {
  const all = [...S.lists].sort((a, b) => b.updatedAt - a.updatedAt), live = all.filter((l) => !l.archived), old = all.filter((l) => l.archived);
  const card = (l) => {
    const n = l.items.length, left = l.items.filter((i) => !i.bought).length, from = [...new Set(l.items.flatMap((i) => i.sources.map((s) => s.title)))];
    return `<article class="shopping-list-card"><a class="card-link" href="#list-${esc(l.id)}" aria-label="${esc(l.name)}"></a><h3>${esc(l.name)}</h3><p class="hint">Updated ${esc(new Date(l.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }))}</p>
      <div class="progress-row"><span><b>${left}</b> ${left === 1 ? "item" : "items"} left</span><span>${n - left} of ${n} bought</span></div><div class="progress-track"><div class="progress-fill" style="width:${n ? ((n - left) / n) * 100 : 0}%"></div></div>
      ${from.length ? `<p class="from">From ${esc(from.slice(0, 3).join(", "))}${from.length > 3 ? " and " + (from.length - 3) + " more" : ""}</p>` : ""}</article>`; };
  page.innerHTML = `<div class="page-head"><div><h1>Shopping Lists</h1><p class="sub">${live.length ? plural(live.length, "list") : "Nothing to buy yet"}</p></div><button class="btn btn-primary" id="newL">${icon("plus")}New list</button></div>
    ${live.length ? `<div class="shopping-list-grid">${live.map(card).join("")}</div>` : `<div class="empty">${icon("shopping-basket")}<h3>No shopping lists</h3><p>Open a recipe or a holiday menu and tap “shopping list”, or start one yourself.</p></div>`}
    ${old.length ? `<div class="section-header"><h2>Archived</h2><button class="link" id="oldL">${showOld ? "Hide" : "Show " + old.length}</button></div>${showOld ? `<div class="shopping-list-grid">${old.map(card).join("")}</div>` : ""}` : ""}`;
  $("newL").onclick = newList;
  if ($("oldL")) $("oldL").onclick = () => { showOld = !showOld; paintLists(page); };
}

/* ---------- one list ---------- */
export function paintList(page, l) {
  const left = l.items.filter((i) => !i.bought), done = l.items.filter((i) => i.bought), n = l.items.length;
  const row = (i) => { const from = [...new Set(i.sources.map((s) => s.title))]; return `<div class="shopping-item${i.bought ? " purchased" : ""}"><input type="checkbox" id="it-${esc(i.id)}" data-b="${esc(i.id)}" ${i.bought ? "checked" : ""}><label class="shopping-item-details" for="it-${esc(i.id)}"><span class="shopping-item-name">${esc([amountOf(i), i.name].filter(Boolean).join(" "))}</span>${i.note ? `<span class="shopping-item-note">${esc(i.note)}</span>` : ""}${from.length ? `<span class="shopping-item-source">${esc(from.join(", "))}</span>` : ""}</label><button class="btn-icon plain no-print" data-e="${esc(i.id)}" aria-label="Edit ${esc(i.name)}">${icon("pencil")}</button></div>`; };
  page.innerHTML = `<div class="list-page"><button class="btn btn-ghost back" id="lBack">${icon("chevron-left")}All lists</button>
    <div class="page-head"><div><h1>${esc(l.name)}</h1><p class="sub">${n ? `${left.length} of ${n} left to buy` : "Empty list"}${l.archived ? " · Archived" : ""}</p></div></div>
    <div class="progress-track"><div class="progress-fill" style="width:${n ? (done.length / n) * 100 : 0}%"></div></div>
    <div class="recipe-actions"><button class="btn btn-primary" id="lOut">${icon("share-2")}Send to Notes</button><button class="btn btn-secondary" id="lPrint">${icon("printer")}Print</button><button class="btn btn-secondary" id="lMore">${icon("ellipsis")}More</button></div>
    <form class="add-line no-print" id="lineF"><input class="form-input" id="lineI" placeholder="Add an item, e.g. 2 bags flour" aria-label="Add an item" autocomplete="off" enterkeyhint="done"><button class="btn btn-accent" aria-label="Add item">${icon("plus")}Add</button></form>
    ${byAisle(left).map(([a, x]) => `<section class="shopping-group"><h2 class="shopping-group-title">${a}</h2><div class="shopping-selection">${x.map(row).join("")}</div></section>`).join("")}
    ${n && !left.length ? `<div class="empty">${icon("check-check")}<h3>All done</h3><p>Everything on this list is bought.</p></div>` : !n ? `<div class="empty">${icon("shopping-basket")}<h3>Nothing here yet</h3><p>Type an item above, or open a recipe and add its ingredients.</p></div>` : ""}
    ${done.length ? `<section class="shopping-group bought"><div class="section-header"><h2 class="shopping-group-title">Bought</h2><button class="link no-print" id="lClear">Clear bought items</button></div><div class="shopping-selection">${done.map(row).join("")}</div></section>` : ""}</div>`;
  const now = () => S.lists.find((x) => x.id === l.id), again = () => { const y = scrollY, x = now(); if (x) { paintList(page, x); scrollTo(0, y); } };
  $("lBack").onclick = () => go("lists");
  $("lPrint").onclick = () => print();
  $("lOut").onclick = () => exportSheet(l.name, now().items);
  $("lineF").onsubmit = (e) => { e.preventDefault(); const t = $("lineI").value.trim(); if (!t) return; busy(e.submitter, async () => { await lists({ action: "add-line", id: l.id, text: t }); again(); $("lineI").focus(); }); };
  if ($("lClear")) $("lClear").onclick = async () => { if (await confirmSheet("Clear bought items?", plural(done.length, "item") + " will be removed from this list.", "Clear")) busy(null, async () => { await lists({ action: "clear-bought", id: l.id }); again(); }); };
  // Ticking shows right away; if saving fails (no signal in the shop) it goes back and says so.
  page.querySelectorAll("[data-b]").forEach((c) => (c.onchange = async () => {
    const it = now().items.find((x) => x.id === c.dataset.b); it.bought = c.checked; const want = c.checked; again();
    try { await lists({ action: "bought", id: l.id, itemId: it.id, bought: want }); } catch (e) { const x = now()?.items.find((y) => y.id === it.id); if (x) x.bought = !want; again(); toast(e.message); }
  }));
  page.querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => editItem(l.id, now().items.find((x) => x.id === b.dataset.e), again)));
  $("lMore").onclick = () => {
    const way = (id, ic, t) => `<button class="way one" data-w="${id}">${icon(ic)}<b>${t}</b></button>`;
    const s = sheet({ title: l.name, cls: "small", body: `<div class="ways">${way("rename", "pencil", "Rename")}${way("recipe", "book-open", "Add another recipe")}${way("dup", "copy", "Duplicate")}${way("arch", "archive", l.archived ? "Move back to my lists" : "Archive")}${way("del", "trash-2", "Delete")}</div>` });
    s.el.addEventListener("click", async (e) => {
      const w = e.target.closest("[data-w]")?.dataset.w; if (!w) return; s.close();
      if (w === "rename") { const name = await askSheet("Rename list", "Name", l.name, "Save"); if (name) busy(null, async () => { await lists({ action: "rename", id: l.id, name }); again(); }); }
      if (w === "recipe") { go(""); toast("Open a recipe, then tap “Add to shopping list”."); }
      if (w === "dup") busy(null, async () => { const d = await lists({ action: "duplicate", id: l.id }); go("list-" + d.id); toast("Copied, with nothing ticked off."); });
      if (w === "arch" && (l.archived || (await confirmSheet("Archive this list?", "It moves out of the way. You can bring it back any time.", "Archive", false)))) busy(null, async () => { await lists({ action: "archive", id: l.id, archived: !l.archived }); go("lists"); });
      if (w === "del" && (await confirmSheet("Delete this list?", `“${l.name}” and its ${plural(n, "item")} will be gone for good.`, "Delete"))) busy(null, async () => { await lists({ action: "delete", id: l.id }); go("lists"); toast("List deleted."); });
    });
  };
}
function editItem(listId, i, done) {
  const s = sheet({ title: "Edit item", cls: "small", guard: true, body: `<form id="itF"><label class="form-label" for="iN">Item</label><input class="form-input" id="iN" value="${esc(i.name)}" required><div class="form-row"><div><label class="form-label" for="iA">Amount</label><input class="form-input" id="iA" value="${esc(amountOf(i))}"></div><div><label class="form-label" for="iS">Aisle</label><select class="form-select" id="iS">${AISLES.map((a) => `<option ${a === i.aisle ? "selected" : ""}>${a}</option>`).join("")}</select></div></div><label class="form-label" for="iO">Note</label><input class="form-input" id="iO" value="${esc(i.note)}" placeholder="e.g. the low-sodium one"></form>
    ${i.sources.length ? `<h3 class="ing-section">Needed for</h3><ul class="plain">${i.sources.map((x) => `<li><b>${esc(x.title)}</b>: ${esc(x.text)}</li>`).join("")}</ul>` : ""}`, foot: `<button class="btn btn-ghost danger-text" id="iD">${icon("trash-2")}Remove</button><button class="btn btn-primary" form="itF" id="iG">Save</button>` });
  s.q("#itF").onsubmit = (e) => { e.preventDefault(); busy(s.q("#iG"), async () => { await lists({ action: "edit", id: listId, itemId: i.id, name: s.q("#iN").value, amount: s.q("#iA").value, aisle: s.q("#iS").value, note: s.q("#iO").value }); s.close(); done(); }, s.err); };
  s.q("#iD").onclick = (e) => busy(e.currentTarget, async () => { await lists({ action: "remove", id: listId, itemId: i.id }); s.close(); done(); }, s.err);
}

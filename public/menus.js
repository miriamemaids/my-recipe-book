// Holiday menus: holidays, each year's menu, meals and dishes, how it went, and planning it again.
import { S, $, esc, icon, frac, plural, rById, book, saveMenu, sheet, confirmSheet, askSheet, busy, toast, copy, go, fmtDate, today, newId, KINDS, kind, SMART } from "./core.js";
import { mults, from } from "./recipes.js";
import { shopMenu } from "./lists.js";
import { openUpload } from "./upload.js";

export const HOLIDAYS = [["Shabbos", "flame"], ["Pesach", "wine"], ["Rosh Hashanah", "apple"], ["Sukkos", "tent-tree"], ["Simchas Torah", "scroll-text"], ["Shavuos", "flower-2"], ["Purim", "drama"], ["Chanukah", "sparkles"], ["Other", "star"]];
const label = (h) => (h === "Other" ? "Other Occasions" : h);
export const slug = (h) => h.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
export const allHolidays = () => { const out = HOLIDAYS.map((h) => h[0]); for (const h of [...S.holidays, ...S.menus.map((m) => m.holiday)]) if (!out.some((x) => x.toLowerCase() === h.toLowerCase())) out.splice(-1, 0, h); return out; };
// Names stay as they were saved; only what's shown on screen changes ("Main" → "Main dishes").
export const COURSES = [["Challah", "Challah / Bread"], ["Appetizer", "Appetizers"], ["Soup", "Soup"], ["Fish", "Fish"], ["Main", "Main dishes"], ["Side", "Side dishes"], ["Salad", "Salads"], ["Dessert", "Desserts"], ["Drinks", "Drinks"], ["Other", "Other"]];
const COURSENAME = Object.fromEntries(COURSES);
const STATUS = [["", "Not started", "not-started"], ["purchased", "Ingredients purchased", "purchased"], ["in-progress", "In preparation", "in-progress"], ["prepared", "Prepared", "prepared"], ["frozen", "Frozen", "frozen"], ["ready", "Ready to serve", "ready"]];
const DONE = ["prepared", "frozen", "ready"];
const VERD = [["hit", "Hit"], ["ok", "It was OK"], ["miss", "Skip next time"]], VNAME = Object.fromEntries(VERD);
const HOLI_SMART = { chanukah: "chanukah", hanukkah: "chanukah", pesach: "passover", passover: "passover", shabbos: "shabbos", "rosh hashanah": "shabbos", sukkos: "shabbos", shavuos: "shabbos", "simchas torah": "shabbos" };
const MEALS = ["Shabbos Dinner", "Shabbos Lunch", "Seudah Shlishis", "First Night", "First Day Lunch", "Second Night", "Second Day Lunch"];

export const dishName = (d) => rById(d.recipeId)?.title || d.name || "Dish";
const dishUnit = (d) => rById(d.recipeId)?.yieldLabel || "servings";
export const yearOf = (m) => (m.year === "unknown" ? "Unknown year" : m.year || (m.date || "").slice(0, 4));
const people = (m) => (m.adults || m.kids ? [m.adults && plural(m.adults, "adult"), m.kids && plural(m.kids, "child", "children")].filter(Boolean).join(", ") : m.guests ? plural(m.guests, "guest") : "");
const count = (m) => (m.adults || 0) + (m.kids || 0) || m.guests || 0;
const wentText = (m) => m.dishes.some((d) => d.verdict || d.used != null) || ["good", "bad", "next", "enjoyed", "more", "less", "frozen"].some((k) => m[k]);
const byDate = (a, b) => (b.date || (/^\d/.test(yearOf(b)) ? yearOf(b) : "")).localeCompare(a.date || (/^\d/.test(yearOf(a)) ? yearOf(a) : "")) || b.createdAt - a.createdAt;
const fresh = (id) => S.menus.find((x) => x.id === id);
const progress = (ds) => { const d = ds.filter((x) => DONE.includes(x.status)).length; return { d, n: ds.length, p: ds.length ? (d / ds.length) * 100 : 0 }; };
const bar = (g) => `<div class="progress-row"><span>${g.d} of ${plural(g.n, "dish", "dishes")} made</span></div><div class="progress-track"><div class="progress-fill" style="width:${g.p}%"></div></div>`;

/* ---------- holidays ---------- */
export function paintHolidays(page) {
  const soon = S.menus.filter((m) => m.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
  page.innerHTML = `<div class="page-head"><div><h1>Holiday Menus</h1><p class="sub">Shabbos and Yom Tov, year by year</p></div></div>
    <div class="recipe-actions"><button class="btn btn-primary" id="mNew">${icon("plus")}Plan a menu</button><button class="btn btn-accent" id="mUp">${icon("upload")}Upload Old Menu</button></div>
    ${soon.length ? `<div class="section-header"><h2>Coming up</h2></div>${soon.map(menuCard).join("")}` : ""}
    <div class="holiday-grid">${allHolidays().map((h) => { const n = S.menus.filter((m) => m.holiday === h); return `<article class="holiday-card"><a class="card-link" href="#holiday-${encodeURIComponent(slug(h))}" aria-label="${esc(label(h))}"></a><div class="holiday-icon">${icon((HOLIDAYS.find((x) => x[0] === h) || [0, "calendar-days"])[1])}</div><h3>${esc(label(h))}</h3><p class="menu-year">${n.length ? plural(n.length, "menu") : "No menus yet"}</p></article>`; }).join("")}
      <button class="holiday-card add" id="hAdd"><div class="holiday-icon">${icon("plus")}</div><h3>Add Holiday</h3><p class="menu-year">Sheva Brachos, a kiddush…</p></button></div>`;
  $("mNew").onclick = () => menuForm(null);
  $("mUp").onclick = () => openUpload("");
  $("hAdd").onclick = async () => { const name = await askSheet("Add a holiday", "Name", "", "Add"); if (name) busy(null, async () => { await book({ action: "add-holiday", name }); go("holiday-" + encodeURIComponent(slug(name))); }); };
}
const menuCard = (m) => `<article class="menu-card"><a class="card-link" href="#menu-${esc(m.id)}" aria-label="${esc(m.title)}"></a><div class="menu-card-top"><h3>${esc(m.title)}</h3>${wentText(m) ? '<span class="prep-status prepared">Notes saved</span>' : ""}</div>
  <p class="menu-year">${[fmtDate(m.date) || yearOf(m), people(m), m.meals.length ? plural(m.meals.length, "meal") : "", plural(m.dishes.length, "dish", "dishes"), m.attachments.length ? plural(m.attachments.length, "original file") : ""].filter(Boolean).map(esc).join(" · ")}</p>
  ${m.dishes.length ? `<p class="dishes">${esc(m.dishes.map(dishName).join(", "))}</p>` : ""}${m.date >= today() && m.dishes.length ? bar(progress(m.dishes)) : ""}</article>`;
export function paintHoliday(page, h) {
  const all = S.menus.filter((m) => m.holiday === h).sort(byDate), soon = all.filter((m) => m.date >= today()).reverse(), past = all.filter((m) => !(m.date >= today()));
  page.innerHTML = `<button class="btn btn-ghost back" id="hBack">${icon("chevron-left")}All holidays</button><div class="page-head"><div><h1>${esc(label(h))}</h1><p class="sub">${all.length ? plural(all.length, "menu") : "No menus yet"}</p></div></div>
    <div class="recipe-actions"><button class="btn btn-primary" id="hNew">${icon("plus")}Plan a menu</button><button class="btn btn-accent" id="hUp">${icon("upload")}Upload Old Menu</button></div>
    ${soon.length ? `<div class="section-header"><h2>Coming up</h2></div>${soon.map(menuCard).join("")}` : ""}${past.length ? `<div class="section-header"><h2>${soon.length ? "Past menus" : "Menus"}</h2></div>${past.map(menuCard).join("")}` : ""}
    ${all.length ? "" : `<div class="empty">${icon("calendar-days")}<h3>Start your ${esc(label(h))} collection</h3><p>Plan this year's menu, or upload a photo of an old one so you can use it again.</p></div>`}
    ${!all.length && S.holidays.includes(h) ? `<button class="btn btn-ghost danger-text" id="hDel">${icon("trash-2")}Remove this holiday</button>` : ""}`;
  $("hBack").onclick = () => go("menus");
  $("hNew").onclick = () => menuForm(null, h);
  $("hUp").onclick = () => openUpload(h);
  if ($("hDel")) $("hDel").onclick = () => busy(null, async () => { await book({ action: "remove-holiday", name: h }); go("menus"); });
}

/* ---------- new menu, details ---------- */
export const holidaySelect = (id, value) => `<select class="form-select" id="${id}">${allHolidays().map((h) => `<option value="${esc(h)}" ${h === value ? "selected" : ""}>${esc(label(h))}</option>`).join("")}<option value="+">Add another…</option></select>`;
export function wireHoliday(s, id, then) {
  const sel = s.q("#" + id); let was = sel.value;
  sel.onchange = async () => {
    if (sel.value === "+") { const n = await askSheet("Add a holiday", "Name", "", "Add"); if (n) sel.insertBefore(new Option(n, n), sel.lastChild); sel.value = n || was; }
    was = sel.value; then?.();
  };
}
export function menuForm(m, h) {
  const d = m || { holiday: h || "Shabbos", year: String(new Date().getFullYear()), date: "", guests: 0, adults: 0, kids: 0, notes: "" }; let touched = !!m;
  const s = sheet({ title: m ? "Menu details" : "Plan a menu", guard: true, body: `<form id="mF"><label class="form-label" for="mH">Holiday</label>${holidaySelect("mH", d.holiday)}
    <div class="form-row"><div><label class="form-label" for="mD">Date</label><input class="form-input" id="mD" type="date" value="${esc(d.date)}"></div><div><label class="form-label" for="mY">Year</label><input class="form-input" id="mY" inputmode="numeric" maxlength="4" placeholder="Unknown" value="${esc(/^\d/.test(yearOf(d)) ? yearOf(d) : "")}"></div></div>
    <label class="form-label" for="mT">Menu name</label><input class="form-input" id="mT" value="${esc(d.title || "")}" required>
    <div class="form-row"><div><label class="form-label" for="mA">Adults</label><input class="form-input" id="mA" type="number" min="0" inputmode="numeric" value="${d.adults || (!d.kids && d.guests) || ""}"></div><div><label class="form-label" for="mK">Children</label><input class="form-input" id="mK" type="number" min="0" inputmode="numeric" value="${d.kids || ""}"></div></div>
    <label class="form-label" for="mN">Reminders</label><textarea class="form-textarea" id="mN" rows="3" placeholder="e.g. Order the brisket early. Who is bringing what.">${esc(d.notes)}</textarea></form>`,
    foot: `<button class="btn btn-secondary" data-close>Cancel</button><button class="btn btn-primary" form="mF" id="mS">${m ? "Save" : "Create menu"}</button>` });
  const q = s.q, name = () => { if (!touched) q("#mT").value = [label(q("#mH").value), q("#mY").value].filter(Boolean).join(" "); };
  wireHoliday(s, "mH", name); q("#mY").oninput = name; q("#mT").oninput = () => (touched = !!q("#mT").value.trim());
  q("#mD").onchange = () => { if (q("#mD").value) q("#mY").value = q("#mD").value.slice(0, 4); name(); };
  name();
  q("#mF").onsubmit = (e) => { e.preventDefault(); busy(q("#mS"), async () => {
    const adults = +q("#mA").value || 0, kids = +q("#mK").value || 0, y = q("#mY").value.trim();
    const x = { ...(m ? keepTyped(structuredClone(fresh(m.id))) : { id: newId(), dishes: [], meals: [], attachments: [] }), title: q("#mT").value.trim(), holiday: q("#mH").value, date: q("#mD").value, year: /^\d{4}$/.test(y) ? y : "unknown", adults, kids, guests: adults + kids, notes: q("#mN").value };
    await saveMenu(x); s.close(); if (location.hash === "#menu-" + x.id) dispatchEvent(new Event("repaint")); else go("menu-" + x.id); toast(m ? "Saved." : "Menu created. Now add the meals and dishes.");
  }, s.err); };
}

/* ---------- one menu ---------- */
const order = COURSES.map((c) => c[0]);
const sorted = (ds) => [...ds].sort((a, b) => (order.indexOf(a.course) + 99) % 99 - (order.indexOf(b.course) + 99) % 99);
export function paintMenu(page, m) {
  const kinds = new Set(m.dishes.map((d) => rById(d.recipeId)).filter(Boolean).map(kind)), g = progress(m.dishes), loose = m.dishes.filter((d) => !d.mealId);
  const dish = (d) => { const r = rById(d.recipeId), st = STATUS.find((x) => x[0] === (d.status || "")) || STATUS[0], sc = r && d.planned ? d.planned / r.servings : 1; return `<div class="dish-row"><div class="dish-details"><div class="dish-name">${r ? `<a href="#recipe-${esc(r.id)}" data-open="${esc(d.id)}">${esc(r.title)}</a>` : esc(dishName(d))}</div>
      <div class="dish-note">${[d.planned ? frac(d.planned) + " " + dishUnit(d) : "", Math.abs(sc - 1) > 1e-6 ? frac(sc) + "× recipe" : "", d.recipeId && !r ? "Recipe was deleted" : !r ? "No recipe linked" : ""].filter(Boolean).map(esc).join(" · ")}</div>${d.memo ? `<div class="dish-note pre">${esc(d.memo)}</div>` : ""}${d.last ? `<div class="dish-note last">${esc(d.last)}</div>` : ""}</div>
      <select class="prep-status ${st[2]}" data-st="${esc(d.id)}" aria-label="Status of ${esc(dishName(d))}">${STATUS.map(([k, l]) => `<option value="${k}" ${k === (d.status || "") ? "selected" : ""}>${l}</option>`).join("")}</select>
      <button class="btn-icon plain no-print" data-ed="${esc(d.id)}" aria-label="Edit ${esc(dishName(d))}">${icon("pencil")}</button></div>`; };
  const meal = (id, name, ds) => `<section class="menu-meal"><div class="meal-header"><div><h3>${esc(name)}</h3>${ds.length ? `<span class="hint">${progress(ds).d} of ${ds.length} made</span>` : ""}</div>${id ? `<button class="btn-icon plain no-print" data-meal="${esc(id)}" aria-label="Change ${esc(name)}">${icon("ellipsis")}</button>` : ""}</div>
    ${[...order, ""].map((c) => { const l = ds.filter((d) => (order.includes(d.course) ? d.course : "") === c); return l.length ? `<h4 class="course">${esc(COURSENAME[c] || "Dishes")}</h4>${l.map(dish).join("")}` : ""; }).join("") || '<p class="hint">No dishes yet.</p>'}
    <button class="btn btn-secondary small no-print" data-adddish="${esc(id)}">${icon("plus")}Add dish</button></section>`;
  const area = (k, l, ph) => `<label class="form-label" for="f-${k}">${l}</label><textarea class="form-textarea" id="f-${k}" data-note="${k}" rows="2" placeholder="${esc(ph)}">${esc(m[k] || "")}</textarea>`;
  page.innerHTML = `<div class="menu-page"><button class="btn btn-ghost back" id="mBack">${icon("chevron-left")}${esc(label(m.holiday))}</button>
    <div class="page-head"><div><h1>${esc(m.title)}</h1><p class="sub">${[label(m.holiday), fmtDate(m.date) || yearOf(m), people(m)].filter(Boolean).map(esc).join(" · ")}</p></div></div>
    <div class="recipe-actions"><button class="btn btn-primary" id="mShop" ${m.dishes.length ? "" : "disabled"}>${icon("shopping-basket")}Generate Shopping List</button><button class="btn btn-accent" id="mDup">${icon("copy")}Duplicate Menu</button><button class="btn btn-secondary" id="mEdit">${icon("pencil")}Details</button><button class="btn btn-secondary" id="mCopy">${icon("share-2")}Share</button><button class="btn btn-secondary" id="mPrint">${icon("printer")}Print</button></div>
    ${m.dishes.length ? `<section class="content-panel slim">${bar(g)}</section>` : ""}
    ${m.notes ? `<section class="content-panel slim"><h2>Reminders</h2><p class="pre">${esc(m.notes)}</p></section>` : ""}
    ${kinds.has("meat") && kinds.has("dairy") ? `<div class="notice">${icon("info")}<span>This menu seems to have both meat and dairy dishes.</span></div>` : ""}
    ${m.meals.map((x) => meal(x.id, x.name, m.dishes.filter((d) => d.mealId === x.id))).join("")}
    ${loose.length || !m.meals.length ? meal("", m.meals.length ? "Not in a meal yet" : "The menu", loose) : ""}
    <button class="btn btn-secondary no-print" id="mMeal">${icon("plus")}Add a meal</button>
    ${m.attachments.length ? `<section class="content-panel no-print"><h2>Original files</h2>${m.attachments.map((a) => `<a class="upload-file-row" href="${esc(a.url)}" target="_blank" rel="noopener">${icon(/^image/.test(a.type) ? "image" : "file-text")}<span>${esc(a.name)}</span></a>`).join("")}</section>` : ""}
    ${m.dishes.length ? `<details class="content-panel after" id="after" ${wentText(m) || (m.date && m.date <= today()) ? "open" : ""}><summary><h2>After the meal</h2><span class="hint">What you used, what people liked, what to change</span></summary>
      ${sorted(m.dishes).map((d) => `<div class="fu" data-fu="${esc(d.id)}"><h3>${esc(dishName(d))}</h3><div class="nums"><label>Made<input class="form-input" type="number" min="0" step="any" inputmode="decimal" data-k="made" value="${d.made ?? ""}" placeholder="${d.planned || ""}"></label><label>Used<input class="form-input" type="number" min="0" step="any" inputmode="decimal" data-k="used" value="${d.used ?? ""}"></label><span class="hint" data-left>${esc(leftText(d.made, d.used, dishUnit(d)))}</span></div>
        <div class="chip-row">${VERD.map(([k, l]) => `<button type="button" class="filter-chip${d.verdict === k ? " active" : ""}" data-v="${k}" aria-pressed="${d.verdict === k}">${l}</button>`).join("")}</div><input class="form-input" data-k="note" value="${esc(d.note)}" aria-label="Note about ${esc(dishName(d))}" placeholder="e.g. too sweet, ran out fast"></div>`).join("")}
      ${area("good", "What worked well", "e.g. Frying in batches worked")}${area("enjoyed", "What guests enjoyed", "")}${area("bad", "What didn't work", "")}${area("more", "Make more of", "")}${area("less", "Make less of", "e.g. Half the soup")}${area("frozen", "What was frozen", "")}${area("next", "Changes for next year", "")}
      <button class="btn btn-primary" id="fuSave">Save notes</button></details>` : ""}
    <button class="btn btn-ghost danger-text no-print" id="mDel">${icon("trash-2")}Delete menu</button></div>`;
  const again = () => { const y = scrollY; paintMenu(page, fresh(m.id)); scrollTo(0, y); };
  const change = (btn, fn, err) => busy(btn, async () => { const x = keepTyped(structuredClone(fresh(m.id))); fn(x); await saveMenu(x); again(); return true; }, err);
  $("mBack").onclick = () => go("holiday-" + encodeURIComponent(slug(m.holiday)));
  $("mShop").onclick = () => shopMenu(fresh(m.id));
  $("mDup").onclick = () => duplicate(keepTyped(structuredClone(fresh(m.id))));
  $("mEdit").onclick = () => menuForm(fresh(m.id));
  $("mPrint").onclick = () => print();
  $("mCopy").onclick = async () => { const text = menuText(fresh(m.id)); if (navigator.share) { try { await navigator.share({ title: m.title, text }); return; } catch (e) { if (e.name === "AbortError") return; } } copy(text, "Menu copied."); };
  $("mDel").onclick = async () => { if (!(await confirmSheet("Delete this menu?", `“${m.title}”, its notes and its link to any original files will be removed. Your recipes stay.`, "Delete"))) return; const old = fresh(m.id); busy(null, async () => { await book({ action: "delete-menu", id: m.id }); go("menus"); toast("Deleted “" + old.title + "”", "Undo", () => busy(null, async () => { await saveMenu(old); go("menu-" + old.id); toast("Restored."); })); }); };
  $("mMeal").onclick = () => mealSheet("Add a meal", "", (name) => change(null, (x) => { const id = newId(); x.meals.push({ id, name }); if (x.meals.length === 1) x.dishes.forEach((d) => (d.mealId = id)); }));
  page.querySelectorAll("[data-adddish]").forEach((b) => (b.onclick = () => dishSheet(fresh(m.id), null, b.dataset.adddish, change)));
  page.querySelectorAll("[data-ed]").forEach((b) => (b.onclick = () => { const f = fresh(m.id); dishSheet(f, f.dishes.find((d) => d.id === b.dataset.ed), "", change); }));
  page.querySelectorAll("[data-st]").forEach((x) => (x.onchange = async () => { const typed = keepTyped(structuredClone(fresh(m.id))); try { await book({ action: "dish-status", id: m.id, dishId: x.dataset.st, status: x.value }); } catch (e) { toast(e.message); } holdTyped(typed, m.id); again(); }));
  page.querySelectorAll("[data-meal]").forEach((b) => (b.onclick = () => {
    const x = fresh(m.id), i = x.meals.findIndex((y) => y.id === b.dataset.meal), one = x.meals[i], n = x.dishes.filter((d) => d.mealId === one.id).length;
    const way = (id, ic, t, off) => `<button class="way one" data-w="${id}" ${off ? "disabled" : ""}>${icon(ic)}<b>${t}</b></button>`;
    const s = sheet({ title: one.name, cls: "small", body: `<div class="ways">${way("shop", "shopping-basket", "Shopping list for this meal", !n)}${way("name", "pencil", "Rename")}${way("up", "chevron-up", "Move up", i === 0)}${way("down", "chevron-down", "Move down", i === x.meals.length - 1)}${way("del", "trash-2", "Remove meal")}</div>` });
    s.el.addEventListener("click", async (e) => {
      const w = e.target.closest("[data-w]:not(:disabled)")?.dataset.w; if (!w) return; s.close();
      if (w === "shop") shopMenu(fresh(m.id), one.id);
      if (w === "name") mealSheet("Rename meal", one.name, (name) => change(null, (y) => (y.meals.find((z) => z.id === one.id).name = name)));
      if (w === "up" || w === "down") change(null, (y) => { const [z] = y.meals.splice(i, 1); y.meals.splice(i + (w === "up" ? -1 : 1), 0, z); });
      if (w === "del" && (!n || (await confirmSheet("Remove “" + one.name + "”?", `Its ${plural(n, "dish", "dishes")} will stay on the menu, under “Not in a meal yet”.`, "Remove")))) change(null, (y) => { y.meals = y.meals.filter((z) => z.id !== one.id); y.dishes.forEach((d) => { if (d.mealId === one.id) d.mealId = ""; }); });
    });
  }));
  // Opening a recipe from the menu sets it to the menu's amount.
  page.querySelectorAll("[data-open]").forEach((a) => (a.onclick = () => { const d = fresh(m.id).dishes.find((x) => x.id === a.dataset.open), r = rById(d?.recipeId); if (r && d.planned) mults[r.id] = d.planned / r.servings; from.menu = m.id; }));
  page.querySelectorAll("[data-fu]").forEach((box) => {
    box.querySelectorAll("[data-v]").forEach((c) => (c.onclick = () => { const on = c.classList.contains("active"); box.querySelectorAll("[data-v]").forEach((x) => { x.classList.remove("active"); x.setAttribute("aria-pressed", "false"); }); if (!on) { c.classList.add("active"); c.setAttribute("aria-pressed", "true"); } }));
    const v = (k) => box.querySelector(`[data-k=${k}]`).value, d = m.dishes.find((x) => x.id === box.dataset.fu);
    box.querySelectorAll("input[type=number]").forEach((i) => (i.oninput = () => (box.querySelector("[data-left]").textContent = leftText(v("made"), v("used"), dishUnit(d)))));
  });
  if ($("fuSave")) $("fuSave").onclick = (e) => change(e.currentTarget, () => {}).then((ok) => ok && toast("Notes saved."));
}
function leftText(a, b, unit) {
  const made = a === "" || a == null ? null : +a, used = b === "" || b == null ? null : +b;
  if (made == null || used == null || !(made > 0)) return "";
  return used > made ? "Used more than made?" : made - used ? frac(made - used) + " " + unit + " left over" : "All gone!";
}
// Whatever is typed under "After the meal" goes along with every save, so nothing typed is lost.
function keepTyped(m) {
  if (!$("after") || location.hash !== "#menu-" + m.id) return m;
  document.querySelectorAll("[data-fu]").forEach((box) => {
    const d = m.dishes.find((x) => x.id === box.dataset.fu); if (!d) return;
    const v = (k) => box.querySelector(`[data-k=${k}]`).value;
    d.made = v("made") === "" ? null : +v("made"); d.used = v("used") === "" ? null : +v("used"); d.note = v("note").trim(); d.verdict = box.querySelector("[data-v].active")?.dataset.v || "";
  });
  document.querySelectorAll("[data-note]").forEach((t) => (m[t.dataset.note] = t.value));
  return m;
}
function holdTyped(t, id) { const i = S.menus.findIndex((x) => x.id === id); if (i < 0) return; const now = S.menus[i]; t.dishes.forEach((d) => { const n = now.dishes.find((x) => x.id === d.id); if (n) d.status = n.status; }); S.menus[i] = t; }
function mealSheet(title, value, done) {
  const s = sheet({ title, cls: "small", body: `<form id="meF"><label class="form-label" for="meI">Meal</label><input class="form-input" id="meI" value="${esc(value)}" placeholder="e.g. Second Night" autocomplete="off"><div class="chip-row">${MEALS.map((x) => `<button type="button" class="filter-chip" data-x>${x}</button>`).join("")}</div></form>`, foot: `<button class="btn btn-secondary" data-close>Cancel</button><button class="btn btn-primary" form="meF">Save</button>` });
  s.qa("[data-x]").forEach((b) => (b.onclick = () => (s.q("#meI").value = b.textContent)));
  s.q("#meF").onsubmit = (e) => { e.preventDefault(); const v = s.q("#meI").value.trim(); if (v) { s.close(); done(v); } };
}

/* ---------- a dish ---------- */
export function guessCourse(r) {
  const t = (r.category + " " + (r.tags || []).join(" ") + " " + r.title).toLowerCase();
  return /challah(?! kugel)|\bbread\b|rolls\b/.test(t) && !/salad|kugel|pudding/.test(t) ? "Challah" : /dessert|cake|cookie|sufgan|donut|\bpie\b|brownie|ice cream/.test(t) ? "Dessert" : /soup/.test(t) ? "Soup" : /salad/.test(t) ? "Salad" : /fish|salmon|gefilte|tuna/.test(t) ? "Fish" : /side|latke|kugel|potato|rice|vegetable/.test(t) ? "Side" : /appet|dip/.test(t) ? "Appetizer" : /main|chicken|beef|brisket|meat|roast/.test(t) ? "Main" : /drink/.test(t) ? "Drinks" : "";
}
function dishSheet(m, dish, mealId, change) {
  let rid = dish?.recipeId || "", course = dish?.course || "", all = false;
  const sk = HOLI_SMART[m.holiday.toLowerCase()], smart = sk && SMART.find((x) => x[0] === sk);
  const s = sheet({ title: dish ? "Edit dish" : "Add a dish", guard: true, body: `<form id="dF"><div id="dPicked"></div><div id="dFind"><label class="recipe-search slim">${icon("search")}<input id="dQ" type="search" placeholder="Search your recipes" aria-label="Search your recipes" autocomplete="off"></label><div class="pick" id="dPick"></div>
      <label class="form-label" for="dN">Not in the book? Type the dish</label><input class="form-input" id="dN" value="${esc(dish && !dish.recipeId ? dish.name : "")}" placeholder="e.g. Fruit platter, bakery challah"></div>
    <div class="form-row"><div><label class="form-label" for="dC">Course</label><select class="form-select" id="dC"><option value="">Not set</option>${COURSES.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></div>
      <div><label class="form-label" for="dP"><span id="dU">Servings</span> to make</label><input class="form-input" id="dP" type="number" min="0" step="any" inputmode="decimal" value="${dish?.planned || ""}"></div></div><p class="hint" id="dS"></p>
    ${m.meals.length ? `<label class="form-label" for="dM">Meal</label><select class="form-select" id="dM">${m.meals.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}<option value="">Not in a meal yet</option></select>` : ""}
    <label class="form-label" for="dO">Notes</label><textarea class="form-textarea" id="dO" rows="2" placeholder="e.g. Make Wednesday and freeze">${esc(dish?.memo || "")}</textarea></form>`,
    foot: `${dish ? `<button class="btn btn-ghost danger-text" id="dX">${icon("trash-2")}Remove</button>` : '<button class="btn btn-secondary" data-close>Cancel</button>'}<button class="btn btn-primary" form="dF" id="dG">${dish ? "Save" : "Add dish"}</button>` });
  const q = s.q; q("#dC").value = course; if (q("#dM")) q("#dM").value = dish ? dish.mealId : mealId;
  const scale = (fill) => {
    const r = rById(rid), n = count(m);
    if (fill && !q("#dP").value) q("#dP").value = r ? (n && /serving|portion|people/i.test(r.yieldLabel || "servings") ? n : r.servings) : n || "";
    const u = r?.yieldLabel || "servings", p = +q("#dP").value; q("#dU").textContent = u[0].toUpperCase() + u.slice(1);
    q("#dS").textContent = r && p > 0 ? (Math.abs(p / r.servings - 1) < 1e-6 ? "That's the recipe as written." : "That's " + frac(p / r.servings) + "× the recipe, which makes " + frac(r.servings) + ".") : "";
  };
  const paint = () => {
    const r = rById(rid); q("#dFind").hidden = !!r;
    q("#dPicked").innerHTML = r ? `<div class="picked"><span><b>${esc(r.title)}</b><span class="hint">${esc(r.category)}</span></span><button type="button" class="link" id="dClear">Change</button></div>` : "";
    if (r) { q("#dClear").onclick = () => { rid = ""; paint(); scale(); }; return; }
    const t = q("#dQ").value.toLowerCase().trim(), match = S.recipes.filter((x) => !t || [x.title, x.category, (x.tags || []).join(" ")].join(" ").toLowerCase().includes(t)).sort((a, b) => a.title.localeCompare(b.title));
    const sug = smart && !t ? match.filter(smart[2]) : [], rest = match.filter((x) => !sug.includes(x)), btn = (x) => `<button type="button" data-rid="${esc(x.id)}"><span>${esc(x.title)}</span><span class="hint">${esc(x.category)} · ${KINDS[kind(x)]}</span></button>`;
    q("#dPick").innerHTML = (sug.length ? `<h4>Good for ${esc(m.holiday)}</h4>${sug.map(btn).join("")}<h4>All recipes</h4>` : "") + rest.map(btn).join("") || '<p class="hint">No recipe matches. Type the dish below instead.</p>';
  };
  paint(); scale(!dish);
  q("#dQ").oninput = paint; q("#dP").oninput = () => scale();
  q("#dQ").onkeydown = (e) => { if (e.key === "Enter") e.preventDefault(); };
  q("#dPick").onclick = (e) => { const b = e.target.closest("[data-rid]"); if (!b) return; rid = b.dataset.rid; q("#dN").value = ""; q("#dP").value = dish?.planned || ""; if (!q("#dC").value) q("#dC").value = guessCourse(rById(rid)); paint(); scale(true); };
  q("#dF").onsubmit = async (e) => {
    e.preventDefault(); const name = q("#dN").value.trim();
    if (!rid && !name) return s.err("Pick a recipe or type the dish.");
    const nd = { ...(dish || { id: newId(), status: "", made: null, used: null, verdict: "", note: "", last: "" }), recipeId: rid, name: rid ? "" : name, course: q("#dC").value, planned: +q("#dP").value || 0, memo: q("#dO").value, mealId: q("#dM") ? q("#dM").value : "" };
    if (await change(q("#dG"), (x) => { const i = x.dishes.findIndex((d) => d.id === nd.id); if (i >= 0) x.dishes[i] = { ...x.dishes[i], recipeId: nd.recipeId, name: nd.name, course: nd.course, planned: nd.planned, memo: nd.memo, mealId: nd.mealId }; else x.dishes.push(nd); }, s.err)) { s.close(); toast(dish ? "Saved." : "Added " + dishName(nd) + "."); }
  };
  if (q("#dX")) q("#dX").onclick = async () => { if (await change(q("#dX"), (x) => (x.dishes = x.dishes.filter((d) => d.id !== dish.id)), s.err)) { s.close(); toast("Removed " + dishName(dish) + "."); } };
}

/* ---------- plan it again ---------- */
function duplicate(m) {
  const y = String(new Date().getFullYear() + (m.date && m.date.slice(0, 4) >= String(new Date().getFullYear()) ? 1 : 0)), groups = [...m.meals, ...(m.dishes.some((d) => !d.mealId) ? [{ id: "", name: m.meals.length ? "Not in a meal yet" : "All dishes" }] : [])], on = new Set(groups.map((g) => g.id));
  const s = sheet({ title: "Duplicate Menu", guard: true, cls: "wide", body: `<form id="cF"><p class="hint">Makes a new, separate menu. “${esc(m.title)}” stays exactly as it is.</p><div class="form-row"><div><label class="form-label" for="cH">Holiday</label>${holidaySelect("cH", m.holiday)}</div><div><label class="form-label" for="cY">Year</label><input class="form-input" id="cY" inputmode="numeric" maxlength="4" value="${y}" required></div></div>
    <div class="form-row three"><div><label class="form-label" for="cD">Date (optional)</label><input class="form-input" id="cD" type="date"></div><div><label class="form-label" for="cA">Adults</label><input class="form-input" id="cA" type="number" min="0" inputmode="numeric" value="${m.adults || (!m.kids && m.guests) || ""}"></div><div><label class="form-label" for="cK">Children</label><input class="form-input" id="cK" type="number" min="0" inputmode="numeric" value="${m.kids || ""}"></div></div>
    ${groups.length > 1 ? `<fieldset><legend class="form-label">Meals to copy</legend>${groups.map((g) => `<label class="check"><input type="checkbox" data-g="${esc(g.id)}" checked><span>${esc(g.name)}</span></label>`).join("")}</fieldset>` : ""}
    <label class="check"><input type="checkbox" id="cN" checked><span>Bring along my notes from last time</span></label>
    <label class="form-label" for="cQ">Amounts</label><select class="form-select" id="cQ"><option value="same">Keep the same amounts</option>${count(m) ? '<option value="scale">Adjust to the new number of guests</option>' : ""}${m.dishes.some((d) => d.used > 0) ? '<option value="used">Use what was really eaten last time</option>' : ""}</select>
    <div id="cL" class="amounts"></div></form>`, foot: `<button class="btn btn-secondary" data-close>Cancel</button><button class="btn btn-primary" form="cF" id="cG">Create menu</button>` });
  const q = s.q, amt = {}, hand = new Set(), guests = () => (+q("#cA").value || 0) + (+q("#cK").value || 0);
  const paint = () => {
    const how = q("#cQ").value, k = how === "scale" && guests() ? guests() / count(m) : 1;
    q("#cL").innerHTML = m.dishes.filter((d) => on.has(d.mealId)).map((d) => { if (!hand.has(d.id)) amt[d.id] = how === "used" && d.used > 0 ? d.used : d.planned ? Math.max(1, Math.ceil(d.planned * k - 1e-6)) : 0; if (how === "same" && !hand.has(d.id)) amt[d.id] = d.planned; return `<label class="amount"><span>${esc(dishName(d))}<span class="hint">${d.planned ? "Was " + esc(frac(d.planned)) + " " + esc(dishUnit(d)) : ""}</span></span><input class="form-input" type="number" min="0" step="any" inputmode="decimal" data-a="${esc(d.id)}" value="${amt[d.id] || ""}"></label>`; }).join("");
  };
  paint(); wireHoliday(s, "cH");
  ["#cA", "#cK", "#cQ"].forEach((i) => q(i).addEventListener("input", paint));
  q("#cD").onchange = () => { if (q("#cD").value) q("#cY").value = q("#cD").value.slice(0, 4); };
  s.qa("[data-g]").forEach((c) => (c.onchange = () => { c.checked ? on.add(c.dataset.g) : on.delete(c.dataset.g); paint(); }));
  q("#cL").addEventListener("input", (e) => { const id = e.target.dataset.a; hand.add(id); amt[id] = +e.target.value || 0; });
  q("#cF").onsubmit = (e) => { e.preventDefault(); if (!/^\d{4}$/.test(q("#cY").value)) return s.err("Type the year as four digits."); if (!on.size) return s.err("Pick at least one meal."); busy(q("#cG"), async () => {
    const notes = q("#cN").checked, ids = Object.fromEntries(m.meals.map((x) => [x.id, newId()])), h = q("#cH").value;
    const said = (d) => [VNAME[d.verdict], d.used != null && d.made ? frac(d.used) + " of " + frac(d.made) + " used" : "", d.note].filter(Boolean).join(" · ");
    const old = [["next", "Change"], ["good", "Worked well"], ["enjoyed", "Guests enjoyed"], ["bad", "Didn't work"], ["more", "Make more of"], ["less", "Make less of"], ["frozen", "Was frozen"]].filter(([k]) => m[k]).map(([k, l]) => l + ": " + m[k]).join("\n");
    const x = { id: newId(), title: label(h) + " " + q("#cY").value, holiday: h, year: q("#cY").value, date: q("#cD").value, adults: +q("#cA").value || 0, kids: +q("#cK").value || 0, guests: guests(), copiedFrom: m.id, attachments: [], good: "", bad: "", next: "", enjoyed: "", more: "", less: "", frozen: "",
      notes: notes ? [m.notes, old && "From " + m.title + ":\n" + old].filter(Boolean).join("\n\n") : "", meals: m.meals.filter((g) => on.has(g.id)).map((g) => ({ id: ids[g.id], name: g.name })),
      dishes: m.dishes.filter((d) => on.has(d.mealId)).map((d) => ({ id: newId(), recipeId: d.recipeId, name: d.name, course: d.course, mealId: ids[d.mealId] || "", ingredients: d.ingredients || "", planned: amt[d.id] || 0, status: "", made: null, used: null, verdict: "", note: "", memo: notes ? d.memo || "" : "", last: notes && said(d) ? "Last time: " + said(d) : "" })) };
    await saveMenu(x); s.close(); go("menu-" + x.id); toast("New menu created. Nothing is marked as made yet.");
  }, s.err); };
}
function menuText(m) {
  const block = (ds) => sorted(ds).map((d) => "• " + dishName(d) + (d.planned ? " (" + frac(d.planned) + " " + dishUnit(d) + ")" : "")).join("\n"), loose = m.dishes.filter((d) => !d.mealId);
  return `${m.title}\n${[fmtDate(m.date), people(m)].filter(Boolean).join(" · ")}\n\n${[...m.meals.map((x) => x.name.toUpperCase() + "\n" + block(m.dishes.filter((d) => d.mealId === x.id))), loose.length ? (m.meals.length ? "OTHER\n" : "") + block(loose) : ""].filter(Boolean).join("\n\n")}${m.notes ? "\n\nREMINDERS\n" + m.notes : ""}`;
}
// On a recipe page: every menu it was on, and how it went.
export function onMenusHtml(r) {
  const hits = S.menus.filter((m) => m.dishes.some((d) => d.recipeId === r.id)).sort(byDate); if (!hits.length) return "";
  return `<section class="content-panel no-print"><h2>On your menus</h2>${hits.map((m) => { const d = m.dishes.find((x) => x.recipeId === r.id), u = r.yieldLabel || "servings"; return `<a class="on-menu" href="#menu-${esc(m.id)}"><b>${esc(m.title)}</b>${d.verdict ? `<span class="verdict ${esc(d.verdict)}">${esc(VNAME[d.verdict])}</span>` : ""}<span class="hint">${[d.made != null && d.used != null ? "Used " + frac(d.used) + " of " + frac(d.made) + " " + u : d.planned ? "Planned " + frac(d.planned) + " " + u : "", d.note].filter(Boolean).map(esc).join(" · ")}</span></a>`; }).join("")}</section>`;
}

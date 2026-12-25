// Settings and less-used tools.
import { S, $, esc, store, icon, book, lists, plural, cats, askSheet, confirmSheet, busy, toast, download, today } from "./core.js";
export function backup() { download("My Recipe Book backup " + today() + ".json", JSON.stringify({ savedAt: new Date().toISOString(), recipes: S.recipes, menus: S.menus, shoppingLists: S.lists, holidays: S.holidays, favorites: store.get("rb-favs", []) }, null, 1), "application/json"); }
export function paintSettings(page) {
  const view = store.get("rb-view", "grid"), cs = cats();
  page.innerHTML = `<div class="narrow"><div class="page-head"><h1>Settings</h1></div>
    <section class="content-panel"><h2>Recipe view</h2><p class="hint">Remembered on this device.</p><div class="chip-row">${[["grid", "Photo grid"], ["list", "Compact list"]].map(([k, l]) => `<button class="filter-chip${view === k ? " active" : ""}" data-v="${k}" aria-pressed="${view === k}">${l}</button>`).join("")}</div></section>
    <section class="content-panel"><h2>Categories</h2><p class="hint">Rename one, or give it another category's name to join them. To add a new one, type it when you edit a recipe.</p>${cs.map((c) => `<div class="set-row"><span>${esc(c)} <span class="hint">${S.recipes.filter((r) => r.category === c).length}</span></span><button class="link" data-c="${esc(c)}">Rename</button></div>`).join("")}</section>
    <section class="content-panel"><h2>Backup</h2><p class="hint">Saves your recipes, menus and lists to a file. Photos and uploaded documents aren't included.</p><button class="btn btn-secondary" id="bk">${icon("download")}Download backup</button></section>
    <section class="content-panel"><h2>Who can see this</h2><p>This book has no password. Anyone who has its web address can open, change or delete what's in it, including menus and uploaded files.</p></section>
    ${S.preview ? `<section class="content-panel"><h2>Preview</h2><p class="hint">Start over with a fresh copy of the recipes and menus in your live book.</p><button class="btn btn-secondary" id="rf">${icon("refresh-cw")}Copy from my live book again</button></section>` : ""}</div>`;
  page.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { store.set("rb-view", b.dataset.v); paintSettings(page); }));
  page.querySelectorAll("[data-c]").forEach((b) => (b.onclick = async () => {
    const from = b.dataset.c, to = await askSheet("Rename category", "New name", from, "Save"); if (!to || to === from) return;
    const twin = cs.find((c) => c.toLowerCase() === to.toLowerCase() && c !== from), n = S.recipes.filter((r) => r.category === from).length;
    if (twin && !(await confirmSheet("Join these categories?", `The ${plural(n, "recipe")} in “${from}” will move into “${twin}”.`, "Join them", false))) return;
    busy(null, async () => { await book({ action: "rename-category", from, to: twin || to }); paintSettings(page); toast(plural(n, "recipe") + " updated."); });
  }));
  $("bk").onclick = backup;
  if ($("rf")) $("rf").onclick = () => busy($("rf"), async () => { await book({ action: "refresh-preview" }); toast("Copied " + plural(S.recipes.length, "recipe") + "."); });
}

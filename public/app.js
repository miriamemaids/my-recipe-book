// Starts the page and decides which screen to show.
import { S, $, api, take, icon, toggleFav, rById, esc, sheet, go } from "./core.js";
import { paintHome, paintRecipe, from } from "./recipes.js";
import { openAdd, snap } from "./editor.js";
import { paintLists, paintList, newList } from "./lists.js";
import { paintHolidays, paintHoliday, paintMenu, allHolidays, slug } from "./menus.js";
import { openUpload } from "./upload.js";
import { paintSettings, backup } from "./settings.js";

const NAV = [["recipes", "", "My Recipes", "Recipes", "book-open"], ["menus", "menus", "Holiday Menus", "Menus", "calendar-days"], ["lists", "lists", "Shopping Lists", "Shopping", "shopping-basket"], ["favorites", "favorites", "Favorites", "Favorites", "heart"]];
const link = ([id, h, long, short, ic], cls, text) => `<a class="${cls}" href="#${h}" data-nav="${id}">${icon(ic)}<span>${text === "long" ? long : short}</span></a>`;
$("desktopNav").innerHTML = NAV.map((n) => link(n, "nav-link", "long")).join("") + link(["settings", "settings", "Settings", "", "settings"], "nav-link", "long") + `<button class="btn btn-primary" data-add>${icon("plus")}Add Recipe</button>`;
$("mobileNav").innerHTML = [link(NAV[0], "mobile-nav-item"), link(NAV[1], "mobile-nav-item"), `<button class="mobile-nav-item add" data-add><span class="plus">${icon("plus")}</span><span>Add Recipe</span></button>`, link(NAV[2], "mobile-nav-item"), link(NAV[3], "mobile-nav-item")].join("");
$("menuBtn").innerHTML = icon("menu");
$("menuBtn").onclick = () => {
  const way = (id, ic, t) => `<button class="way one" data-w="${id}">${icon(ic)}<b>${t}</b></button>`;
  const s = sheet({ title: "More", cls: "small", body: `<div class="ways">${way("up", "upload", "Upload an old menu")}${way("list", "shopping-basket", "New shopping list")}${way("bk", "download", "Download a backup")}${way("set", "settings", "Settings")}</div>` });
  s.el.addEventListener("click", (e) => { const w = e.target.closest("[data-w]")?.dataset.w; if (!w) return; s.close(); ({ up: () => openUpload(""), list: newList, bk: backup, set: () => go("settings") })[w](); });
};
document.addEventListener("click", (e) => {
  const f = e.target.closest("[data-fav]");
  if (f) { e.preventDefault(); toggleFav(f.dataset.fav); const y = scrollY; route(); scrollTo(0, y); return; }
  if (e.target.closest("[data-add]")) openAdd(); else if (e.target.closest("[data-cam]")) snap();
});

const page = $("page");
function route() {
  if (!S.loaded) return;
  const h = decodeURIComponent(location.hash.slice(1)), id = (p) => (h.startsWith(p) ? h.slice(p.length) : null);
  const r = id("recipe-") && rById(id("recipe-")), m = id("menu-") && S.menus.find((x) => x.id === id("menu-")), l = id("list-") && S.lists.find((x) => x.id === id("list-")), hol = id("holiday-") && allHolidays().find((x) => slug(x) === id("holiday-"));
  let view = "recipes", title = "";
  if (r) { paintRecipe(page, r); title = r.title; if (from.menu) view = "menus"; }
  else {
    if (!h.startsWith("recipe-")) from.menu = "";
    if (m) { paintMenu(page, m); title = m.title; view = "menus"; }
    else if (hol) { paintHoliday(page, hol); title = hol; view = "menus"; }
    else if (h === "menus" || h.startsWith("menu-") || h.startsWith("holiday-")) { paintHolidays(page); title = "Holiday Menus"; view = "menus"; }
    else if (l) { paintList(page, l); title = l.name; view = "lists"; }
    else if (h === "lists" || h.startsWith("list-")) { paintLists(page); title = "Shopping Lists"; view = "lists"; }
    else if (h === "settings") { paintSettings(page); title = "Settings"; view = "settings"; }
    else if (h === "favorites") { paintHome(page, true); title = "Favorites"; view = "favorites"; }
    else paintHome(page, false);
  }
  page.dataset.screen = view;
  document.title = title ? title + " · My Recipe Book" : "My Recipe Book";
  document.querySelectorAll("[data-nav]").forEach((a) => { const on = a.dataset.nav === view; a.classList.toggle("active", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
}
// Going back to the collection returns to where you were scrolled.
let last = location.hash; const spots = {};
addEventListener("scroll", () => { spots[last] = scrollY; }, { passive: true });
addEventListener("hashchange", () => { const was = last; last = location.hash; const y = ["", "#favorites", "#menus", "#lists"].includes(last) && /^#(recipe|menu|list|holiday)-/.test(was) ? spots[last] || 0 : 0; route(); scrollTo(0, y); });
addEventListener("repaint", () => { const y = scrollY; route(); scrollTo(0, y); });

async function load() {
  page.innerHTML = `<div class="loading"><span class="spin"></span><p>Opening your recipes…</p></div>`;
  try {
    const [b, l] = await Promise.all([api("/api/recipes"), api("/api/lists").catch(() => null)]);
    take(b); if (l) take(l); S.loaded = true; $("previewBar").hidden = !S.preview; route();
  } catch (e) {
    page.innerHTML = `<div class="empty"><h3>Can't reach your recipe book</h3><p>${esc(e.message)}</p><button class="btn btn-primary" id="retry">Try again</button></div>`; $("retry").onclick = load;
  }
}
// Coming back to the page: pick up what changed on another phone, unless something is open or being typed.
let seen = Date.now();
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible") { seen = Date.now(); return; }
  if (!S.loaded || Date.now() - seen < 60000 || document.querySelector("dialog[open]") || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
  if (location.hash.startsWith("#menu-") || location.hash.startsWith("#recipe-")) return;
  try { const [b, l] = await Promise.all([api("/api/recipes"), api("/api/lists")]); take(b); take(l); dispatchEvent(new Event("repaint")); } catch {}
});
// Clean up the old app's offline cache if this site used it before.
if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
load();

// Shared pieces: what's loaded, talking to the server, pop-up sheets, small helpers.
import { icon } from "./icons.js";
import { frac, val, scaleLine } from "./scale.js";
export { icon, frac, val, scaleLine };

export const S = { recipes: [], menus: [], lists: [], holidays: [], preview: false, loaded: false };
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const lines = (s) => String(s || "").split("\n").map((x) => x.trim()).filter(Boolean);
export const plural = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);
export const rById = (id) => S.recipes.find((r) => r.id === id);
export const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
export const fmtDate = (s) => (s ? new Date(s + "T12:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "");
export const fmtDay = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

/* ---------- server ---------- */
export async function api(path, body) {
  const opts = body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  let res;
  try { res = await fetch(path, opts); } catch { throw Object.assign(new Error("No connection. Check your internet and try again."), { status: undefined }); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong. Try again."), { status: res.status });
  return data;
}
// Some imported recipes were saved with web codes such as "Saut&eacute;". Show them properly.
const decoder = document.createElement("textarea");
const decode = (s) => (/&[a-z]+;|&#\d+;/i.test(s || "") ? ((decoder.innerHTML = s.replace(/</g, "&lt;")), decoder.value) : s);
export function take(d) {
  if (d.recipes) S.recipes = d.recipes.map((r) => ({ ...r, title: decode(r.title), ingredients: decode(r.ingredients), steps: decode(r.steps) }));
  // Menus saved before the redesign don't have these yet.
  if (d.menus) S.menus = d.menus.map((m) => ({ meals: [], attachments: [], adults: 0, kids: 0, year: "", ...m, dishes: (m.dishes || []).map((x) => ({ mealId: "", status: "", memo: "", ingredients: "", ...x })) }));
  if (d.lists) S.lists = d.lists;
  if (d.holidays) S.holidays = d.holidays;
  if (d.preview !== undefined) S.preview = d.preview;
  return d;
}
// Saves go out one at a time, and only the last answer is shown, so ticking quickly never flickers or collides.
const queue = (path) => {
  let tail = Promise.resolve(), waiting = 0;
  return (body) => {
    waiting++;
    const job = tail.then(() => api(path, body)).finally(() => waiting--).then((d) => (waiting ? d : take(d)));
    tail = job.catch(() => {});
    return job;
  };
};
export const book = queue("/api/recipes");
export const lists = queue("/api/lists");
export async function saveMenu(m) { await book({ action: "save-menu", menu: m }); return S.menus.find((x) => x.id === m.id); }

/* ---------- photos ---------- */
// The photo a recipe was read from (a card, a cookbook page) is never shown as its picture;
// it opens only when asked for. Older recipes don't say which kind they have: ones that came
// from a website have a real food photo, the rest were photographed from paper.
export const isScan = (r) => !!r.photo && (r.photoKind === "scan" || (r.photoKind !== "dish" && !r.credit && !r.source));
export const dishPhoto = (r) => (r.photo && !isScan(r) ? r.photo : "");
export const originals = (r) => [...new Set([...(r.originals || []), ...(isScan(r) ? [r.photo] : [])])];
export const adjustedText = (r) => (r.adjusted ? "Recipe adjusted" + (r.adjusted.by ? " by " + r.adjusted.by : "") + ", " + fmtDay(r.adjusted.at) : "");
// Phone-sized copies made by Netlify; falls back to the full photo if that isn't available.
export const img = (url, w, cls, alt = "") => `<img class="${cls}" src="/.netlify/images?url=${encodeURIComponent(url)}&w=${w}&q=75" data-full="${esc(url)}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
document.addEventListener("error", (e) => { const t = e.target; if (t.tagName === "IMG" && t.dataset.full) { const f = t.dataset.full; delete t.dataset.full; t.src = f; } }, true);

export async function shrink(file, max = 1600, q = 0.85) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error("That photo couldn't be opened. Try a JPEG or PNG.");
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("That photo couldn't be opened."))), "image/jpeg", q));
}
export const b64 = (blob) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
export async function upload(path, blob, headers = {}) {
  const res = await fetch(path, { method: "POST", headers: { "content-type": blob.type || "application/octet-stream", ...headers }, body: blob }).catch(() => null);
  const d = res ? await res.json().catch(() => ({})) : {};
  if (!res?.ok) throw new Error(d.error || "The upload didn't go through. Check your connection and try again.");
  return d;
}
// The reader naps when unused. Nudge it awake as soon as it looks like it will be needed.
let nudged = 0;
export async function wakeReader(path) {
  if (Date.now() - nudged < 60000) return;
  nudged = Date.now();
  for (let i = 0; i < 6; i++) { try { if ((await api(path)).ready) return; } catch {} await new Promise((r) => setTimeout(r, 1500)); }
}
export async function read(path, body, onSlow) {
  const started = Date.now();
  for (let n = 1; ; n++) {
    try { return await api(path, body); }
    catch (e) {
      const nap = e.status === 503 || e.status === 504 || (e.status === 502 && /reach/i.test(e.message));
      if (!nap || Date.now() - started > 75000) throw e;
      onSlow?.();
      await new Promise((r) => setTimeout(r, Math.min(700 * n, 4000)));
    }
  }
}

/* ---------- sheets: a dialog on computers, slides up from the bottom on phones ---------- */
export function sheet({ title, body, foot = "", cls = "", guard = false, onClose }) {
  const d = document.createElement("dialog");
  d.className = "modal " + cls;
  d.setAttribute("aria-label", title);
  d.innerHTML = `<div class="modal-header"><h2>${esc(title)}</h2><button type="button" class="btn-icon" data-close aria-label="Close">${icon("x")}</button></div>
    <div class="modal-body">${body}</div>${foot ? `<div class="modal-footer">${foot}</div>` : ""}`;
  document.body.append(d);
  const close = () => d.open && d.close();
  d.addEventListener("click", (e) => { if ((e.target === d && !guard) || e.target.closest("[data-close]")) close(); });
  d.addEventListener("close", (e) => { if (e.target !== d) return; onClose?.(); d.remove(); });
  d.showModal();
  const q = (s) => d.querySelector(s), qa = (s) => [...d.querySelectorAll(s)];
  const err = (m) => { let p = q(".err"); if (!p) { p = document.createElement("p"); p.className = "err"; p.setAttribute("role", "alert"); q(".modal-body").append(p); } p.textContent = m || ""; p.hidden = !m; if (m) p.scrollIntoView({ block: "nearest" }); };
  return { el: d, q, qa, close, err, body: q(".modal-body") };
}
export function confirmSheet(title, text, yes, danger = true) {
  return new Promise((res) => {
    let ok = false;
    const s = sheet({ title, cls: "small", body: `<p>${esc(text)}</p>`, foot: `<button class="btn btn-secondary" data-close>Cancel</button><button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-yes>${esc(yes)}</button>`, onClose: () => res(ok) });
    s.q("[data-yes]").onclick = () => { ok = true; s.close(); };
  });
}
export function askSheet(title, label, value, yes) {
  return new Promise((res) => {
    let out = null;
    const s = sheet({ title, cls: "small", body: `<form id="askF"><label class="form-label" for="askI">${esc(label)}</label><input class="form-input" id="askI" value="${esc(value)}" autocomplete="off"></form>`, foot: `<button class="btn btn-secondary" data-close>Cancel</button><button class="btn btn-primary" form="askF">${esc(yes)}</button>`, onClose: () => res(out) });
    s.q("#askI").select();
    s.q("#askF").onsubmit = (e) => { e.preventDefault(); const v = s.q("#askI").value.trim(); if (!v) return; out = v; s.close(); };
  });
}
// Runs a button's work once at a time and shows any problem as a message.
export async function busy(btn, work, onError) {
  if (btn?.disabled) return;
  if (btn) btn.disabled = true;
  try { return await work(); } catch (e) { (onError || toast)(e.message); } finally { if (btn) btn.disabled = false; }
}

let toastTimer;
export function toast(msg, label, act, keep) {
  const t = $("toast");
  t.innerHTML = `<span>${esc(msg)}</span>${label ? `<button>${esc(label)}</button>` : ""}`;
  if (label) t.querySelector("button").onclick = () => { hide(); act(); };
  const hide = () => { clearTimeout(toastTimer); try { t.hidePopover(); } catch { t.hidden = true; } };
  t.hidden = false;
  try { t.hidePopover(); } catch {} try { t.showPopover(); } catch {}
  clearTimeout(toastTimer);
  if (!keep) toastTimer = setTimeout(hide, label ? 7000 : 3500);
}

/* ---------- sharing ---------- */
export async function copy(text, done = "Copied.") {
  try { await navigator.clipboard.writeText(text); toast(done); return true; }
  catch {
    const s = sheet({ title: "Copy this", body: `<p class="hint">Select all, copy, then paste it where you want it.</p><textarea class="form-textarea" rows="12" readonly>${esc(text)}</textarea>` });
    s.q("textarea").select(); return false;
  }
}
export function download(name, text, type = "text/plain") {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" }));
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* ---------- what a recipe is ---------- */
export const mins = (t) => { const h = /(\d+(?:\.\d+)?)\s*h/i.exec(t || ""), m = /(\d+)\s*m/i.exec(t || ""); return (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0); };
const about = (r) => [r.title, r.category, (r.tags || []).join(" "), r.notes].join(" ").toLowerCase();
// Quick filters. A recipe also matches when you give it that tag yourself (e.g. "shabbos"). The last part adds other spellings to search.
export const SMART = [
  ["passover", "Pesach", (r) => /passover|pesach/.test(about(r)), "pesach passover"],
  ["shabbos", "Shabbos", (r) => /shab+[oa]s|shabbat|cholent|chulent|kugel|challah|yapchik|gefilte|kishke|yom tov/.test(about(r)), "shabbos shabbat yom tov"],
  ["chanukah", "Chanukah", (r) => /chanuk|channuk|hanuk|latke|sufgan|donut|doughnut/.test(about(r)), "chanukah hanukkah"],
  ["cookies", "Cookies", (r) => /cookie|biscotti|rugel|mandel|brownie|blondie/.test([r.title, r.category, (r.tags || []).join(" ")].join(" ").toLowerCase()), "cookies"],
  ["quick", "Quick (30 min)", (r) => { const n = mins(r.time); return n > 0 && n <= 30; }, ""],
];
const MEAT = /\b(beef|chicken|turkey|veal|lamb|pastrami|salami|corned|flanken|brisket|ribs?|spareribs|steaks?|liver|deli|meat|schnitzel|shnitzel|cutlets?|wings?|drumsticks?|bones|marrow|duck(?! sauce)|hot dogs?|franks|sausages?|london broil|minute roast|kishke|short ribs)\b/;
const DAIRY = /\b(cheese|milk|butter|cream|yogurt|yoghurt|ricotta|mozzarella|parmesan|feta|halloumi|cottage|ghee|lox spread)\b/;
const NOT_DAIRY = /non-?dairy|pareve|parve|dairy[- ]free|coconut|almond|oat milk|soy|rice milk|whipped topping|whip topping|margarine|peanut butter|nut butter|apple butter|cocoa butter|cream of tartar|ice cream sticks/;
export const KINDS = { meat: "Meat", dairy: "Dairy", pareve: "Pareve" };
// What you tagged it as, or "" when nobody has said.
export function saidKind(r) {
  const t = (r.tags || []).join("|").toLowerCase();
  return /(^|\|)(meat|fleishigs?)(\||$)/.test(t) ? "meat" : /(^|\|)(dairy|milchigs?)(\||$)/.test(t) ? "dairy" : /(^|\|)(pareve|parve)(\||$)/.test(t) ? "pareve" : "";
}
export function kind(r) {
  const said = saidKind(r); if (said) return said;
  const ls = String(r.ingredients || "").toLowerCase().split("\n");
  if (ls.some((l) => MEAT.test(l) && !/chicken soup mix|consomm|meatless|imitation|soy meat/.test(l))) return "meat";
  if (ls.some((l) => DAIRY.test(l) && !NOT_DAIRY.test(l))) return "dairy";
  return "pareve";
}
// A guess from the ingredients gets a question mark, so it's never mistaken for a kashrus label.
export function dietLabel(r) {
  const said = saidKind(r), k = said || kind(r);
  return `<span class="diet-label ${k}${said ? "" : " guess"}"${said ? "" : ' title="Guessed from the ingredients. Set it yourself under Edit."'}>${KINDS[k]}${said ? "" : "?"}</span>`;
}
export const cats = () => [...new Set(S.recipes.map((r) => r.category))].sort((a, b) => (a === "Other") - (b === "Other") || a.localeCompare(b));
const CAT_ICON = [[/soup/i, "soup"], [/appet|dip|spread|condiment|staple/i, "sandwich"], [/salad/i, "salad"], [/chicken|poultry/i, "drumstick"], [/bbq|grill/i, "flame"], [/beef|meat/i, "beef"], [/fish/i, "fish"], [/dairy/i, "milk"], [/side|kugel|vegetable/i, "carrot"], [/cookie/i, "cookie"], [/cake/i, "cake-slice"], [/bak|bread|challah/i, "croissant"], [/dessert|ice/i, "ice-cream-cone"], [/breakfast/i, "egg-fried"], [/drink/i, "cup-soda"], [/slow|crock/i, "cooking-pot"], [/gluten/i, "wheat-off"], [/kid/i, "baby"], [/easy|quick/i, "timer"], [/main|dinner/i, "utensils"]];
export const catIcon = (c) => (CAT_ICON.find(([re]) => re.test(c)) || [0, "chef-hat"])[1];

export const favs = new Set(store.get("rb-favs", []));
export function toggleFav(id) { favs.has(id) ? favs.delete(id) : favs.add(id); store.set("rb-favs", [...favs]); }
export const favBtn = (r) => `<button class="favorite-button${favs.has(r.id) ? " active" : ""}" data-fav="${esc(r.id)}" aria-pressed="${favs.has(r.id)}" aria-label="Favorite: ${esc(r.title)}">${icon("heart")}</button>`;

export const go = (h) => { location.hash = h; };

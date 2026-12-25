import { store, liveStore, mutate, str, okId, newId } from "./shared.mjs";

// Your two recipes from the old app, brought over the first time the book opens.
export const SEED = [
  {
    id: "leah-ramekins", title: "Chocolate Ramekins – Leah", category: "Desserts", tags: ["chocolate", "pareve"],
    servings: 6, yieldLabel: "ramekins", time: "25 min",
    ingredients: "4 oz baking chocolate\n1 stick margarine\n1 cup confectioners sugar\n2 eggs\n2 egg yolks\n6 tablespoons flour\n6 pieces pareve eating chocolate\n1 tablespoon confectioners sugar, for topping",
    steps: "Preheat oven to 425°F.\nMelt chocolate and margarine in the microwave for about 1 minute.\nMix in confectioners sugar until smooth.\nAdd eggs, yolks and flour; mix well.\nFill ramekins two-thirds full. Press a piece of chocolate into the center of each.\nBake 10–14 minutes, until the center is still soft. Sprinkle with confectioners sugar.",
    notes: "", source: "", photo: "", createdAt: 1, updatedAt: 1,
  },
  {
    id: "sufganiyot-idan", title: "Sufganiyot – Chef Idan Hadad", category: "Desserts", tags: ["chanukah", "fried", "yeast dough"],
    servings: 16, yieldLabel: "donuts", time: "3 hr",
    ingredients: "3 1/4 cups bread flour\n3 tablespoons + 1/2 teaspoon sugar\n3/4 teaspoon fine salt\n1/2 cup + 1 1/2 tablespoons ice-cold water\n2 tablespoons + 2 teaspoons beaten egg\n2 teaspoons egg yolk\n1 1/2 tablespoons oil\n1 1/2 tablespoons margarine\n2 1/4 teaspoons instant yeast\n1 teaspoon vanilla pudding powder\n1 teaspoon vanilla extract\n1 teaspoon brandy",
    steps: "Mix everything except the brandy on low speed.\nKnead until the gluten develops, about 20 minutes total; add the brandy near the end.\nDivide into 16 small or 11 large balls. Rest 5–10 minutes.\nFlatten slightly, cover and proof until doubled.\nFry at 340°F, about 1 1/2 minutes per side.\nRoll in sugar and fill once cool.",
    notes: "Home adaptation: the specialty dough improvers are left out, and volume measurements are approximate.",
    source: "https://inspiring-yeot-13b1ae.netlify.app/", photo: "", createdAt: 2, updatedAt: 2,
  },
];

export function clean(r) {
  if (!r || typeof r !== "object") return null;
  if (typeof r.id !== "string" || !/^[a-z0-9-]{3,60}$/.test(r.id)) return null;
  const title = str(r.title, 200).trim();
  if (!title) return null;
  const servings = Number(r.servings);
  const photo = str(r.photo, 200);
  const source = str(r.source, 1000).trim();
  return {
    id: r.id,
    title,
    category: str(r.category, 60).trim() || "Other",
    tags: Array.isArray(r.tags) ? r.tags.filter((t) => typeof t === "string").map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 12) : [],
    servings: servings > 0 && servings < 1000 ? servings : 4,
    yieldLabel: str(r.yieldLabel, 40).trim() || "servings",
    time: str(r.time, 40).trim(),
    ingredients: str(r.ingredients, 20000),
    steps: str(r.steps, 40000),
    notes: str(r.notes, 10000),
    source: /^https?:\/\//.test(source) ? source : "",
    credit: str(r.credit, 200).trim(),
    photo: /^\/api\/photo\/[a-z0-9-]+$/.test(photo) ? photo : "",
    createdAt: Number(r.createdAt) || Date.now(),
    updatedAt: Date.now(),
  };
}

// originals: the card or page a recipe was read from. photoKind says whether the main
// photo is of the dish or of the written recipe; the page only opens the latter on request.
function photos(r, incoming, old) {
  const o = incoming.originals === undefined ? old?.originals : incoming.originals;
  const list = (Array.isArray(o) ? o : []).filter((u) => typeof u === "string" && /^\/api\/photo\/[a-z0-9-]+$/.test(u)).slice(0, 8);
  if (list.length) r.originals = list;
  const k = incoming.photoKind === undefined ? old?.photoKind : incoming.photoKind;
  if (k === "dish" || k === "scan") r.photoKind = k;
  // "Recipe adjusted by …": the family's version differs from the original on purpose.
  const a = incoming.adjusted === undefined ? old?.adjusted : incoming.adjusted;
  if (a && typeof a === "object") r.adjusted = { at: Number(a.at) || Date.now(), by: str(a.by, 60).trim() };
}

const TAGS = ["loved", "again", "tweak", "never"];
const TOPICS = ["swap", "adjust", "family", "success", "freeze", "next"];
export function cleanNote(n) {
  if (!n || typeof n !== "object") return null;
  const text = str(n.text, 4000).trim();
  const audio = str(n.audio, 200);
  const tag = TAGS.includes(n.tag) ? n.tag : "";
  const note = {
    id: okId(n.id) ? n.id : newId(),
    at: Number(n.at) || Date.now(),
    tag, text,
    topic: TOPICS.includes(n.topic) ? n.topic : "",
    audio: /^\/api\/photo\/[a-z0-9-]+$/.test(audio) ? audio : "",
    secs: Math.max(0, Math.min(3600, Math.round(Number(n.secs) || 0))),
  };
  return note.text || note.audio || note.tag ? note : null;
}

// The whole book is one record. Anything in it this version doesn't know about is kept.
async function readBook(data, preview) {
  let book = data;
  if ((!book || !Array.isArray(book.recipes)) && preview) book = await liveStore("recipes").get("book", { type: "json" });
  if (!book || !Array.isArray(book.recipes)) book = { recipes: SEED };
  if (!Array.isArray(book.menus)) book.menus = [];
  if (!Array.isArray(book.holidays)) book.holidays = [];
  return book;
}
export async function loadBook(preview) {
  const s = store("recipes", preview);
  const data = await s.get("book", { type: "json" });
  const book = await readBook(data, preview);
  if (!data) await s.setJSON("book", book, { onlyIfNew: true });
  return book;
}
export async function changeBook(preview, change) {
  const s = store("recipes", preview);
  // One untouched copy of the book from before the redesign, just in case.
  if (!preview && !(await s.getMetadata("book-before-redesign"))) {
    const now = await s.get("book", { type: "text" });
    if (now) await s.set("book-before-redesign", now, { onlyIfNew: true });
  }
  return mutate(s, "book", (d) => readBook(d, preview), change);
}

// Holiday menus: a list of dishes with portions, plus how it went afterwards.
const VERDICTS = ["hit", "ok", "miss"];
const num = (v) => { const n = Number(v); return n > 0 && n < 10000 ? Math.round(n * 100) / 100 : 0; };
// Blank stays blank (null) so "not filled in yet" is different from 0.
const opt = (v) => { if (v === "" || v == null) return null; const n = Number(v); return n >= 0 && n < 10000 ? Math.round(n * 100) / 100 : null; };
const LATER = ["year", "adults", "kids", "meals", "attachments", "copiedFrom", "enjoyed", "more", "less", "frozen"];
const STATUS = ["", "purchased", "in-progress", "prepared", "frozen", "ready"];
export const okStatus = (v) => STATUS.includes(v);
const FILE = /^\/api\/(photo|file)\/[a-z0-9-]+$/;
// Fields added later (meals, year, attachments…) are only touched when the page sends them,
// so an older copy of the page left open can't wipe them.
export function cleanMenu(m, old) {
  if (old && m && typeof m === "object") {
    m = { ...m };
    for (const k of LATER) if (m[k] === undefined && old[k] !== undefined) m[k] = old[k];
    if (Array.isArray(m.dishes)) m.dishes = m.dishes.map((d) => {
      const o = d && (old.dishes || []).find((x) => x.id === d.id);
      if (!o) return d;
      const r = { ...d };
      for (const k of ["mealId", "status", "memo", "ingredients"]) if (r[k] === undefined && o[k] !== undefined) r[k] = o[k];
      return r;
    });
  }
  if (!m || typeof m !== "object" || !okId(m.id)) return null;
  const title = str(m.title, 120).trim();
  if (!title) return null;
  const meals = (Array.isArray(m.meals) ? m.meals : []).slice(0, 30).map((x) => (x && okId(x.id) && str(x.name, 80).trim() ? { id: x.id, name: str(x.name, 80).trim() } : null)).filter(Boolean);
  const mealIds = new Set(meals.map((x) => x.id));
  const dishes = (Array.isArray(m.dishes) ? m.dishes : []).slice(0, 200).map((d) => {
    if (!d || typeof d !== "object") return null;
    const recipeId = okId(d.recipeId) ? d.recipeId : "";
    const name = str(d.name, 120).trim();
    if (!recipeId && !name) return null;
    return {
      id: okId(d.id) ? d.id : newId(),
      mealId: mealIds.has(d.mealId) ? d.mealId : "",
      status: okStatus(d.status) ? d.status : "",
      memo: str(d.memo, 2000).trim(),
      ingredients: str(d.ingredients, 10000),
      recipeId, name,
      course: str(d.course, 40).trim(),
      planned: num(d.planned),
      made: opt(d.made),
      used: opt(d.used),
      verdict: VERDICTS.includes(d.verdict) ? d.verdict : "",
      note: str(d.note, 2000).trim(),
      last: str(d.last, 2000).trim(),
    };
  }).filter(Boolean);
  return {
    id: m.id, title,
    holiday: str(m.holiday, 60).trim() || "Other",
    date: /^\d{4}-\d{2}-\d{2}$/.test(m.date || "") ? m.date : "",
    year: /^\d{4}$/.test(m.year || "") ? m.year : m.year === "unknown" ? "unknown" : "",
    guests: num(m.guests), adults: num(m.adults), kids: num(m.kids),
    meals, dishes,
    attachments: (Array.isArray(m.attachments) ? m.attachments : []).slice(0, 20).map((a) => (a && FILE.test(a.url || "") ? { url: a.url, name: str(a.name, 160).trim() || "Attachment", type: str(a.type, 100), size: Math.max(0, Math.round(Number(a.size) || 0)) } : null)).filter(Boolean),
    copiedFrom: okId(m.copiedFrom) ? m.copiedFrom : "",
    enjoyed: str(m.enjoyed, 4000).trim(), more: str(m.more, 4000).trim(), less: str(m.less, 4000).trim(), frozen: str(m.frozen, 4000).trim(),
    good: str(m.good, 4000).trim(),
    bad: str(m.bad, 4000).trim(),
    next: str(m.next, 4000).trim(),
    notes: str(m.notes, 4000).trim(),
    createdAt: Number(m.createdAt) || Date.now(),
    updatedAt: Date.now(),
  };
}


// Add or replace one recipe, keeping its notes, first-saved date and credit line.
export function putRecipe(book, incoming) {
  const r = clean(incoming);
  if (!r) return null;
  const i = book.recipes.findIndex((x) => x.id === r.id);
  const old = i >= 0 ? book.recipes[i] : null;
  photos(r, incoming, old);
  r.log = old ? old.log || [] : Array.isArray(incoming.log) ? incoming.log.map(cleanNote).filter(Boolean) : [];
  if (old) { r.createdAt = old.createdAt; if (!r.credit && old.credit) r.credit = old.credit; book.recipes[i] = r; } else book.recipes.push(r);
  return r;
}

export async function saveRecipe(incoming, preview) {
  const out = await changeBook(preview, (book) => { const r = putRecipe(book, incoming); return r ? { recipe: r } : { error: "bad" }; });
  return out.recipe || null;
}

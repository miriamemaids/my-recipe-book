/* Shopping list maths: turns ingredient lines into things to buy, adds up the
   ones that really are the same, and keeps track of which recipe or menu dish
   each amount came from. Used by the page and by the saving function, so both
   always agree. No page code in here. */
import { scaleLine, fmtBase, frac } from "./scale.js";

export const AISLES = ["Produce", "Dairy", "Meat", "Fish", "Pantry", "Baking", "Frozen", "Other"];

// Brand names change nothing about what goes in the pot: "Gefen Salt" is salt.
const BRANDS = /\b(gefen|haddar|glicks|tuscanini|pereg|bartenura|heaven (?:&|and) earth|dorot(?: gardens)?|shibolim|mehadrin|telma|tonnelli|alfasi|baron herzog|chef jeff|health garden|elite|kedem|liebers?|mishpacha|osem|manischewitz|streits|roland)\b\s*/gi;
const PREP = /\b(finely|thinly|thickly|roughly|coarsely|freshly|lightly|very|chopped|diced|minced|sliced|melted|softened|beaten|packed|sifted|peeled|cubed|julienned|rinsed|drained|halved|quartered|mashed|separated|at room temperature|room temperature|assorted|firm|heaping|level|scant)\b\s*/gi;
const SIZE = /\b(extra-large|large|medium|small|jumbo|whole(?= (?:egg|onion|chicken|clove|garlic))|big|ripe)\b\s*/gi;
const BOX = /^((?:\([^)]*\)\s*)?)((?:large|medium|small|mini|thin)\s+)?(cans?|packages?|packets?|pkgs?|sticks?|cloves?|bags?|jars?|bunch(?:es)?|heads?|box(?:es)?|containers?|bottles?|envelopes?|sheets?|slices?|pieces?|sprigs?|cubes?|stalks?|loaf|loaves|quarts?|pints?|gallons?|batch(?:es)?|cartons?|tubs?|trays?|dozen)\b\s*(?:of\s+)?/i;
const ONE = { boxes: "box", bunches: "bunch", batches: "batch", loaves: "loaf", pkg: "package", pkgs: "package" };
const single = (w) => { w = w.toLowerCase(); return ONE[w] || (w.endsWith("s") ? w.slice(0, -1) : w); };
const many = (w) => (w === "loaf" ? "loaves" : w === "dozen" ? w : /(x|ch)$/.test(w) ? w + "es" : w + "s");
const SAME = [
  [/^(confectioner'?s?'?|powdered|icing|10-?x) sugar$/, "powdered sugar"],
  [/^all[- ]purpose flour$/, "flour"],
  [/^(cold[- ]pressed )?(extra[- ]virgin )?olive oil$/, "olive oil"],
  [/^scallions?$/, "scallion"], [/^green onions?$/, "scallion"],
  [/^(ground )?black pepper$/, "black pepper"], [/^(boiling|ice[- ]cold|cold|warm|hot|lukewarm) water$/, "water"],
];
function stem(w) {
  if (/^(molasses|couscous|hummus|asparagus|swiss)$/.test(w)) return w;
  if (w.length > 4 && w.endsWith("ies") && w !== "cookies") return w.slice(0, -3) + "y";
  if (w.length > 4 && /(oes|ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !/(ss|us)$/.test(w)) return w.slice(0, -1);
  return w;
}
export function cleanName(rest) {
  const full = String(rest).replace(/\s+/g, " ").trim();
  let s = full.replace(/[’‘]/g, "'").replace(/\([^)]*\)?/g, " ").replace(/\bfresh, checked\b/i, "fresh");
  s = s.split(/,|;|\*|\bor\b|\bsuch as\b|\bfor (?=\S+ing\b|topping|garnish)|\bto taste\b|\bas (?:needed|desired)\b|\bdissolved\b|\bdivided\b|\bplus\b|\bcut (?:into|in)\b|\bminus\b|\bpounded\b/i)[0];
  s = s.replace(/^\s*(?:a |an )?(?:pinch(?:es)?|dash(?:es)?|drops?|handfuls?|drizzle|sprinkle|splash)\s+(?:of\s+)?/i, "").replace(/^\s*of\s+/i, "");
  if (!/^\s*chopped liver/i.test(s)) s = s.replace(PREP, "");
  s = s.replace(BRANDS, "").replace(/\s+/g, " ").trim().replace(/^and\s+/i, "");
  s = s.replace(/\b[A-Z][a-z']+\b/g, (w) => (PROPER.test(w) ? w : w.toLowerCase()));
  return s || full;
}
const PROPER = /^(Cabernet|Sauvignon|Merlot|Miami|Dijon|London|Worcestershire|Yukon|Idaho|Granny|Smith|Roma|Italian|French|Greek|Israeli|Swiss|Vidalia|Spanish|Hawaiian|Himalayan|Tuscan|Russet)$/;
export function keyOf(name) {
  let s = String(name).toLowerCase().replace(/[’‘]/g, "'").replace(/\([^)]*\)/g, " ").replace(SIZE, "").replace(/\s+/g, " ").trim();
  for (const [re, to] of SAME) if (re.test(s)) s = to;
  return s.split(/[\s-]+/).map((w) => stem(w.replace(/[^a-z0-9֐-׿']/g, "").replace(/'s?$/, ""))).filter(Boolean).join(" ") || s;
}

export function guessAisle(name, kind = "") {
  const s = String(name).toLowerCase();
  const is = (re) => re.test(s);
  if (is(/\bfrozen\b|ice cream|puff pastry|\bwrappers?\b|knish/)) return "Frozen";
  if (/can$|jar$/.test(kind) || is(/lemon curd|cabernet|sauvignon|merlot|\bslices of bread/)) return "Pantry";
  if (is(/^juice of|^zest of/)) return "Produce";
  if (is(/soup mix|bouillon|consomm|broth|stock\b|chicken soup|imitation|liquid smoke|worcestershire/)) return "Pantry";
  if (is(/\b(salmon|tuna|tilapia|flounder|cod|halibut|sea bass|carp|pike|gefilte|lox|herring|sole|fish)\b/)) return is(/can(ned)?\b/) || /can/.test(kind) ? "Pantry" : "Fish";
  if (is(/\b(beef|chicken|turkey|veal|lamb|pastrami|salami|corned|flanken|brisket|(spare)?ribs?|steaks?|livers?|deli|meat|schnitzel|cutlets?|wings|drumsticks?|marrow|duck(?! sauce)|hot dogs?|franks|sausages?|london broil|roast|kishke|bones)\b/) && !is(/sauce|seasoning|\brub\b/)) return "Meat";
  if (is(/(coconut|almond|soy|oat|rice) milk|(peanut|nut|almond|apple|cocoa) butter|butter beans?|cream of tartar|non-?dairy|creamed corn/)) return is(/tartar|cocoa/) ? "Baking" : "Pantry";
  if (is(/\b(vanilla|sugar|flour|baking (powder|soda|chocolate)|yeast|cocoa|chocolates?|pudding|starch|cornstarch|sprinkles|corn syrup|marshmallows?|food colou?ring|graham|chips|gelatin|carob|maple syrup|molasses|cream of tartar|oreos?|pie filling|pie crust|almond extract|extract)\b/) && !is(/potato chips|corn chips|tortilla chips/)) return "Baking";
  if (is(/\b(milk|cheese|butter|cream|yogurt|yoghurt|ricotta|mozzarella|parmesan|feta|hall?oumi|cottage|margarine|eggs?|yolks?|whites|half and half|leben|labneh)\b/)) return "Dairy";
  if (is(/\b(powder|granulated|dried|flakes|paste|ketchup|sauce|canned|crushed|sun-dried|jam|preserves|juice|vinegar|oil|spray|mayonnaise|mustard|honey|salt|paprika|cinnamon|cumin|oregano|thyme leaves|spices?|seasoning|nutmeg|turmeric|pasta|noodles|rice|barley|beans?|peas|lentils|quinoa|couscous|crumbs|crackers|cereal|nuts?|walnuts?|almonds|pecans|seeds|wine|brandy|liqueur|aminos|bread|wraps|tortillas|croutons|gnocchi|olives|pickles|raisins|dates|coffee|tea|water|syrup|farina|oats|matzah?|matzoh?|relish|dressing|baby corn|chili|cornflakes?|rub)\b/) && !is(/green beans|snap peas|fresh/)) return "Pantry";
  if (is(/\b(black|white|ground|cayenne) pepper\b/) || (is(/^pepper$/) && kind !== "count")) return "Pantry";
  if (is(/onions?|garlic|carrots?|celery|potato(es)?|tomato(es)?|peppers?|cucumbers?|lettuce|cabbage|spinach|kale|broccoli|cauliflower|zucchini|squash|eggplants?|mushrooms?|parsnips?|parsley|dill|basil|cilantro|mint|thyme|rosemary|kohlrabi|beets?|radish|leeks?|scallions?|shallots?|ginger|lemons?|limes?|oranges?|apples?|bananas?|berries|strawberr|blueberr|raspberr|grapes?|melon|mango|pineapple|pears?|peach|plums?|avocados?|corn|green beans|snap peas|asparagus|fennel|turnips?|jalape|sprouts|chives|arugula|romaine|pomegranate|kiwi|herbs/)) return "Produce";
  return "Other";
}

// One ingredient line → what to buy, at the chosen size. null for blank lines and section titles.
export function parseLine(line, mult = 1) {
  const x = scaleLine(line, mult);
  if (!x || x.header) return null;
  let kind = x.kind, base = x.base, rest = x.rest;
  if (kind === "count") {
    const m = rest.match(BOX);
    if (m) {
      const sized = m[1] ? m[1].trim() + " " : m[2] && !/clove|slice|stalk|head|piece/i.test(m[3]) ? m[2].toLowerCase().trim() + " " : "";
      const u = single(m[3]), left = rest.slice(m[0].length);
      if (left.trim()) {
        rest = left; kind = "count:" + sized + u;
        // A stick of butter or margarine is always half a cup.
        if (u === "stick" && !sized && /^\s*(\w+\s+){0,3}(butter|margarine)\b/i.test(left)) { kind = "vol"; base *= 24; }
      }
    }
  }
  const name = cleanName(rest);
  const text = (x.amount ? x.amount + " " : "") + x.rest;
  return { name, kind, base: kind === "none" ? null : base, text };
}

const sum = (it) => it.sources.reduce((t, s) => t + (s.base || 0), 0);
export const baseOf = (it) => (it.kind === "none" ? null : Math.max(0, sum(it) + (it.adj || 0)));
export function amountOf(it) {
  if (it.fixed) return it.fixed;
  const b = baseOf(it);
  if (b == null) return "";
  if (it.kind.startsWith("count:")) { const u = it.kind.slice(6), i = u.lastIndexOf(" ") + 1; return frac(b) + " " + (b > 1 ? u.slice(0, i) + many(u.slice(i)) : u); }
  return fmtBase(it.kind, b);
}
// Typing a new amount: keep it as a number when it reads as one, so later additions still add up.
export function setAmount(it, typed) {
  const t = String(typed || "").trim();
  if (t === amountOf(it)) return it;
  const p = t ? parseLine(t + " " + it.name) : null;
  if (p && p.base != null && p.kind === it.kind) return { ...it, fixed: "", adj: p.base - sum(it) };
  if (p && p.base != null && !it.sources.length) return { ...it, fixed: "", kind: p.kind, adj: p.base };
  return { ...it, fixed: t, adj: 0 };
}

let n = 0;
export const newId = () => Date.now().toString(36) + (n++ % 1296).toString(36) + Math.random().toString(36).slice(2, 7);
const EPS = 1e-6;
const alike = (a, b) => a.key === b.key && a.kind === b.kind;

// Ingredient lines from one recipe or one menu dish → items. ref says where they came from.
export function itemsFrom(text, mult, source) {
  let out = [];
  for (const l of String(text || "").split("\n")) {
    const p = parseLine(l, mult);
    if (p) out = mergeInto(out, [{ name: p.name, kind: p.kind, adj: 0, fixed: "", sources: [{ ...source, base: p.base, text: p.text }] }]);
  }
  return out;
}
function whole(it) {
  const key = it.key || keyOf(it.name);
  return { id: it.id || newId(), name: it.name, key, kind: it.kind || "none", adj: it.adj || 0, fixed: it.fixed || "", aisle: AISLES.includes(it.aisle) ? it.aisle : guessAisle(it.name, it.kind), bought: !!it.bought, note: it.note || "", sources: it.sources || [] };
}
// Adds items together. Only the same ingredient in units that truly convert is combined;
// anything already bought is left alone and the extra goes on its own line.
export function mergeInto(items, incoming) {
  const out = items.map((x) => x);
  for (const raw of incoming) {
    const it = whole(raw);
    const i = out.findIndex((x) => !x.bought && !x.fixed && !it.fixed && alike(x, it));
    if (i < 0) { out.push(it); continue; }
    out[i] = { ...out[i], adj: (out[i].adj || 0) + it.adj, sources: [...out[i].sources, ...it.sources], note: out[i].note || it.note };
  }
  return out;
}
// Adds items to a list. refs = the recipes or dishes being added again: their earlier amounts are
// replaced rather than doubled, and whatever was already bought for them is taken off what's needed.
export function addToList(items, incoming, refs = []) {
  const again = new Set(refs), kept = [], mine = [];
  for (const it of items) {
    if (it.bought || !again.size || !it.sources.some((s) => again.has(s.ref))) { kept.push(it); continue; }
    const sources = it.sources.filter((s) => !again.has(s.ref));
    if (it.adj || it.fixed) mine.push(it);
    if (sources.length) kept.push({ ...it, sources });
  }
  const got = new Map();
  for (const it of items) if (it.bought) for (const s of it.sources) if (again.has(s.ref)) {
    const k = s.ref + "|" + it.key + "|" + it.kind;
    got.set(k, (got.get(k) || 0) + (it.kind === "none" ? Infinity : s.base || 0));
  }
  const need = [];
  for (const raw of incoming) {
    const it = whole({ ...raw, id: "" });
    if (it.sources.length) {
      const had = it.sources.length;
      it.sources = it.sources.map((s) => {
        const k = s.ref + "|" + it.key + "|" + it.kind, g = again.has(s.ref) ? got.get(k) || 0 : 0;
        if (!g) return s;
        if (it.kind === "none") return null;
        const use = Math.min(g, s.base || 0); got.set(k, g - use);
        return (s.base || 0) - use > EPS ? { ...s, base: s.base - use } : null;
      }).filter(Boolean);
      if (had && !it.sources.length && !(it.adj > 0)) continue;
    }
    // Keep a change made by hand ("I only need 3") when the same thing is added again.
    const prev = mine.find((x) => alike(x, it));
    if (prev && !it.adj && !it.fixed && !kept.some((x) => x.id === prev.id)) { it.adj = prev.adj; it.fixed = prev.fixed; it.id = prev.id; it.note = prev.note; it.aisle = prev.aisle; }
    need.push(it);
  }
  return mergeInto(kept, need).filter((it) => it.kind === "none" || it.fixed || baseOf(it) > EPS);
}

export function byAisle(items) {
  return AISLES.map((a) => [a, items.filter((i) => i.aisle === a).sort((x, y) => x.name.localeCompare(y.name))]).filter(([, l]) => l.length);
}
// The plain-text checklist for Notes.
export function listText(name, items, date) {
  const title = /list$/i.test(name.trim()) ? name.trim() : name.trim() + " shopping list";
  const left = items.filter((i) => !i.bought);
  const body = byAisle(left).map(([a, l]) => a.toUpperCase() + "\n" + l.map((i) => "☐ " + [amountOf(i), i.name].filter(Boolean).join(" ") + (i.note ? " (" + i.note + ")" : "")).join("\n")).join("\n\n");
  return title.toUpperCase() + "\nDate: " + date + "\n\n" + (body || "Everything is bought.");
}

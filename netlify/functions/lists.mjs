import { json, store, isPreview, mutate, str, okId, newId } from "../lib/shared.mjs";
import { addToList, mergeInto, setAmount, parseLine, keyOf, guessAisle, AISLES } from "../../public/shopping.js";

// Shopping lists, kept next to the recipe book in the same storage. They have their own
// record so ticking things off in the shop never rewrites the recipes.
const id = (v) => (okId(v) ? v : "");
const n = (v) => (Number.isFinite(Number(v)) && v !== null ? Math.max(-1e6, Math.min(1e6, Number(v))) : 0);
const cleanItem = (x) => {
  const name = str(x?.name, 200).trim();
  if (!name) return null;
  const kind = str(x.kind, 60) || "none";
  return {
    name, key: keyOf(name), kind, adj: n(x.adj), fixed: str(x.fixed, 60).trim(), note: str(x.note, 500).trim(),
    aisle: AISLES.includes(x.aisle) ? x.aisle : guessAisle(name, kind),
    sources: (Array.isArray(x.sources) ? x.sources : []).slice(0, 60).map((s) => ({
      ref: str(s?.ref, 140), recipeId: id(s?.recipeId), menuId: id(s?.menuId), mealId: id(s?.mealId), dishId: id(s?.dishId),
      title: str(s?.title, 200), text: str(s?.text, 400), base: s?.base == null ? null : Math.max(0, n(s.base)),
    })),
  };
};
const itemsOf = (v) => (Array.isArray(v) ? v : []).slice(0, 600).map(cleanItem).filter(Boolean);
const fail = (error, status = 400) => ({ error, status });

function change(data, body) {
  const now = Date.now();
  if (body.action === "create") {
    const name = str(body.name, 80).trim();
    if (!name) return fail("Give the list a name.");
    if (data.lists.length >= 200) return fail("Delete an old list first.");
    const list = { id: newId(), name, createdAt: now, updatedAt: now, archived: false, items: addToList([], itemsOf(body.items)) };
    data.lists.push(list);
    return { id: list.id };
  }
  const list = data.lists.find((l) => l.id === body.id);
  if (!list) return fail("That list is gone.", 404);
  list.updatedAt = now;
  const item = body.itemId ? list.items.find((i) => i.id === body.itemId) : null;
  if (body.itemId && !item) return fail("That item is gone.", 404);
  switch (body.action) {
    case "rename": { const name = str(body.name, 80).trim(); if (!name) return fail("Give the list a name."); list.name = name; return {}; }
    case "archive": list.archived = !!body.archived; return {};
    case "delete": data.lists = data.lists.filter((l) => l !== list); return {};
    case "duplicate": {
      const copy = { ...structuredClone(list), id: newId(), name: (str(body.name, 80).trim() || list.name + " (copy)").slice(0, 80), createdAt: now, updatedAt: now, archived: false };
      copy.items = copy.items.map((i) => ({ ...i, id: newId(), bought: false }));
      copy.items = mergeInto([], copy.items);
      data.lists.push(copy);
      return { id: copy.id };
    }
    case "add": {
      const refs = (Array.isArray(body.refs) ? body.refs : []).map((r) => str(r, 140)).slice(0, 400);
      list.items = addToList(list.items, itemsOf(body.items), refs).slice(0, 1000);
      list.archived = false;
      return {};
    }
    case "add-line": {
      const lines = str(body.text, 4000).split("\n").map((l) => parseLine(l)).filter(Boolean);
      if (!lines.length) return fail("Type something to add.");
      list.items = addToList(list.items, lines.map((p) => ({ name: p.name, kind: p.kind, adj: p.base || 0, fixed: "", sources: [], aisle: AISLES.includes(body.aisle) ? body.aisle : "" })));
      return {};
    }
    case "bought": item.bought = !!body.bought; return {};
    case "edit": {
      const i = list.items.indexOf(item);
      let it = { ...item };
      const name = str(body.name, 200).trim();
      if (name && name !== it.name) { it.name = name; it.key = keyOf(name); }
      if (body.amount !== undefined) it = setAmount(it, str(body.amount, 60));
      if (AISLES.includes(body.aisle)) it.aisle = body.aisle;
      if (body.note !== undefined) it.note = str(body.note, 500).trim();
      list.items[i] = it;
      return {};
    }
    case "remove": list.items = list.items.filter((i) => i !== item); return {};
    case "clear-bought": list.items = list.items.filter((i) => !i.bought); return {};
  }
  return fail("Unknown action");
}

export default async (req, context) => {
  const s = store("recipes", isPreview(context, req));
  const read = (d) => (d && Array.isArray(d.lists) ? d : { lists: [] });
  if (req.method === "GET") return json({ lists: read(await s.get("shopping-lists", { type: "json" })).lists });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const body = await req.json().catch(() => null);
  if (!body) return json({ error: "Bad request" }, 400);
  const out = await mutate(s, "shopping-lists", read, (d) => change(d, body));
  if (out.error) return json({ error: out.error }, out.status || 400);
  return json({ ok: true, id: out.id, lists: out.data.lists });
};

export const config = { path: "/api/lists" };

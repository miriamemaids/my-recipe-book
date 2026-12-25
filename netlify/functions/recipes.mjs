import { json, store, isPreview } from "../lib/shared.mjs";
import { loadBook, changeBook, putRecipe, cleanNote, cleanMenu, okStatus } from "../lib/book.mjs";

const fail = (error, status = 400) => ({ error, status });

function change(book, body) {
  switch (body.action) {
    case "save":
      // Notes, the first-saved date and the credit line survive an edit.
      return putRecipe(book, body.recipe) ? {} : fail("That recipe is missing a name.");
    case "add-note": case "delete-note": {
      const r = book.recipes.find((x) => x.id === body.id);
      if (!r) return fail("That recipe is gone.", 404);
      r.log = Array.isArray(r.log) ? r.log : [];
      if (body.action === "add-note") {
        const n = cleanNote(body.note);
        if (!n) return fail("Add a few words, a voice note, or pick a label first.");
        r.log.unshift(n);
        r.log = r.log.slice(0, 200);
      } else r.log = r.log.filter((n) => n.id !== body.noteId);
      return {};
    }
    case "delete":
      book.recipes = book.recipes.filter((x) => x.id !== body.id);
      return {};
    case "rename-category": {
      const from = String(body.from || ""), to = String(body.to || "").trim().slice(0, 60);
      if (!to) return fail("Type the new category name.");
      for (const r of book.recipes) if (r.category === from) r.category = to;
      return {};
    }
    case "save-menu": {
      const i = book.menus.findIndex((x) => x.id === body.menu?.id);
      const m = cleanMenu(body.menu, i >= 0 ? book.menus[i] : null);
      if (!m) return fail("Give the menu a name first.");
      if (i >= 0) { m.createdAt = book.menus[i].createdAt; book.menus[i] = m; }
      else if (book.menus.length >= 300) return fail("Your book already holds 300 menus. Delete one you don't need first.");
      else book.menus.push(m);
      return {};
    }
    case "dish-status": {
      const d = book.menus.find((x) => x.id === body.id)?.dishes.find((x) => x.id === body.dishId);
      if (!d) return fail("That dish is gone.", 404);
      if (!okStatus(body.status)) return fail("Unknown status.");
      d.status = body.status;
      return {};
    }
    case "add-holiday": {
      const name = String(body.name || "").trim().slice(0, 60);
      if (!name) return fail("Type the holiday's name.");
      if (!book.holidays.some((h) => h.toLowerCase() === name.toLowerCase())) book.holidays = [...book.holidays, name].slice(-60);
      return {};
    }
    case "remove-holiday":
      book.holidays = book.holidays.filter((h) => h !== body.name);
      return {};
    case "delete-menu":
      book.menus = book.menus.filter((x) => x.id !== body.id);
      return {};
  }
  return fail("Unknown action");
}

export default async (req, context) => {
  const preview = isPreview(context, req);
  const reply = (book) => json({ ok: true, recipes: book.recipes, menus: book.menus, holidays: book.holidays, preview });
  if (req.method === "GET") return reply(await loadBook(preview));
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const body = await req.json().catch(() => null);
  if (!body) return json({ error: "Bad request" }, 400);
  if (body.action === "refresh-preview") {
    if (!preview) return json({ error: "Only for previews." }, 400);
    await store("recipes", true).delete("book");
    return reply(await loadBook(true));
  }
  const out = await changeBook(preview, (book) => change(book, body));
  if (out.error) return json({ error: out.error }, out.status || 400);
  return reply(out.data);
};

export const config = { path: "/api/recipes" };

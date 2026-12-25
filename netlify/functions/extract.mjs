import { json } from "../lib/shared.mjs";
import { readBody, ask, awake } from "../lib/reader.mjs";

// Reads a recipe from photos (cookbook pages, handwritten cards, screenshots), a PDF or pasted text.
const instructions = (categories, hasFiles) => `You are reading a recipe ${hasFiles ? "from the attached file(s). They may be a cookbook page, a handwritten recipe card, or a screenshot of a website or message" : "from the text below"}.

Reply with ONLY a JSON object, no other text, in exactly this shape:
{"title": string, "category": string, "tags": [string], "servings": number, "yieldLabel": string, "time": string, "ingredients": [string], "steps": [string], "notes": string, "unclear": [string]}

Rules:
- Copy the recipe faithfully. Never invent ingredients, amounts or steps.
- ingredients: one item per array entry, amount first, then unit, then the ingredient, e.g. "1 1/2 cups flour", "2 eggs", "1 can (14 oz) crushed tomatoes", "salt to taste". Write fractions like 1/2 or 1 1/2, never decimals. If the recipe has parts, add a header entry such as "## For the glaze" before that part's ingredients.
- steps: one step per entry, without numbers at the start.
- servings: the number of servings or pieces it makes. If not stated, make a sensible estimate and say "Servings estimated." in notes. yieldLabel: what the number counts, e.g. "servings", "cookies", "loaves" (plural).
- time: total time if stated, short like "45 min" or "1 hr 30 min", else "".
- category: choose the best fit from [${categories.join(", ")}], or give a short new one.
- tags: up to 4 short lowercase tags (cuisine, holiday, key ingredient, diet).
- Handwriting: if you are not sure of a word or number, write your best guess followed by [?] and also list it in "unclear".
- Keep the recipe's original language.
- If there is no recipe here, reply {"error": "No recipe found"}.`;

export default async (req) => {
  if (req.method === "GET") return awake();
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const body = await req.json().catch(() => null);
  const { error, files, text } = readBody(body, 4);
  if (error) return json({ error }, 400);
  const categories = Array.isArray(body?.categories) ? body.categories.map(String).slice(0, 40) : [];
  const cats = categories.length ? categories : ["Breakfast", "Main dishes", "Sides", "Soups", "Salads", "Breads", "Desserts", "Drinks"];
  const { data: recipe, res } = await ask([...files, { type: "text", text: instructions(cats, files.length > 0) + (text ? "\n\nRECIPE TEXT:\n" + text : "") }], 3000);
  if (res) return res;
  if (!recipe) return json({ error: "Couldn't make sense of that. Try a clearer photo." }, 422);
  if (recipe.error) return json({ error: "I couldn't find a recipe in that. Try another photo or paste the text." }, 422);
  return json({ recipe });
};

export const config = { path: "/api/extract" };

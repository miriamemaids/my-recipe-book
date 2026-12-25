import { json } from "../lib/shared.mjs";
import { readBody, ask, awake } from "../lib/reader.mjs";

// Reads an old Yom Tov or Shabbos menu (photo, scan, handwriting, PDF or text).
// It only suggests: the page always shows the result for correcting before anything is saved.
const COURSES = ["Challah", "Appetizer", "Fish", "Soup", "Salad", "Main", "Side", "Dessert", "Drinks", "Other"];

const instructions = `The attached files and/or the text below are an old family menu for a Jewish holiday (Yom Tov), Shabbos or another occasion. They may be handwritten, a scan, a screenshot or a typed document. Several files are pages of the same menu.

Reply with ONLY a JSON object, no other text, in exactly this shape:
{"holiday": string, "year": string, "date": string, "adults": number, "kids": number, "guests": number, "meals": [{"name": string, "dishes": [{"name": string, "course": string, "amount": number, "note": string}]}], "notes": string, "unclear": [string]}

Rules:
- Copy what is written. Never invent dishes, people, dates or amounts. Use "" or 0 for anything not stated.
- meals: in the order written, e.g. "First Night", "First Day Lunch", "Shabbos Dinner". If the menu isn't split into meals, use one meal with name "".
- dishes: one per entry, spelled as written (Yiddish or Hebrew words in the script used). Do not split "chicken with potatoes" into two dishes unless they are written separately.
- course: the best fit from [${COURSES.join(", ")}].
- amount: portions or servings only if a number is written for that dish. note: anything else written about that dish, including preparation or freezing instructions.
- notes: everything else worth keeping: general preparation instructions, shopping reminders, who is bringing what.
- year: four digits only if written or certain from a written date. A Hebrew year such as תשפ"ה may be converted.  date: YYYY-MM-DD only if a full civil date is written.
- Handwriting: if you are not sure of a word or number, write your best guess followed by [?] and also list it in "unclear".
- If there is no menu here, reply {"error": "No menu found"}.`;

export default async (req) => {
  if (req.method === "GET") return awake();
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const { error, files, text } = readBody(await req.json().catch(() => null), 6);
  if (error) return json({ error }, 400);
  const { data, res } = await ask([...files, { type: "text", text: instructions + (text ? "\n\nMENU TEXT:\n" + text : "") }], 5000);
  if (res) return res;
  if (!data || data.error) return json({ error: "I couldn't find a menu in that. You can type the dishes in yourself; your file is still kept with the menu." }, 422);
  return json({ menu: data });
};

export const config = { path: "/api/extract-menu" };

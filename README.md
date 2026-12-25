# My Recipe Book

A shared recipe book at https://my-personal-recipe-book.netlify.app

- **Recipes**: add from a photo, screenshot, document, link, pasted text, or by typing. Scale any recipe, tick off ingredients, and use cooking mode. The photo a recipe was read from is kept behind "See original".
- **Shopping lists**: add a recipe's or a whole menu's ingredients, combine what matches, tick off as you buy, send to Notes.
- **Holiday menus**: meals, dishes and preparation status for each year. Upload old menus, duplicate a past one, and note how it went.

## How it's hosted

Netlify deploys this repository automatically whenever `main` changes. Pull requests get a preview.

- `public/`: the page. `app.js` picks the screen; `recipes.js`, `editor.js`, `lists.js`, `menus.js`, `upload.js` and `settings.js` are the screens; `core.js` is shared; `scale.js` and `shopping.js` are the amounts maths (also used by the functions).
- `netlify/functions/`: `recipes` (recipes and menus), `lists` (shopping lists), `photo` (pictures), `file` (original menu documents), `import` (recipe links), `extract` and `extract-menu` (reading with Netlify's AI Gateway).

Recipes, photos, menus and lists live in Netlify Blobs, separate from the code, so updates never touch them. Previews work on their own copy (stores named `preview-…`), never on the live data. The first save after the redesign keeps an untouched copy of the book under `book-before-redesign`.

There is no sign-in: anyone with the address can see and change the book.

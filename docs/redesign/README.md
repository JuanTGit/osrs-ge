# Front-end redesign

Rebuild the site's pages to match the pictures in this folder. The API, the flip rules and the lab stay as they are, apart from the two additions under "Server".

Written on January 2, 2027, while other work was going on in `src/` and `client/`. Where this file and the code disagree, trust the code and say what changed.

## Files

| File | What it shows |
| --- | --- |
| `1-flips-panel.png` | The main page: flip table, side panel and slot strip |
| `2-item-page.png` | One item in full |
| `3-tour.png` | Step 2 of the tour |
| `4-test-results.png` | How past flips did |
| `mockup-source.html` | Exact sizes, colours and words, with 3 sample flips. Read it, but don't open it: it needs a runtime that isn't in this repo. |
| [`tools.md`](tools.md) | The plan for five more pages: Alching, Item sets, Decanting, Death's Coffer and Kit costs |

The pictures use prices from January 1. Their small item drawings are stand-ins for the wiki icons the site already uses.

## Decisions

- Clicking a row opens a panel on the right, and the table stays in view. "Full page" in the panel opens the item page.
- The new front end is built with Vite and React. See "Stack".
- The accent colour is gold. Green and red only mean profit and loss.
- The slot strip is on every page.
- Death's Coffer, item sets, decanting and kit costs come later. Leave each one out of the menu until its page works.

## Stack

- **Front end:** Vite, React and TypeScript, in a new `web/` folder, with React Router for the pages. Keep the strict TypeScript settings from the root `tsconfig.json`.
- **API:** Express, Prisma and PostgreSQL, as they are now.
- **While developing:** Vite serves the pages and passes `/items`, `/market` and `/tracked` on to Express on port 3000.
- **When live:** Vite builds into `web/dist`, and Express serves that.

Don't add more plain TypeScript pages to `client/`. It only stays until the switch in step 7.

## What the pictures leave out

The mockup came first, so it's missing things the site has now. Keep all of them.

1. **Learned flips.** They only exist for long-term flips. Show a fourth filter, "Learned", when Long term is picked. Use the `learned` symbol from `client/symbols.ts`. An item on two lists gets one row, with both marks.
2. **Item search.** The box in the picture only filters the table. Put the current search at the top of the sidebar, with its results opening to the right.
3. **The rest of the item page.** Key info, High Alchemy, the margin and volume charts, similar prices, saved prices and the price table all go below the main chart. Keep all five chart periods.
4. **The heart button.** It goes next to the item's name in the panel and on the item page.
5. **Items left out.** "45 more left out" opens the list with the reason for each.
6. **Big budgets.** Long-term flips have different test results from 100M up. See `describeResults` in `client/flips.ts`.

## Pages

| Page | Address | Comes from |
| --- | --- | --- |
| Flips | `/` | The flip finder |
| Item | `/item?name=` | The item page |
| Market lists | `/list?type=` | The list page, plus the totals on today's home page |
| Watchlist | `/watchlist` | Tracked items on today's home page |
| Test results | `/results` | New |

- Send `/flips?budget=&length=` to `/` and keep its query, so old bookmarks work.
- `/items`, `/market` and `/tracked` belong to the API. Don't use them for pages.

## Server

**1. `GET /market/flips` sends two more things:**

- `at`: when the prices were fetched, in milliseconds.
- `last24h` on each flip: 24 prices, oldest first, for the small line in the table. Each one is halfway between that hour's average buy and sell price, from `trades.hours`. If only one side traded, use that side. If neither did, send `null`, and the line skips it.

**2. The lab saves test results to a file the site can read.** `lab/data` isn't in Git, so the live site never sees it. Add a lab script that writes `web/src/test-results.json`. For each test it needs the summary, the weekly profits and the settings.

| List | Test to use |
| --- | --- |
| Quick, safe | `1798868664887` |
| Quick, risky | `1798868650032` |
| Long term, safe | `1798863329109` |
| Long term, risky | `1798863330082` |
| Long term, learned | `1798872543124` |
| Overnight, both | None yet. The saved ones used older rules, so run them again first. |

Check that each test still matches `src/rules.ts` before using it. These tests cover different dates and budgets, so the page has to show each test's own. The "In tests, 9 in 10" lines come from this file too.

The chart in the panel needs nothing new. It uses `/items/:name/chart?period=7d`, fetched when a row is picked.

## Numbers

| Number | How |
| --- | --- |
| Tax | `sellAt - buyAt - margin` |
| Per hour | `profit / max(hoursToBuy + hoursToSell, 0.5)`, or a dash for long-term flips |
| Time to fill | `8h + 7h`, or `1 day + 2 weeks` for long-term flips |
| Time bar | Full width is 16 hours for quick and 32 for overnight |
| Order | `rankFlip` in `src/flips.ts`, across all the lists together |

Learned flips need their own last line on the receipt. Their profit is what flips like them made before, so it isn't the margin times the amount. Write "Flips like this made" in place of "On all 349".

## Slots

- Save them in `localStorage`, inside `try` and `catch` like `client/budget.ts`.
- Save the item, flip length, amount, both prices, cost and profit. These numbers don't change when prices do, because the offer is already in.
- An item can only be in one slot.

Don't make a database table for them. The site has no accounts, so every visitor would see the same slots. The watchlist has that problem today: `TrackedItem` doesn't say whose item it is. Move it to `localStorage` before the site goes public, in its own pull request.

## Look

| Use | Colour |
| --- | --- |
| Page | `#0b0d0e` |
| Sidebar, panel and strip | `#101315` |
| Group of buttons, hovered row | `#171b1e` |
| Selected row | `#22292d` |
| Lines | `#22282b`, and `#343c41` around inputs |
| Text | `#eceff0`, `#c3cbcf` and `#a3adb2` |
| Accent | `#e3b23c` |
| Profit | `#6cc47c` |
| Buyers pay, sellers get | `#4a86e8`, `#c9437f` (same as now) |
| Safe, risky, learned | `#58b368` dot, `#e8924a` triangle, `#8fb8f5` cap |

- Risky is orange now, because its old yellow looks like the gold accent.
- Each risk mark has its own shape, so colour is never the only sign.
- Type is IBM Plex Sans, with IBM Plex Sans Condensed in the table and slots. Numbers are tabular. Install them from `@fontsource`.
- Rows are 28px (Tight, the default) or 40px (Roomy). Remember the choice.
- The sidebar is 172px wide and the panel is 368px. Below 900px everything stacks.

## Behaviour

- The first row is picked when the page opens.
- Clicking a column sorts it best first. A second click reverses it, and a third goes back to the usual order.
- Old flips stay on screen, faded, while new ones load. The current page already does this.
- Get new prices once a minute, which is how long the server keeps them. Don't move rows while the pointer is over the table.
- Pointing at a chart shows a line and both prices at that time.
- The item's name in each row is a real button, so the table works from the keyboard.
- The tour uses the best safe flip on screen and its real numbers. The words in the mockup are only right for Dragon javelins.

## Order of work

One pull request for each. The old pages keep running until the last one.

1. **Server:** `at` and `last24h`.
2. **Table:** `web/`, the sidebar, and the flip table with its filters and sorting.
3. **Panel and slots.**
4. **Item page,** with everything it has today.
5. **Market lists and watchlist.**
6. **Test results and tour.**
7. **Switch over:** Express serves `web/dist`, then `client/` and `public/` go.

After that come the five pages in [`tools.md`](tools.md), as steps 8 to 12.

Reuse `format.ts`, `symbols.ts`, `parseBudget` and the types. Try wrapping the chart functions in `client/chart.ts` in a component before rewriting them.

Each one is done when:

- the build passes and the browser console is clean
- it matches its picture at 1440 by 900
- it works at 390px wide, and with only a keyboard
- its numbers match the old page for the same budget and length

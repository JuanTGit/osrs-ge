# Tool pages

Five more pages for the new front end: Alching, Item sets, Decanting, Death's Coffer and Kit costs. Read `README.md` first. Its stack, look, behaviour and "done when" list apply here too.

Written on January 2, 2027, from the code on `feature/redesign-table`. Where this file and the code disagree, trust the code and say what changed.

## Files

| File | What it is |
| --- | --- |
| `5-deaths-coffer.png` | Cheap items that pay death fees |
| `6-item-sets.png` | Build a set from its parts, or split one |
| `7-decanting.png` | Change a potion's size |
| `8-kit-costs.png` | What a PvP or raid kit costs, and what a death costs |
| `9-alching.png` | What to cast High Alchemy on |
| `recipes.json` | Item ids for 93 sets and their parts, and for 51 potions in each size |
| `tools-mockup-source.html` | Exact sizes, colours, words and sums. Read it, but don't open it. |

The receipt in each picture is a worked example. Check your sums against it.

## Order of work

These follow step 7 in `README.md`. They need the panel and the slots from step 3. One pull request for each.

8. **Alching.** The server has everything it needs. Build the parts all five pages share here.
9. **Item sets.** Needs `recipes.json`.
10. **Decanting.** Needs `recipes.json`.
11. **Death's Coffer.** Needs guide prices, which are new to the server.
12. **Kit costs.** Needs guide prices, and kits saved in the browser.

Add a page to the sidebar when it works, in this order: Flips, Market lists, Watchlist, Death's Coffer, Item sets, Decanting, Alching, Kit costs, Test results.

## Addresses

| Page | Address | Data |
| --- | --- | --- |
| Alching | `/alching` | `GET /tools/alching` |
| Item sets | `/sets` | `GET /tools/sets` |
| Decanting | `/decanting` | `GET /tools/decanting` |
| Death's Coffer | `/coffer` | `GET /tools/coffer` |
| Kit costs | `/kits` | `GET /tools/kit?ids=4151,6737` |

- `/tools` belongs to the API. Add it to the proxy in `web/vite.config.ts`.
- All five read from `getMarket()`, so they use the same prices as the flips.
- The server sends each row's prices, and how many you could buy with no gold limit. The browser does the gold, the filters and the sorting, so a new budget needs no request.
- Send `at` with each one, for "Prices from" at the top.
- `/tools/kit` takes up to 60 ids. Answer 400 to anything that isn't a list of whole numbers.

## Numbers they share

| Number | How |
| --- | --- |
| You pay, you sell at | `buyAt` and `sellAt` from `createDayOffer(trades, "quick", RULES)` in `src/advice.ts` |
| Your share | `buysPerHour` and `sellsPerHour` from the same place. They already count 1 in 8 trades. |
| Buy limit | `item.limit`, every 4 hours. `null` means the limit isn't known, so it doesn't hold anything back. |
| Tax | `getTax(item.id, sellAt)` |
| Gold left | Your budget, minus the cost of every offer in your slots. Leave out the offers from this same row. |
| How many | The smallest of your share, the buy limit and what your gold left buys, rounded down |

- Leave out an item when either price isn't a number. That happens when it only traded one way.
- Don't use `most` from `createDayOffer`. It counts an unknown limit as 0.
- The pictures use plain 24-hour averages. Yours will be a little different, and will match the Flips page.

## What they share on screen

- **Table.** Same table, sorting, row heights and name filter as Flips.
- **Info hover.** One column heading has an "i" that explains why the number is small. It opens on hover, on focus and on click, and Escape closes it. The last line is the smallest number, in bold.
- **Panel.** One line on when it stops being worth it, then a chart, the receipt, the button and the steps to follow.
- **Chart.** For one item, use `/items/:name/chart?period=7d`. For a set, add up its parts for each step of `trades.week`, which the server already holds, and send that with the row. If a part has no trades in a step, use its last price.
- **Empty table.** Say whether the filters or the gold left is the reason.

## Slots

Tool pages put more than flips in the slots, so a saved slot needs three more fields:

- `page`: where it came from.
- `row`: which row, for example the set's id.
- `label`: what to show in place of the profit. It's empty when there's a profit to show.

| From | Offers it adds | Label |
| --- | --- | --- |
| Alching | The item, and as many nature runes | None for the item, "For alching" for the runes |
| Item sets, build | One for each part | "Part of +798K". Each one holds an equal part of the profit. |
| Item sets, split | The set | None |
| Decanting | The size you buy | None |
| Death's Coffer | The item, or one for each part | "For the coffer", with a profit of 0 |
| Kit costs | As many missing items as there are free slots, dearest first | "For your kit", with a profit of 0 |

- "An item can only be in one slot" is for flips. Here, a row can only be added once. You may be flipping a ring that your kit needs too.
- Apart from Kit costs, a row needs a free slot for every offer. If there aren't enough, the button says "Needs 4 free slots" and does nothing.
- The button also says "In your slots" and "Not enough gold left".

## 8. Alching

| Number | How |
| --- | --- |
| Keep, a cast | `highalch - buyAt - nature rune's buyAt` |
| Buys in 4h | Your share of 4 hours, or the limit if that's smaller |
| Casts an hour | The smallest of 1,200, Buys in 4h, and gold left divided by the item plus a rune |
| In an hour | Keep × casts |
| Return | Keep ÷ (item + rune) |
| Time to buy | Casts ÷ `buysPerHour` |
| Magic XP | 65 a cast |

- **Order:** most in an hour first. Show the first 100.
- **Left out:** anything that loses money, can't reach 1 cast, or isn't `canAlch` in `src/market.ts`.
- **Filters:** All or Free-to-play. Any profit, 50K or more, 100K or more.
- There's no tax, and no buyer to wait for.
- It assumes a fire staff, so fire runes cost nothing. The note under the table says so.

**This won't match `alchProfit`.** `src/market.ts` uses the price for buying right away. This page waits for a lower offer, so it shows more profit. Leave `alchProfit` as it is, because the item page uses it.

## 9. Item sets

Work out both ways for each set, and show the one that earns more in a day.

| Number | Build | Split |
| --- | --- | --- |
| You pay | Every part's `buyAt` | The set's `buyAt` |
| You get | The set's `sellAt`, minus tax | Every part's `sellAt`, minus tax on each |
| Sets a day | The slowest of buying each part and selling the set | The slowest of buying the set and selling each part |

- For one day, your share is 24 hours and the buy limit counts 6 times. Selling has no limit.
- The info hover names the slowest step.
- **Order:** most in a day first.
- **Left out:** sets that can't reach 1 a day, lose money, are `isOdd`, or sell for over 30% more than in the 2 weeks before. The note says how many there are of each.
- **Filters:** All, Build or Split. Any return, 5% or more, 10% or more.
- A clerk at the Grand Exchange makes and splits sets for free, and takes noted items.

## 10. Decanting

Try every pair of sizes for each potion, and keep the one that earns the most in 4 hours before counting gold. Below, `a` is the size you buy and `b` is the size you sell.

| Number | How |
| --- | --- |
| Dose costs | `buyAt ÷ a` |
| Dose sells | `(sellAt - tax) ÷ b` |
| Buys in 4h | The smallest of your share of buying `a`, the limit for `a`, your share of selling `b` × b ÷ a, and what your gold left buys |
| You make | Buys × a ÷ b |
| Vials | 5 gp for each potion you make beyond the number you bought |
| In 4 hours | What you sell, minus what you pay, minus vials |
| Keep, a dose | In 4 hours ÷ (buys × a) |

- Round "Buys in 4h" down so that no doses are left over. Going from 3-dose to 4-dose, it has to divide by 4.
- **Order:** most in 4 hours first.
- **Filters:** All, Make bigger or Make smaller. Any profit, 50K or more, 100K or more.
- The chart shows the price of one dose in each size, with the two you use in gold.
- Bob Barter does it for free at the Grand Exchange, and takes noted potions. He only does it for members.

## 11. Death's Coffer

**Guide prices.** `https://chisel.weirdgloop.org/gazproj/gazbot/os_dump.json` has every item's guide price in one file. It comes from the people who run the wiki. Check its field names when you first load it. Keep it for 10 minutes with `remember`, and send the same `User-Agent` as in `src/wiki.ts`. If it fails, only this page and Kit costs should stop working.

| Number | How |
| --- | --- |
| Coffer adds | Guide price × 1.05, rounded down |
| You pay | `buyAt`, or every part's `buyAt` for a set |
| Extra, each | Coffer adds - you pay |
| Return | Extra ÷ you pay |
| Buys in 4h | Your share or the limit, whichever is smaller. For a set, the part with the fewest. |
| How many you need | "Coffer needs" ÷ coffer adds, rounded up |

- **Order:** highest return first.
- **Left out:** items with a guide price under 10,000, because Death doesn't take them. Also items that don't pay extra, or that you can't buy 1 of in 4 hours.
- **Filters:** All, Sets or Single items. Any return, 25% or more (the default), 50% or more.
- Don't call anything here safe or risky. The 5% is fixed, and only the guide price can move. The panel says how far it can drop before you lose out.
- "Traded in 24h" is a number. Juan chose that over a small graph.
- "Coffer needs" takes the place of the budget. The button doesn't check gold.
- The picture shows one batch of items I looked up. The real page checks them all, so expect more single items.

## 12. Kit costs

Save kits in `localStorage`, in the same way as the slots. Each has a name, a kind (PvP or raid), and its items with an id, an amount and whether you have it.

| Number | How |
| --- | --- |
| Buy now | `high` |
| If you wait | `buyAt` |
| 7 days | The average price of the last 4 steps of `trades.week`, against the first 4 |
| You keep | The 3 items with the highest guide price, or none in PvP if you're skulled. Protect Item adds 1. |
| You lose (PvP) | Everything else, at Buy now |
| Supplies, each raid | Food, potions and ammo, at Buy now |
| Fee if you wipe (raid) | See below |

The fee goes by each item's guide price, for everything you don't keep:

| Guide price | Fee |
| --- | --- |
| Under 100,000 | Free |
| Under 1,000,000 | 1,000 |
| Under 10,000,000 | 10,000 |
| 10,000,000 or more | 100,000 |

The total stops at 500,000. In the Fractured Archive it's then 75% lower until your fifth clear.

- "Add an item" uses the site's item search.
- Setting an amount to 0 takes the item out.
- The wiki's item list doesn't say whether an item is a helmet or food, and I typed the labels in the picture by hand. Ask "Gear or supplies?" when someone adds an item, and leave out the other labels.
- Making, naming and deleting kits isn't drawn yet.

## Not checked

- **Death takes a finished set.** I couldn't confirm it. Juan should try a cheap one in game before this page goes live.
- **The recipes.** I matched them by name to real items, and didn't check each one against the wiki. Compare each list with the item's wiki page, or the "Components" option in game.
- **Olive oil, Sacred oil, Guthix rest and Compost potion.** I don't know if Bob Barter takes them.
- **Newer items.** `recipes.json` comes from an older item list. It has no Oathplate, Torva, Virtus, moon, Bloodbark, Swampbark, Dragonstone or partyhat sets. Look for other missing sets and potions in the wiki's item list.

## Ask Juan first

1. **Alching:** should "Profitable alchs" leave Market lists once this page works? Two lists with different profits will confuse people.
2. **Kit costs:** which kits should new visitors start with? The two in the picture are examples, and most food and potion amounts are guesses.

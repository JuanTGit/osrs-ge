// The flip finder, e.g. /flips?budget=10000000&length=overnight

import {
	type Flip,
	type FlipLength,
	getBuyTime,
	getSellTime,
	setUpFlipForm,
} from "./budget.js";
import { formatFull, formatGain } from "./format.js";
import { type Column, createTable } from "./items.js";
import {
	api,
	createElement,
	errorText,
	getElement,
	getItemUrl,
} from "./page.js";
import "./search.js";
import { createSymbol } from "./symbols.js";

interface ListedFlip extends Flip {
	name: string;
	icon: string;
}

interface Flips {
	safe: ListedFlip[];
	risky: ListedFlip[];
	learned: ListedFlip[];
	leftOut: { name: string; reason: string }[];
}

// How these flips did in the lab's tests (npm run lab): how many made money, and
// how much of the profit shown they earned together. With 10M, from February 13
// to December 31, 2026, looking every 1, 4 and 2 hours.
type Results = Record<"safe" | "risky", [winners: string, earned: string]>;

const RESULTS: Record<FlipLength, Results> = {
	quick: { safe: ["9 in 10", "60%"], risky: ["7 in 8", "40%"] },
	overnight: { safe: ["9 in 10", "55%"], risky: ["5 in 6", "35%"] },
	long: { safe: ["9 in 10", "40%"], risky: ["4 in 5", "35%"] },
};

// A big budget buys more of each long-term item, and that earned less. This is
// with 1 billion, and 100M did about the same.
const BIG_BUDGET = 100_000_000;
const LONG_AND_BIG: Results = {
	safe: ["5 in 6", "25%"],
	risky: ["3 in 4", "15%"],
};

// The learned list, from May 4 to December 31, 2026, looking every 2 hours. Before
// that, there wasn't enough to learn from.
const LEARNED = {
	small:
		"In tests on 35 weeks of past prices, 7 in 8 made money, and together they earned more than the profit shown.",
	big: "In tests on 35 weeks of past prices, 4 in 5 made money, and together they earned about 60 to 75% of the profit shown. With a budget this big, they weren't clearly better than the safe flips, and their bad weeks were worse.",
};

function describeResults(
	risk: "safe" | "risky" | "learned",
	budget: number,
	length: FlipLength,
): string {
	const isBig = length === "long" && budget >= BIG_BUDGET;
	if (risk === "learned") return isBig ? LEARNED.big : LEARNED.small;

	const [winners, earned] = (isBig ? LONG_AND_BIG : RESULTS[length])[risk];
	return `In tests on 46 weeks of past prices, ${winners} made money, and together they earned about ${earned} of the profit shown.`;
}

const COLUMNS: Column<ListedFlip>[] = [
	{ title: "Buy at", text: (flip) => formatFull(flip.buyAt) },
	{ title: "Sell at", text: (flip) => formatFull(flip.sellAt) },
	{ title: "Margin", text: (flip) => formatFull(flip.margin) },
	{ title: "Amount", text: (flip) => formatFull(flip.amount) },
	{ title: "You pay", text: (flip) => formatFull(flip.cost) },
	{
		title: "Profit",
		text: (flip) => formatGain(flip.profit, formatFull),
		gain: (flip) => flip.profit,
	},
	{
		title: "Time",
		text: (flip) =>
			`${getBuyTime(flip)} to buy,\n${getSellTime(flip)} to sell`,
	},
];

const note = getElement("#note", HTMLParagraphElement);
const lists = getElement("#flips", HTMLDivElement);

function showFlips(
	risk: "safe" | "risky" | "learned",
	flips: ListedFlip[],
	budget: number,
	length: FlipLength,
): void {
	getElement(`#${risk}-results`, HTMLElement).textContent = describeResults(
		risk,
		budget,
		length,
	);

	const table = createTable(flips, COLUMNS);
	table.classList.add("flips");
	getElement(`#${risk}`, HTMLDivElement).replaceChildren(
		flips.length > 0
			? table
			: createElement("p", "soft", `No ${risk} flips fit this budget right now.`),
	);
}

function showLeftOut(items: Flips["leftOut"]): void {
	getElement("#left-out", HTMLDetailsElement).hidden = items.length === 0;
	getElement("#left-out summary", HTMLElement).textContent =
		items.length === 1
			? "1 item was left out because it may be manipulated"
			: `${items.length} items were left out because they may be manipulated`;

	getElement("#left-out ul", HTMLUListElement).replaceChildren(
		...items.map(({ name, reason }) => {
			const row = document.createElement("li");
			const link = createElement("a", "", name);
			link.href = getItemUrl(name);
			row.append(link, createElement("span", "soft", reason));
			return row;
		}),
	);
}

let latest = 0;

async function load(budget: number, length: FlipLength): Promise<void> {
	const thisLoad = ++latest;
	const query = `budget=${budget}&length=${length}`;
	history.replaceState(null, "", `?${query}`); // so the page can be bookmarked
	note.textContent = lists.hidden ? "Finding flips…" : "";
	lists.classList.add("loading"); // keeps the old flips, faded

	try {
		const flips = await api<Flips>(`/market/flips?${query}`);
		if (thisLoad !== latest) return; // the budget was changed again
		showFlips("safe", flips.safe, budget, length);
		showFlips("risky", flips.risky, budget, length);
		getElement("#learned-section", HTMLElement).hidden = length !== "long";
		if (length === "long") showFlips("learned", flips.learned, budget, length);
		showLeftOut(flips.leftOut);
		lists.hidden = false;
		note.textContent = "";
	} catch (error) {
		if (thisLoad !== latest) return;
		lists.hidden = true;
		note.textContent = `Couldn't find any flips. ${errorText(error)}`;
	}
	lists.classList.remove("loading");
}

getElement("#safe-title", HTMLHeadingElement).prepend(createSymbol("safe"));
getElement("#risky-title", HTMLHeadingElement).prepend(createSymbol("risky"));
getElement("#learned-title", HTMLHeadingElement).prepend(createSymbol("learned"));
setUpFlipForm(load);

// The page for one item, e.g. /item?name=Abyssal%20whip

import {
	type Flip,
	type FlipLength,
	getBuyTime,
	getSellTime,
	setUpFlipForm,
} from "./budget.js";
import {
	drawMarginChart,
	drawPriceChart,
	drawVolumeChart,
	formatPointDate,
	type Period,
	type PriceSeries,
} from "./chart.js";
import {
	formatAgo,
	formatFull,
	formatGain,
	formatMove,
	formatPercent,
	formatShort,
	getTone,
} from "./format.js";
import { createItemCard, type MarketItem } from "./items.js";
import {
	api,
	createElement,
	errorText,
	getElement,
	getImageUrl,
	getItemUrl,
	showMessage,
} from "./page.js";
import "./search.js";
import { createSymbol } from "./symbols.js";
import {
	createHeart,
	isTracked,
	loadTracked,
	onTrackedChange,
} from "./tracking.js";

interface ItemDetails extends MarketItem {
	natureRune: number | null; // the price of a nature rune
	similar: MarketItem[];
}

// A row from the PriceHistory table
interface SavedPrice {
	high: number;
	low: number;
	createdAt: string;
}

const PERIODS: { period: Period; name: string; short: string }[] = [
	{ period: "24h", name: "1 day", short: "1D" },
	{ period: "7d", name: "1 week", short: "1W" },
	{ period: "30d", name: "1 month", short: "1M" },
	{ period: "6m", name: "6 months", short: "6M" },
	{ period: "1y", name: "1 year", short: "1Y" },
];

const name = new URLSearchParams(location.search).get("name") ?? "";
const path = `/items/${encodeURIComponent(name)}`;

// ---------- The top of the page ----------

function showTop(item: ItemDetails): void {
	document.title = `${item.name} – OSRS item tracker`;
	getElement("#crumb", HTMLSpanElement).textContent = item.name;
	getElement("#name", HTMLHeadingElement).textContent = item.name;
	getElement("#heart", HTMLSpanElement).replaceChildren(
		createHeart(item.id, item.name),
	);
	getElement("#examine", HTMLParagraphElement).textContent =
		`${item.examine} ${item.members ? "Members only." : "Free to play."}`;
	getElement("#price", HTMLParagraphElement).textContent =
		item.price === null ? "No recent price" : formatFull(item.price);
	getElement("#change", HTMLParagraphElement).hidden = item.price === null;
	getElement("#traded", HTMLParagraphElement).textContent =
		item.lastTraded === null
			? "Nobody has traded it recently"
			: `Last traded ${formatAgo(item.lastTraded)}`;

	// The wiki has a large picture of most items; the rest use their small icon
	const picture = getElement("#picture", HTMLImageElement);
	picture.addEventListener(
		"error",
		() => {
			picture.classList.add("small");
			picture.src = getImageUrl(item.icon);
		},
		{ once: true },
	);
	picture.src = getImageUrl(`${item.name} detail.png`);
}

// How much the price has changed since the start of the period
function getPeriodChange(
	item: ItemDetails,
	series: PriceSeries,
	period: Period,
): { gp: number | null; percent: number | null } {
	// The same figures as the lists on the home page
	if (period === "24h") return { gp: item.change, percent: item.changePercent };

	const before = series.points.find((point) => point.high !== null)?.high;
	if (item.high === null || !before) return { gp: null, percent: null };
	const gp = item.high - before;
	return { gp, percent: (gp / before) * 100 };
}

// ---------- Key info ----------

function createFact(
	label: string,
	value: string,
	tone = "",
	link?: string,
): HTMLDivElement {
	const fact = createElement("div");
	const term = createElement("dt", "soft", label);
	if (link) {
		const anchor = createElement("a", "", label);
		anchor.href = link;
		anchor.append(createSymbol("next"));
		term.replaceChildren(anchor);
	}
	fact.append(term, createElement("dd", tone, value));
	return fact;
}

function showFacts(item: ItemDetails): void {
	const gain = (label: string, value: number | null) =>
		createFact(label, formatGain(value, formatFull), getTone(value));

	getElement("#facts", HTMLDListElement).replaceChildren(
		createFact("Buy price", formatFull(item.high)),
		createFact("Sell price", formatFull(item.low)),
		createFact("Traded in 24 hours", formatFull(item.volume)),
		createFact("Buy limit (4 hours)", formatFull(item.limit)),
		createFact("Tax", formatFull(item.tax)),
		gain("Margin", item.margin),
		createFact("ROI", formatPercent(item.roi), getTone(item.roi)),
		gain("Potential profit (full limit)", item.profit),
	);

	getElement("#alch", HTMLElement).hidden = item.highalch === null;
	getElement("#alch-facts", HTMLDListElement).replaceChildren(
		createFact("You get", formatFull(item.highalch)),
		createFact(
			"Nature rune price",
			formatFull(item.natureRune),
			"",
			getItemUrl("Nature rune"),
		),
		gain("Profit per cast", item.alchProfit),
		gain("Profit per hour", item.alchPerHour),
	);
}

// ---------- Recommended buy and sell ----------

interface FlipAdvice {
	flip: Flip | null; // null when it isn't recommended
	risk: "safe" | "risky" | "learned" | null;
	reason: string | null; // why it isn't
}

const VERDICTS = {
	safe: {
		title: "Safe flip",
		about: "Its price is steady and plenty are traded.",
		aboutLong: "It's cheaper than usual, and its price is steady.",
	},
	risky: {
		title: "Risky flip",
		about: "It can make a good profit, but its price moves more.",
		aboutLong: "It's a lot cheaper than usual, but it may not recover.",
	},
	learned: {
		title: "Learned flip",
		about: "",
		aboutLong:
			"It doesn't fit the safe or risky list, but similar price drops made money before. The profit is what those made on average.",
	},
	avoid: { title: "Not recommended", about: "", aboutLong: "" },
};

function showFlip(
	{ flip, risk, reason }: FlipAdvice,
	length: FlipLength,
): void {
	const isLong = length === "long";
	const verdict = getElement("#verdict", HTMLParagraphElement);
	const { title, about, aboutLong } = VERDICTS[risk ?? "avoid"];
	verdict.className = risk ?? "avoid";
	verdict.replaceChildren(createSymbol(risk ?? "avoid"), title);

	const isTooExpensive = flip?.amount === 0;
	getElement("#reason", HTMLParagraphElement).textContent = isTooExpensive
		? `One costs more than ${isLong ? "a tenth" : "a quarter"} of your budget, which is the most to put in one item.`
		: (reason ?? (isLong ? aboutLong : about));

	const facts = getElement("#flip-facts", HTMLDListElement);
	facts.replaceChildren();
	if (!flip) return;

	facts.append(
		createFact("Buy at", formatFull(flip.buyAt)),
		createFact("Sell at", formatFull(flip.sellAt)),
		createFact("Margin", formatGain(flip.margin, formatFull), "up"),
	);
	if (isTooExpensive) return;

	facts.append(
		createFact("Amount", formatFull(flip.amount)),
		createFact("You pay", formatFull(flip.cost)),
		createFact("Profit", formatGain(flip.profit, formatFull), "up"),
		createFact("Time to buy", getBuyTime(flip)),
		createFact("Time to sell", getSellTime(flip)),
	);
}

let latestFlip = 0;

async function loadFlip(budget: number, length: FlipLength): Promise<void> {
	const thisLoad = ++latestFlip;
	const result = getElement("#flip-result", HTMLDivElement);
	result.classList.add("loading");

	try {
		const advice = await api<FlipAdvice>(
			`${path}/flip?budget=${budget}&length=${length}`,
		);
		if (thisLoad !== latestFlip) return; // the budget was changed again
		showFlip(advice, length);
	} catch (error) {
		if (thisLoad !== latestFlip) return;
		getElement("#verdict", HTMLParagraphElement).replaceChildren();
		getElement("#flip-facts", HTMLDListElement).replaceChildren();
		getElement("#reason", HTMLParagraphElement).textContent =
			`Couldn't work out what to offer. ${errorText(error)}`;
	}
	result.classList.remove("loading");
}

// ---------- Charts ----------

const loadedSeries = new Map<Period, Promise<PriceSeries>>();

// The charts share their data, so each period is only loaded once
function getSeries(period: Period): Promise<PriceSeries> {
	let series = loadedSeries.get(period);
	if (!series) {
		series = api<PriceSeries>(`${path}/chart?period=${period}`);
		series.catch(() => loadedSeries.delete(period)); // so it can be tried again
		loadedSeries.set(period, series);
	}
	return series;
}

/**
 * Connects a chart to its period buttons. `draw` draws it, and returns a
 * message if there's nothing to draw. Returns a function that redraws it.
 */
function setUpChart(
	id: string,
	firstPeriod: Period,
	draw: (holder: HTMLElement, series: PriceSeries, period: Period) => string,
): () => void {
	const holder = getElement(`#${id} .chart`, HTMLDivElement);
	const note = getElement(`#${id} .chart-note`, HTMLParagraphElement);
	const buttons = getElement(`#${id} .periods`, HTMLDivElement);
	const useShortNames = buttons.classList.contains("short");
	let shown: { series: PriceSeries; period: Period } | null = null;
	let latest = 0;

	function redraw(): void {
		if (!shown || holder.clientWidth === 0) return;
		note.textContent = draw(holder, shown.series, shown.period);
	}

	async function load(period: Period): Promise<void> {
		const thisLoad = ++latest;
		for (const button of buttons.querySelectorAll("button")) {
			const isCurrent = button.dataset.period === period;
			button.setAttribute("aria-pressed", String(isCurrent));
		}
		holder.classList.add("loading"); // keeps the old chart, faded

		try {
			const series = await getSeries(period);
			if (thisLoad !== latest) return; // another period was picked
			shown = { series, period };
			redraw();
		} catch (error) {
			if (thisLoad !== latest) return;
			shown = null;
			holder.replaceChildren();
			note.textContent = `Couldn't load the chart. ${errorText(error)}`;
		}
		holder.classList.remove("loading");
	}

	buttons.replaceChildren(
		...PERIODS.map(({ period, name, short }) => {
			const button = createElement("button", "", useShortNames ? short : name);
			button.type = "button";
			button.dataset.period = period;
			if (useShortNames) button.setAttribute("aria-label", name);
			button.addEventListener("click", () => load(period));
			return button;
		}),
	);

	load(firstPeriod);
	new ResizeObserver(redraw).observe(holder); // also when the window resizes
	return redraw;
}

function showCharts(item: ItemDetails): void {
	// A day says little about an item that's rarely traded
	const firstPeriod: Period = item.volume >= 50 ? "24h" : "30d";

	const change = getElement("#change", HTMLParagraphElement);
	const rows = getElement("#rows", HTMLTableSectionElement);
	const oneLine = getElement("#one-line", HTMLButtonElement);
	const twoLines = getElement("#two-lines", HTMLButtonElement);
	const legend = getElement("#legend", HTMLParagraphElement);
	let showSell = false;

	const redrawPrices = setUpChart(
		"price-chart",
		firstPeriod,
		(holder, series, period) => {
			const { gp, percent } = getPeriodChange(item, series, period);
			const tone = getTone(gp);
			change.className = tone;
			change.textContent =
				gp === null
					? ""
					: `${formatGain(gp, formatFull)} ${formatMove(percent)} ${
							PERIODS.find((other) => other.period === period)?.short ?? ""
						}`;

			rows.replaceChildren(
				...series.points.toReversed().map((point) => {
					const row = document.createElement("tr");
					row.append(
						createElement("td", "", formatPointDate(point.time, period)),
						createElement("td", "", formatFull(point.high)),
						createElement("td", "", formatFull(point.low)),
						createElement("td", "", formatGain(point.margin, formatFull)),
						createElement(
							"td",
							"",
							formatFull(point.highVolume + point.lowVolume),
						),
					);
					return row;
				}),
			);

			return drawPriceChart(holder, series, period, {
				showSell,
				current: item.high,
				tone,
			});
		},
	);

	function setLines(sell: boolean): void {
		showSell = sell;
		oneLine.setAttribute("aria-pressed", String(!sell));
		twoLines.setAttribute("aria-pressed", String(sell));
		legend.hidden = !sell;
		redrawPrices();
	}
	oneLine.append(createSymbol("one-line"));
	twoLines.append(createSymbol("two-lines"));
	oneLine.addEventListener("click", () => setLines(false));
	twoLines.addEventListener("click", () => setLines(true));

	setUpChart("margin-chart", firstPeriod, (holder, series, period) =>
		drawMarginChart(holder, series, period, item.margin),
	);

	setUpChart("volume-chart", firstPeriod, (holder, series) => {
		const sum = (key: "highVolume" | "lowVolume") =>
			series.points.reduce((total, point) => total + point[key], 0);
		getElement("#buy-volume", HTMLElement).textContent = formatShort(
			sum("highVolume"),
		);
		getElement("#sell-volume", HTMLElement).textContent = formatShort(
			sum("lowVolume"),
		);
		return drawVolumeChart(holder, series);
	});
}

// ---------- Saved prices ----------

async function showSavedPrices(item: ItemDetails): Promise<void> {
	const table = getElement("#saved-table", HTMLTableElement);
	const note = getElement("#saved-note", HTMLParagraphElement);

	try {
		// Asking for the price saves it, if it has changed since last time
		if (isTracked(item.id)) await api(`${path}/price`);
		const saved = await api<SavedPrice[]>(`${path}/history`);

		note.textContent = isTracked(item.id)
			? "A price is saved when you open this page and it has changed."
			: "Track this item to save its price each time you open this page.";
		table.hidden = saved.length === 0;
		getElement("#saved-rows", HTMLTableSectionElement).replaceChildren(
			...saved.map(({ createdAt, high, low }) => {
				const row = document.createElement("tr");
				const date = new Date(createdAt).toLocaleString(undefined, {
					dateStyle: "medium",
					timeStyle: "short",
				});
				row.append(
					createElement("td", "", date),
					createElement("td", "", formatFull(high)),
					createElement("td", "", formatFull(low)),
				);
				return row;
			}),
		);
	} catch (error) {
		note.textContent = `Couldn't load your saved prices. ${errorText(error)}`;
	}
}

// ---------- Start ----------

async function start(): Promise<void> {
	const note = getElement("#note", HTMLParagraphElement);
	let item: ItemDetails;

	if (!name) {
		note.textContent = "Search for an item above to see its prices.";
		return;
	}

	try {
		item = await api<ItemDetails>(path);
	} catch (error) {
		note.textContent = `Couldn't open this item. ${errorText(error)}`;
		return;
	}

	showTop(item);
	showFacts(item);
	getElement("#similar", HTMLUListElement).replaceChildren(
		...item.similar.map(createItemCard),
	);
	getElement("#similar-section", HTMLElement).hidden =
		item.similar.length === 0;

	note.hidden = true;
	getElement("#content", HTMLDivElement).hidden = false;
	showCharts(item); // after showing the page, so the charts know their width
	setUpFlipForm(loadFlip);

	onTrackedChange(() => showSavedPrices(item));
	loadTracked().catch((error: unknown) => {
		showMessage(`Couldn't load your tracked items. ${errorText(error)}`, true);
		getElement("#saved-note", HTMLParagraphElement).textContent =
			"Couldn't load your saved prices.";
	});
}

start();

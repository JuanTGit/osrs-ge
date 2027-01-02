// Works out the price change, margin and profit of every item,
// and picks the lists of highlights from them.

import { isOdd } from "./advice.js";
import { remember } from "./remember.js";
import { getMargin, getTax } from "./tax.js";
import type { Steps, Trades } from "./trades.js";
import {
	getItems,
	getLast3Weeks,
	getLastDay,
	getLastWeek,
	getLatestPrices,
	type WikiItem,
} from "./wiki.js";

const NATURE_RUNE = 561; // each High Alchemy cast uses one
const CASTS_PER_HOUR = 1200;
const LIMIT_HOURS = 4; // buy limits reset every 4 hours

// With fewer trades than this in a day, a price says little about an item
const MIN_VOLUME = 100;
const HIGH_VOLUME = 100_000;

export interface MarketItem extends WikiItem {
	price: number | null; // the main price shown: high, or low without a high
	high: number | null; // what buyers last paid
	low: number | null; // what sellers last got
	lastTraded: number | null; // milliseconds
	change: number | null; // of the price, over the last 24 hours
	changePercent: number | null;
	volume: number; // how many were traded in the last 24 hours
	tax: number | null;
	margin: number | null; // what you keep per item, after tax
	roi: number | null; // the margin as a percentage of what you paid
	profit: number | null; // the margin on a full buy limit
	alchProfit: number | null; // per High Alchemy cast
	alchPerHour: number | null; // null when it loses money

	// Which lists it can be on. One odd trade isn't enough for any of them.
	isRising: boolean;
	isFalling: boolean;
	canFlip: boolean;
	canAlch: boolean;
}

interface Market {
	at: number; // when its prices were fetched, in milliseconds
	items: MarketItem[];
	natureRune: number | null; // its price
	traded: number; // gp that changed hands in the last 24 hours
	trades: Trades[]; // what it was worked out from
}

// Adds up one item's trades over the last 24 hours
function summariseDay(hours: Steps) {
	let highVolume = 0;
	let lowVolume = 0;
	let highTotal = 0; // gp
	let lowTotal = 0;
	let firstHigh: number | null = null; // the price about 24 hours ago
	let firstLow: number | null = null;

	for (const hour of hours) {
		if (!hour) continue; // nobody traded it that hour
		highVolume += hour.highPriceVolume;
		lowVolume += hour.lowPriceVolume;
		highTotal += (hour.avgHighPrice ?? 0) * hour.highPriceVolume;
		lowTotal += (hour.avgLowPrice ?? 0) * hour.lowPriceVolume;
		firstHigh ??= hour.avgHighPrice;
		firstLow ??= hour.avgLowPrice;
	}

	return {
		volume: highVolume + lowVolume,
		traded: highTotal + lowTotal,
		averageHigh: highVolume > 0 ? highTotal / highVolume : null,
		averageLow: lowVolume > 0 ? lowTotal / lowVolume : null,
		firstHigh,
		firstLow,
	};
}

function getChange(now: number | null, before: number | null): number | null {
	return now === null || before === null ? null : Math.round(now - before);
}

function createMarketItem(
	trades: Trades,
	day: ReturnType<typeof summariseDay>,
	natureRune: number | null,
): MarketItem {
	const { item, latest } = trades;
	const { high = null, low = null } = latest ?? {};
	const highTime = (latest?.highTime ?? 0) * 1000;
	const lowTime = (latest?.lowTime ?? 0) * 1000;
	const anHourAgo = Date.now() - 60 * 60 * 1000;

	const price = high ?? low;
	const before = high === null ? day.firstLow : day.firstHigh;
	const change = getChange(price, before);
	const lowChange = getChange(low, day.firstLow) ?? 0;

	const margin = getMargin(item.id, high, low);
	const averageMargin = getMargin(item.id, day.averageHigh, day.averageLow);

	const alchProfit =
		item.highalch === null || high === null || natureRune === null
			? null
			: item.highalch - high - natureRune;
	const alchsPerHour =
		item.limit === null
			? null
			: Math.min(CASTS_PER_HOUR, item.limit / LIMIT_HOURS);

	const isTraded = day.volume >= MIN_VOLUME;

	return {
		...item,
		price,
		high,
		low,
		lastTraded: Math.max(highTime, lowTime) || null,
		change,
		changePercent:
			change === null || before === null ? null : (change / before) * 100,
		volume: day.volume,
		tax: high === null ? null : getTax(item.id, high),
		margin,
		roi: margin === null || low === null ? null : (margin / low) * 100,
		profit:
			margin === null || item.limit === null ? null : margin * item.limit,
		alchProfit,
		alchPerHour:
			alchProfit === null || alchProfit <= 0 || alchsPerHour === null
				? null
				: Math.round(alchProfit * alchsPerHour),

		// The buy and sell price both moved the same way
		isRising: isTraded && (change ?? 0) > 0 && lowChange > 0,
		isFalling: isTraded && (change ?? 0) < 0 && lowChange < 0,

		// Both prices are fresh, the day's average made money too, and nothing
		// suggests that someone is manipulating it
		canFlip:
			isTraded &&
			highTime > anHourAgo &&
			lowTime > anHourAgo &&
			(margin ?? 0) > 0 &&
			(averageMargin ?? 0) > 0 &&
			!isOdd(trades),
		canAlch: isTraded && highTime > anHourAgo,
	};
}

// Prices are at most a minute old
export const getMarket = remember(60 * 1000, async (): Promise<Market> => {
	const [items, latest, hours, week, days] = await Promise.all([
		getItems(),
		getLatestPrices(),
		getLastDay(),
		getLastWeek(),
		getLast3Weeks(),
	]);
	const natureRune = latest[NATURE_RUNE]?.high ?? null;
	const at = Date.now();
	let traded = 0;

	const trades = items.map((item) => ({
		item,
		at: at / 1000,
		latest: latest[item.id],
		hours: hours.map((hour) => hour[item.id]),
		week: week.map((step) => step[item.id]),
		days: days.map((day) => day[item.id]),
	}));
	const marketItems = trades.map((itemTrades) => {
		const day = summariseDay(itemTrades.hours);
		traded += day.traded;
		return createMarketItem(itemTrades, day, natureRune);
	});

	return { at, items: marketItems, natureRune, traded, trades };
});

// ---------- Lists ----------

interface List {
	title: string;
	about: string;
	column: "price" | "change" | "margin" | "profit" | "alchPerHour"; // what it's sorted by
	includes: (item: MarketItem) => boolean;
	lowestFirst?: boolean;
}

// Enough are traded in a day to fill the buy limit
const canFillLimit = (item: MarketItem) =>
	item.canFlip && item.limit !== null && item.volume >= item.limit;

const LISTS: Record<string, List> = {
	gainers: {
		title: "Top gainers",
		about: "The biggest price rises of the last 24 hours.",
		column: "change",
		includes: (item) => item.isRising,
	},
	losers: {
		title: "Top losers",
		about: "The biggest price drops of the last 24 hours.",
		column: "change",
		includes: (item) => item.isFalling,
		lowestFirst: true,
	},
	"high-volume": {
		title: "High volume profit",
		about:
			"Profit from flipping a full buy limit, for items traded over 100,000 times a day. Leaves out items that may be manipulated.",
		column: "profit",
		includes: (item) => canFillLimit(item) && item.volume >= HIGH_VOLUME,
	},
	margins: {
		title: "Largest margins",
		about:
			"What you keep per item when you buy at the sell price and sell at the buy price, after tax. Leaves out items that may be manipulated.",
		column: "margin",
		includes: (item) => item.canFlip,
	},
	profitable: {
		title: "Most profitable",
		about:
			"Profit from flipping a full 4-hour buy limit, after tax. Leaves out items that may be manipulated.",
		column: "profit",
		includes: canFillLimit,
	},
	f2p: {
		title: "Most profitable F2P",
		about:
			"Profit from flipping a full buy limit, for items free players can trade. Leaves out items that may be manipulated.",
		column: "profit",
		includes: (item) => canFillLimit(item) && !item.members,
	},
	"tax-free": {
		title: "Tax-free profit",
		about:
			"Profit from flipping a full buy limit, for items the Grand Exchange doesn't tax. Leaves out items that may be manipulated.",
		column: "profit",
		includes: (item) => canFillLimit(item) && item.tax === 0,
	},
	expensive: {
		title: "Most expensive",
		about: "The highest prices in the game, even if they're rarely traded.",
		column: "price",
		includes: (item) => item.price !== null,
	},
	alchs: {
		title: "Profitable alchs",
		about:
			"Profit per hour from High Alchemy, after paying for the item and a nature rune.",
		column: "alchPerHour",
		includes: (item) => item.canAlch && item.alchPerHour !== null,
	},
};

function pickItems(items: MarketItem[], list: List, count: number) {
	const value = (item: MarketItem) => item[list.column] ?? 0;
	return items
		.filter(list.includes)
		.sort((a, b) =>
			list.lowestFirst ? value(a) - value(b) : value(b) - value(a),
		)
		.slice(0, count);
}

// Everything the home page shows
export async function getHighlights() {
	const { items, traded } = await getMarket();

	return {
		traded,
		rising: items.filter((item) => item.isRising).length,
		falling: items.filter((item) => item.isFalling).length,
		lists: Object.entries(LISTS).map(([type, list]) => ({
			type,
			title: list.title,
			column: list.column,
			items: pickItems(items, list, 8),
		})),
	};
}

// One list in full, or undefined if there's no list with that name
export async function getList(type: string) {
	const list = Object.hasOwn(LISTS, type) ? LISTS[type] : undefined;
	if (!list) return undefined;

	const { items } = await getMarket();
	return {
		lists: Object.entries(LISTS).map(([type, { title }]) => ({ type, title })),
		title: list.title,
		about: list.about,
		column: list.column,
		items: pickItems(items, list, 100),
	};
}

// ---------- One item ----------

// The items closest in price that are traded often enough to compare
function findSimilar(items: MarketItem[], item: MarketItem, count: number) {
	const { price } = item;
	if (price === null) return [];

	// Compares by how many times more or less something costs, not by gp
	const distance = (other: MarketItem) =>
		Math.abs(Math.log((other.price ?? 0) / price));

	return items
		.filter((other) => other.id !== item.id && other.volume >= MIN_VOLUME)
		.sort((a, b) => distance(a) - distance(b))
		.slice(0, count);
}

export async function getItemDetails(id: number) {
	const { items, natureRune } = await getMarket();
	const item = items.find((item) => item.id === id);
	if (!item) return undefined;

	return { ...item, natureRune, similar: findSimilar(items, item, 6) };
}

// Prices and changes by item ID, for the tracked items
export async function getMarketItems(): Promise<Map<number, MarketItem>> {
	const { items } = await getMarket();
	return new Map(items.map((item) => [item.id, item]));
}

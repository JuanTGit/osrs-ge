// Everything that describes items comes from the OSRS Wiki.

import { remember } from "./remember.js";
import { getMargin } from "./tax.js";

// Docs: https://oldschool.runescape.wiki/w/RuneScape:Real-time_Prices
export const PRICES_API = "https://prices.runescape.wiki/api/v2/osrs";

const HEADERS = {
	"User-Agent":
		"osrs-drop-simulator (https://github.com/JuanTGit/osrs-drop-simulator)",
};

export async function fetchWiki<T>(path: string): Promise<T> {
	const response = await fetch(PRICES_API + path, { headers: HEADERS });

	if (!response.ok) {
		throw new Error(`The wiki answered ${response.status} for ${path}`);
	}

	return (await response.json()) as T;
}

// ---------- Items ----------

export interface WikiItem {
	id: number;
	name: string;
	icon: string; // file name on the wiki, e.g. "Abyssal whip.png"
	examine: string;
	members: boolean;
	limit: number | null; // most you can buy every 4 hours, null if unknown
	highalch: number | null; // what High Alchemy pays, null if it can't be used
}

// The full item list is large and rarely changes, so keep it for 6 hours
// instead of downloading it again on every search.
export const getItems = remember(6 * 60 * 60 * 1000, async () => {
	const items = await fetchWiki<
		(Omit<WikiItem, "limit" | "highalch"> & {
			limit?: number;
			highalch?: number;
		})[]
	>("/mapping");

	return items.map(
		({ id, name, icon, examine, members, limit, highalch }): WikiItem => ({
			id,
			name,
			icon,
			examine,
			members,
			limit: limit || null,
			highalch: highalch ?? null,
		}),
	);
});

export async function searchItems(
	query: string,
	limit = 10,
): Promise<WikiItem[]> {
	const text = query.trim().toLowerCase();
	if (!text) return [];

	const matches = (await getItems()).filter((item) =>
		item.name.toLowerCase().includes(text),
	);

	// Names that start with the search text come first, then alphabetical
	const rank = (item: WikiItem) =>
		item.name.toLowerCase().startsWith(text) ? 0 : 1;
	return matches
		.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
		.slice(0, limit);
}

// Ignores upper and lower case, since item names don't follow one pattern
// (e.g. "Abyssal whip" but "3rd Age axe")
export async function findItemByName(
	name: string,
): Promise<WikiItem | undefined> {
	const text = name.trim().toLowerCase();
	return (await getItems()).find((item) => item.name.toLowerCase() === text);
}

export async function findItemById(id: number): Promise<WikiItem | undefined> {
	return (await getItems()).find((item) => item.id === id);
}

// ---------- Prices right now ----------

// "high" is what buyers last paid, "low" is what sellers last got.
// They're null when nobody has traded the item recently. Times are in seconds.
export interface LatestPrice {
	high: number | null;
	highTime: number | null;
	low: number | null;
	lowTime: number | null;
}

// Every item's latest price, by item ID
export async function getLatestPrices(): Promise<Record<string, LatestPrice>> {
	const { data } = await fetchWiki<{ data: Record<string, LatestPrice> }>(
		"/latest",
	);
	return data;
}

// ---------- The last day, week and 3 weeks ----------

// Average prices over some time, and how many were traded at them
export interface AveragePrice {
	avgHighPrice: number | null;
	avgLowPrice: number | null;
	highPriceVolume: number;
	lowPriceVolume: number;
}

export type Step = Record<string, AveragePrice>; // by item ID

// Makes a function that gets the last `count` full steps, oldest first.
// A step that's over doesn't change, so each one is only downloaded once.
function keepSteps(path: string, hours: number, count: number) {
	const length = hours * 60 * 60; // the wiki counts in seconds
	const saved = new Map<number, Step>();

	async function download(start: number) {
		const { data } = await fetchWiki<{ data: Step }>(
			`${path}?timestamp=${start}`,
		);
		// It's empty if the wiki hasn't finished that step yet, so ask again later
		if (Object.keys(data).length > 0) saved.set(start, data);
	}

	return async (): Promise<Step[]> => {
		const now = Math.floor(Date.now() / 1000 / length) * length;
		const first = now - count * length;
		const starts = Array.from({ length: count }, (_, i) => first + i * length);

		for (const start of saved.keys()) {
			if (start < first) saved.delete(start);
		}

		// A few at a time, to go easy on the wiki
		const missing = starts.filter((start) => !saved.has(start));
		for (let i = 0; i < missing.length; i += 8) {
			await Promise.all(missing.slice(i, i + 8).map(download));
		}

		return starts.map((start) => saved.get(start) ?? {});
	};
}

export const getLastDay = keepSteps("/1h", 1, 24);

// The last 8 days: today, and the week before it to compare with
export const getLastWeek = keepSteps("/6h", 6, 4 * 8);

// The last 21 full days, to know what an item usually costs
export const getLast3Weeks = keepSteps("/24h", 24, 21);

// ---------- Past prices of one item, for the charts ----------

export interface PricePoint {
	time: number; // milliseconds, ready for new Date()
	high: number | null; // average price, or null if nobody bought it then
	low: number | null;
	highVolume: number; // how many were traded at about that price
	lowVolume: number;
	margin: number | null;
}

export interface PriceSeries {
	start: number;
	end: number;
	points: PricePoint[];
}

// The periods the wiki accepts
const PERIODS = ["6h", "24h", "7d", "30d", "6m", "1y"];

export function isPeriod(text: string): boolean {
	return PERIODS.includes(text);
}

export async function getPriceSeries(
	id: number,
	period: string,
): Promise<PriceSeries> {
	const series = await fetchWiki<{
		startTimestamp: number;
		endTimestamp: number;
		data: (AveragePrice & { timestamp: number })[];
	}>(`/timeseries?id=${id}&lookback=${period}`);

	// The wiki uses seconds and decimals; the page wants milliseconds and whole gp
	const round = (price: number | null) =>
		price === null ? null : Math.round(price);

	return {
		start: series.startTimestamp * 1000,
		end: series.endTimestamp * 1000,
		points: series.data.map((point) => {
			const high = round(point.avgHighPrice);
			const low = round(point.avgLowPrice);
			return {
				time: point.timestamp * 1000,
				high,
				low,
				highVolume: point.highPriceVolume,
				lowVolume: point.lowPriceVolume,
				margin: getMargin(id, high, low),
			};
		}),
	};
}

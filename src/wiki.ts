// Everything that describes items comes from the OSRS Wiki.

// Docs: https://oldschool.runescape.wiki/w/RuneScape:Real-time_Prices
export const PRICES_API = "https://prices.runescape.wiki/api/v2/osrs";

export const HEADERS = {
	"User-Agent":
		"osrs-drop-simulator (https://github.com/JuanTGit/osrs-drop-simulator)",
};

export interface WikiItem {
	id: number;
	name: string;
	icon: string; // file name on the wiki, e.g. "Abyssal whip.png"
	members: boolean;
}

export interface PricePoint {
	time: number; // milliseconds, ready for new Date()
	high: number | null; // average price, or null if nobody bought it then
	low: number | null;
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
	const response = await fetch(
		`${PRICES_API}/timeseries?id=${id}&lookback=${period}`,
		{ headers: HEADERS },
	);

	if (!response.ok) {
		throw new Error(`Failed to fetch past prices (${response.status})`);
	}

	const series = (await response.json()) as {
		startTimestamp: number;
		endTimestamp: number;
		data: {
			timestamp: number;
			avgHighPrice: number | null;
			avgLowPrice: number | null;
		}[];
	};

	// The wiki uses seconds and decimals; the page wants milliseconds and whole gp
	const round = (price: number | null) =>
		price === null ? null : Math.round(price);

	return {
		start: series.startTimestamp * 1000,
		end: series.endTimestamp * 1000,
		points: series.data.map((point) => ({
			time: point.timestamp * 1000,
			high: round(point.avgHighPrice),
			low: round(point.avgLowPrice),
		})),
	};
}

// The full item list is large and rarely changes, so keep it in memory
// instead of downloading it again on every search.
const MAX_AGE_MS = 6 * 60 * 60 * 1000; // 6 hours
let items: WikiItem[] = [];
let fetchedAt = 0;
let pending: Promise<WikiItem[]> | null = null;

async function downloadItems(): Promise<WikiItem[]> {
	const response = await fetch(`${PRICES_API}/mapping`, {
		headers: HEADERS,
	});

	if (!response.ok) {
		throw new Error(`Failed to fetch item list (${response.status})`);
	}

	const data = (await response.json()) as WikiItem[];
	items = data.map(({ id, name, icon, members }) => ({
		id,
		name,
		icon,
		members,
	}));
	fetchedAt = Date.now();
	return items;
}

async function getItems(): Promise<WikiItem[]> {
	if (items.length > 0 && Date.now() - fetchedAt < MAX_AGE_MS) return items;

	// Searches that arrive during a download share it
	pending ??= downloadItems().finally(() => {
		pending = null;
	});

	try {
		return await pending;
	} catch (error) {
		if (items.length > 0) return items; // an old list beats no list
		throw error;
	}
}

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

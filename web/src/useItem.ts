// What the server knows about one item: its prices, what to offer for it, and its
// past prices.

import type { Flip, FlipLength } from "../../shared/budget.js";
import type { Period, PriceSeries } from "../../shared/chart.js";
import type { MarketItem } from "../../shared/items.js";
import type { Risk } from "./flips.js";
import { MINUTE, useLive } from "./useLive.js";

const getPath = (name: string) => `/items/${encodeURIComponent(name)}`;

export interface ItemDetails extends MarketItem {
	natureRune: number | null; // the price of a nature rune
	similar: MarketItem[]; // the ones closest in price
}

export const useItem = (name: string) =>
	useLive<ItemDetails>(getPath(name), {});

// ---------- What to offer ----------

export interface Advice {
	flip: Flip | null; // null when it isn't recommended
	risk: Risk | null; // the list it's on
	reason: string | null; // why it isn't on one
	name: string;
	budget: number;
	length: FlipLength;
}

export function useAdvice(name: string, budget: number, length: FlipLength) {
	const { data, ...rest } = useLive<Advice>(
		`${getPath(name)}/flip?budget=${budget}&length=${length}`,
		{ name, budget, length },
	);
	// Another item's offer would be misleading, even while it's faded
	return { advice: data?.name === name ? data : null, ...rest };
}

// ---------- Past prices ----------

export const PERIODS: Record<Period, string> = {
	"24h": "24 hours",
	"7d": "7 days",
	"30d": "30 days",
	"6m": "6 months",
	"1y": "1 year",
};

export interface ItemSeries extends PriceSeries {
	name: string;
	period: Period;
}

export function useSeries(name: string, period: Period) {
	const { data, ...rest } = useLive<ItemSeries>(
		`${getPath(name)}/chart?period=${period}`,
		{ name, period },
		5 * MINUTE, // how often the wiki adds a price
	);
	return { series: data?.name === name ? data : null, ...rest };
}

export type Chart = ReturnType<typeof useSeries>;

// Your budget, how long a flip may take, and what to offer for one.

import { formatHours } from "./format.js";

export const LENGTHS = {
	quick: "Usually bought and sold within the same day.",
	overnight: "Buys while you sleep, and sells the next day.",
	long: "Buys while it's cheap, and waits for its usual price. If that takes more than 2 weeks, sell it anyway.",
};

export type FlipLength = keyof typeof LENGTHS;

// What to offer for an item, as worked out by src/flips.ts
export interface Flip {
	buyAt: number;
	sellAt: number;
	margin: number;
	amount: number;
	cost: number;
	profit: number;
	hoursToBuy: number | null; // null for long-term flips, which take days
	hoursToSell: number | null;
}

export const getBuyTime = ({ hoursToBuy }: Flip) =>
	hoursToBuy === null ? "up to a day" : formatHours(hoursToBuy);

export const getSellTime = ({ hoursToSell }: Flip) =>
	hoursToSell === null ? "up to 2 weeks" : formatHours(hoursToSell);

const AMOUNT =
	/^(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s*(k|thousand|m|mill?(?:ions?)?|b|bill?(?:ions?)?)?\s*(?:gp)?$/i;
const UNITS: Record<string, number> = { k: 1e3, t: 1e3, m: 1e6, b: 1e9 };

// Reads "10m", "10 mil", "1.5b", "500k" or "2,500,000". Null if it can't.
export function parseBudget(text: string): number | null {
	const match = AMOUNT.exec(text.trim());
	if (!match) return null;

	const [, whole = "", decimals = "", unit = ""] = match;
	const number = Number.parseFloat(whole.replaceAll(",", "") + decimals);
	const budget = Math.round(number * (UNITS[unit.charAt(0).toLowerCase()] ?? 1));
	return Number.isSafeInteger(budget) && budget > 0 ? budget : null;
}

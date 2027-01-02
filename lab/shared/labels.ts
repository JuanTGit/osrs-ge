// Names for the flip finder's rules, and how to write their numbers.

import type { CheckName, Range } from "../../src/rules.js";

const full = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const UNITS = {
	number: { scale: 1, suffix: "" },
	gp: { scale: 1, suffix: " gp" },
	percent: { scale: 100, suffix: "%" },
	hours: { scale: 1, suffix: " hours" },
	days: { scale: 1, suffix: " days" },
};

export type Unit = keyof typeof UNITS;

interface Label {
	name: string;
	unit: Unit;
}

// Everything an item is judged on
export const CHECKS: Record<CheckName, Label> = {
	trades: { name: "Traded in the last 24 hours", unit: "number" },
	hoursTraded: { name: "Hours it was traded both ways, of 24", unit: "number" },
	hoursAgo: { name: "Time since it was last traded both ways", unit: "hours" },
	margin: { name: "Profit, compared with what you pay", unit: "percent" },
	fall: { name: "Price drop in 6 hours, compared with the profit", unit: "percent" },
	losingHours: { name: "Hours without a profit", unit: "percent" },
	movement: { name: "Usual price swings, compared with the profit", unit: "percent" },
	amount: { name: "How many you can expect to flip", unit: "number" },

	daysTraded: { name: "Days it was traded, of 20", unit: "number" },
	tradesPerDay: { name: "Bought or sold a day, whichever is less", unit: "number" },
	goldPerDay: { name: "What those are worth", unit: "gp" },
	price: { name: "Price", unit: "gp" },
	dip: { name: "How much cheaper than usual", unit: "percent" },
	swing: { name: "Lowest to highest price in 3 weeks", unit: "percent" },
	trend: { name: "Rise or fall over 3 weeks", unit: "percent" },
	gap: { name: "Profit if its price never recovers", unit: "percent" },
	expected: { name: "Profit expected from similar drops", unit: "percent" },

	weekTraded: { name: "Part of last week it was traded", unit: "percent" },
	usualPrice: { name: "Price, compared with last week", unit: "percent" },
	usualTrades: { name: "Trades, compared with last week", unit: "percent" },
	busiestHour: { name: "Busiest hour's share of the day's trades", unit: "percent" },
	usualGap: { name: "Gap between its prices, compared with last week", unit: "percent" },
};

// The other numbers the flip finder uses
export const NUMBERS = {
	slots: { name: "Offers you can have at once", unit: "number" },
	yourTrades: { name: "Share of the trades it counts on for you", unit: "percent" },
	budgetShare: { name: "Most of your budget in one item", unit: "percent" },
	tradeHours: { name: "Buys no more than what's traded in", unit: "hours" },
	giveUp: { name: "How much of the gap to give up, to be filled first", unit: "percent" },
	goldPerItem: { name: "Most gold in one item", unit: "gp" },
	sellAt: { name: "Sells at this much of the usual price", unit: "percent" },
	days: { name: "Waits this long for that price", unit: "days" },
} satisfies Record<string, Label>;

// 0.025 as "2.5%", 1500 as "1,500 gp", or 0.25 as "15 minutes"
export function formatUnit(value: number, unit: Unit): string {
	if (!Number.isFinite(value)) return "–";
	if (unit === "hours" && value > 0 && value < 1) {
		const minutes = Math.max(1, Math.round(value * 60));
		return minutes === 1 ? "1 minute" : `${minutes} minutes`;
	}

	const { scale, suffix } = UNITS[unit];
	const size = Math.abs(value * scale);
	const text = (size >= 1e6 ? whole : full).format(size) + suffix;
	const isOne = size === 1 && (unit === "hours" || unit === "days");
	return (value < 0 ? "−" : "") + (isOne ? text.slice(0, -1) : text);
}

// "at least 2%", "under 60%" or "85% to 115%"
export function formatRange({ min, max }: Range, unit: Unit): string {
	if (min !== undefined && max !== undefined) {
		return `${formatUnit(min, unit)} to ${formatUnit(max, unit)}`;
	}
	if (min !== undefined) return `at least ${formatUnit(min, unit)}`;
	if (max !== undefined) return `under ${formatUnit(max, unit)}`;
	return "anything";
}

// Reads an item's past trades: what it cost on average, how many were traded,
// and how different that is from usual.

import type { AveragePrice, LatestPrice, WikiItem } from "./wiki.js";

export type Steps = (AveragePrice | undefined)[]; // undefined when nobody traded it

// Everything known about one item's trades at some moment
export interface Trades {
	item: WikiItem;
	at: number; // that moment, in seconds
	latest: LatestPrice | undefined;
	hours: Steps; // the last 24, oldest first
	week: Steps; // the last 8 days in steps of 6 hours, oldest first
	days: Steps; // the last 21 full days, oldest first
}

// ---------- Averages ----------

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

export const average = (numbers: number[]) => sum(numbers) / numbers.length;

export const median = (numbers: number[]) =>
	[...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? NaN;

interface Side {
	price: number;
	volume: number;
}

// One side of the trades: what buyers paid (high) or what sellers got (low)
export function getSide(steps: Steps, side: "high" | "low"): Side[] {
	const trades: Side[] = [];
	for (const step of steps) {
		if (!step) continue;
		const isHigh = side === "high";
		const price = isHigh ? step.avgHighPrice : step.avgLowPrice;
		const volume = isHigh ? step.highPriceVolume : step.lowPriceVolume;
		if (price !== null) trades.push({ price, volume });
	}
	return trades;
}

export const getVolume = (side: Side[]) => sum(side.map(({ volume }) => volume));

export const getAverage = (side: Side[]) =>
	sum(side.map(({ price, volume }) => price * volume)) / getVolume(side);

// The average price of the newest trades. One alone could be odd, so it goes
// back until there are 3.
export function getNewestPrice(side: Side[]): number {
	let start = side.length;
	while (start > 0 && getVolume(side.slice(start)) < 3) start--;
	return getAverage(side.slice(start));
}

// How many were traded, whichever way
export function getAllVolume(steps: Steps): number {
	let volume = 0;
	for (const step of steps) {
		if (step) volume += step.highPriceVolume + step.lowPriceVolume;
	}
	return volume;
}

// The steps in which it was traded both ways, and the price in the middle
export function getMiddles(steps: Steps) {
	const middles: { high: number; low: number; middle: number }[] = [];
	for (const step of steps) {
		if (!step || step.avgHighPrice === null || step.avgLowPrice === null) {
			continue;
		}
		const { avgHighPrice: high, avgLowPrice: low } = step;
		middles.push({ high, low, middle: (high + low) / 2 });
	}
	return middles;
}

export const getMiddle = (steps: Steps) =>
	average(getMiddles(steps).map(({ middle }) => middle));

// One price for each step, to draw as a line: the one in the middle, or the only
// one when it was traded just one way. Null when nobody traded it.
export const getPrices = (steps: Steps): (number | null)[] =>
	steps.map((step) => {
		const { avgHighPrice: high = null, avgLowPrice: low = null } = step ?? {};
		return high === null || low === null ? (high ?? low) : (high + low) / 2;
	});

// ---------- Is it different from usual? ----------

// How an item's last day compares with the week before it: 1 is the same as
// usual, and 2 is twice as much
export function compareWithWeek({ hours, week }: Trades) {
	const before = week.slice(0, -4);
	const usual = getMiddles(before);
	const days = [0, 1, 2, 3, 4, 5, 6].map((day) =>
		getAllVolume(before.slice(day * 4, day * 4 + 4)),
	);

	const volume = getAllVolume(hours);
	const high = getAverage(getSide(hours, "high"));
	const low = getAverage(getSide(hours, "low"));
	const usualGap = median(usual.map(({ high, low }) => (high - low) / high));

	return {
		weekTraded: usual.length / before.length, // the part with trades both ways
		price: getMiddle(hours) / median(usual.map(({ middle }) => middle)),
		volume: volume / median(days),
		gap: usualGap > 0 ? (high - low) / high / usualGap : Infinity,
		busiestHour: Math.max(...hours.map((hour) => getAllVolume([hour]))) / volume,
	};
}

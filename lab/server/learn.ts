// Looks back at every item that was cheaper than usual, and works out what buying
// it would have made. That's what the flip finder learns from: see lessons.ts for
// when it does, and trees.ts for how.

import { describeUsual, getAdvice } from "../../src/advice.js";
import { describeDrop, NUMBERS } from "../../src/learned.js";
import { RULES, type Rules } from "../../src/rules.js";
import { getTax } from "../../src/tax.js";
import { isCheck } from "./find.js";
import { DAYS_BEFORE, type History, type ItemHistory, lookUp } from "./history.js";
import { getGap, getGoingPrice, getReach } from "./simulate.js";

const HOUR = 60 * 60;

// How many days one of these flips can take: one to buy, two weeks of waiting,
// and some time to sell
export const LONGEST = 16;

// Looser than the flip finder's own rules, so that it also learns from flips
// that didn't work out
const WIDE: Rules = JSON.parse(JSON.stringify(RULES));
WIDE.yourTrades = 1;
WIDE.long.goldPerItem = Number.MAX_SAFE_INTEGER;
const LEAST: Partial<Record<string, number>> = {
	tradesPerDay: 5,
	goldPerDay: 500_000,
	price: 1_000,
	dip: 0.005,
};
for (const [name, needs] of Object.entries(WIDE.long.checks)) {
	const min = LEAST[name];
	const range = min === undefined ? {} : { min };
	needs.safe = needs.risky = needs.learned = range;
}

const LOOKS = { hoursAwake: 16, checkHours: 2 };
const SHARE = 0.25; // of the trades at your price
const MOST_GOLD = 10_000_000;
const WAIT = RULES.long.days * 24;
const FARTHEST = 0.3; // one huge win or loss doesn't teach more than this

// What buying an item at this moment would have made, as a share of what it
// cost. It's followed just like in a test, but on its own: you always have a
// free slot and enough gold.
function getResult(
	{ item, hours }: ItemHistory,
	start: number,
	offer: { buyAt: number; sellAt: number },
	tradesPerDay: number,
	isLook: Uint8Array,
): number {
	let { buyAt } = offer;
	const limit = item.limit ?? 0;
	const amount = Math.floor(
		Math.min(tradesPerDay * SHARE, limit * 6, MOST_GOLD / buyAt),
	);
	if (amount < 1) return NaN;

	const gap = getGap(hours, start);
	let left = amount;
	let paid = 0;
	let part = 0;
	let limitSince = -Infinity;
	let limitUsed = 0;
	let hour = start;
	for (; hour < start + 24 && left > 0; hour++) {
		if (isLook[hour] && hour > start) {
			const going = getGoingPrice(hours, hour, "low") + 1;
			if (going < offer.sellAt * 0.97) buyAt = going;
		}
		const price = hours.low[hour] ?? NaN;
		if (Number.isNaN(price)) continue;
		part += (hours.lowVolume[hour] ?? 0) * SHARE * getReach(buyAt - price, gap, buyAt);
		const yours = Math.floor(part);
		part -= yours;
		if (hour - limitSince >= 4) {
			limitSince = hour;
			limitUsed = 0;
		}
		const bought = Math.min(yours, left, limit - limitUsed);
		limitUsed += bought;
		left -= bought;
		paid += bought * buyAt;
	}

	let stock = amount - left;
	let earned = 0;
	let asked = NaN;
	part = 0;
	const giveUp = hour + WAIT;
	const end = Math.min(hours.high.length, start + LONGEST * 24);
	const sell = (count: number, price: number) => {
		stock -= count;
		earned += count * (price - getTax(item.id, price));
	};
	for (; hour < end && stock > 0; hour++) {
		if (isLook[hour]) {
			const going = getGoingPrice(hours, hour, "high") - 1;
			asked = hour >= giveUp || going >= offer.sellAt ? going : NaN;
		}
		const price = hours.high[hour] ?? NaN;
		if (Number.isNaN(asked) || Number.isNaN(price)) continue;
		part += (hours.highVolume[hour] ?? 0) * SHARE * getReach(price - asked, gap, asked);
		const yours = Math.floor(part);
		part -= yours;
		sell(Math.min(yours, stock), asked);
	}
	if (stock > 0) sell(stock, getGoingPrice(hours, hour, "high") - 1 || 0);
	return (earned - paid) / (amount * offer.buyAt);
}

// Past flips: `values` has NUMBERS numbers for each
export interface PastFlips {
	times: Float64Array;
	values: Float32Array;
	results: Float32Array;
}

const LOOK_EVERY = 4; // hours

// Every item that was cheap, at many moments from `from` until `until`
export function gather(
	history: History,
	from: number,
	until: number,
	onProgress: (done: number) => void,
): PastFlips {
	const times: number[] = [];
	const values: number[] = [];
	const results: number[] = [];
	const getHour = (time: number) => (time - history.start) / HOUR;
	const isLook = Uint8Array.from({ length: history.hours }, (_, hour) =>
		isCheck(history.start + hour * HOUR, LOOKS) ? 1 : 0,
	);

	for (let hour = getHour(from); hour < getHour(until); hour += LOOK_EVERY) {
		for (const prices of history.items) {
			if (!isTraded(prices, hour)) continue;
			const trades = lookUp(history, prices, hour);
			const { offer, risk, checks } = getAdvice(trades, "long", WIDE);
			if (!offer || !risk) continue;

			const usual = describeUsual(trades);
			const result = getResult(prices, hour, offer, usual.tradesPerDay, isLook);
			if (Number.isNaN(result)) continue;
			times.push(history.start + hour * HOUR);
			values.push(...describeDrop(trades, checks, offer, usual.price));
			results.push(Math.max(-FARTHEST, Math.min(FARTHEST, result)));
		}
		onProgress((hour - getHour(from)) / (getHour(until) - getHour(from)));
	}
	return {
		times: Float64Array.from(times),
		values: Float32Array.from(values),
		results: Float32Array.from(results),
	};
}

// Most items are traded too little to learn from. Skipping them saves time.
function isTraded({ days }: ItemHistory, hour: number): boolean {
	const yesterday = Math.floor(hour / 24) - 1;
	let bought = 0;
	let sold = 0;
	for (let day = yesterday - (DAYS_BEFORE - 1); day < yesterday; day++) {
		bought += days.highVolume[day] ?? 0;
		sold += days.lowVolume[day] ?? 0;
	}
	return Math.min(bought, sold) / (DAYS_BEFORE - 1) >= 5;
}

const MOST_FLIPS = 200_000;

// The ones from before a moment. Evenly spread, if there are a lot of them.
export function pickFlipsBefore(
	{ times, values, results }: PastFlips,
	until: number,
): Omit<PastFlips, "times"> {
	const known: number[] = [];
	times.forEach((time, i) => {
		if (time < until) known.push(i);
	});
	const step = Math.max(1, known.length / MOST_FLIPS);
	const count = Math.floor(known.length / step);
	const picked = {
		values: new Float32Array(count * NUMBERS),
		results: new Float32Array(count),
	};
	for (let i = 0; i < count; i++) {
		const at = known[Math.floor(i * step)] ?? 0;
		const own = values.subarray(at * NUMBERS, (at + 1) * NUMBERS);
		picked.values.set(own, i * NUMBERS);
		picked.results[i] = results[at] ?? 0;
	}
	return picked;
}

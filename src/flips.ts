// Finds the best flips for a budget.

import { type Advice, getAdvice, type Offer } from "./advice.js";
import { getMarket } from "./market.js";
import { type FlipLength, RULES, type Rules } from "./rules.js";
import { getPrices } from "./trades.js";
import type { WikiItem } from "./wiki.js";

export function isFlipLength(text: string): text is FlipLength {
	return ["quick", "overnight", "long"].includes(text);
}

export interface Flip {
	buyAt: number;
	sellAt: number;
	margin: number;
	amount: number;
	cost: number;
	// If all of them are bought and sold at those prices. For a learned one, it's
	// what flips like it made before.
	profit: number;
	hoursToBuy: number | null; // null for long-term flips, which take days
	hoursToSell: number | null;
}

export function createFlip(
	offer: Offer,
	budget: number,
	length: FlipLength,
	rules: Rules = RULES,
	expected: number | null = null, // for a learned flip: see Advice
): Flip {
	const { buyAt, sellAt, margin, most, buysPerHour, sellsPerHour } = offer;
	const { budgetShare } = rules[length];
	const amount = Math.min(most, Math.floor((budget * budgetShare) / buyAt));
	const cost = amount * buyAt;

	return {
		buyAt,
		sellAt,
		margin,
		amount,
		cost,
		profit:
			expected === null ? amount * margin : Math.round(cost * expected),
		hoursToBuy: buysPerHour && amount / buysPerHour,
		hoursToSell: sellsPerHour && amount / sellsPerHour,
	};
}

// Puts flips first that earn the most for the money and the slot they take up
function rankFlip({ cost, profit }: Flip, budget: number, slots: number) {
	return profit / (cost / budget + 1 / slots);
}

// The first 20, without any that earn next to nothing beside the best of them
function pickBest<T extends Flip>(flips: T[]): T[] {
	const most = Math.max(...flips.map(({ profit }) => profit));
	return flips.filter(({ profit }) => profit >= most / 20).slice(0, 20);
}

// The best flips of each list among these items, and what was left out
export function pickFlips<T extends Pick<WikiItem, "id">>(
	items: { item: T; advice: Omit<Advice, "checks"> }[],
	budget: number,
	length: FlipLength,
	rules: Rules = RULES,
) {
	const flips = items.flatMap(({ item, advice }) => {
		const { offer, risk, reason, isOdd } = advice;
		if (!offer || !(risk || isOdd)) return [];

		const flip = createFlip(offer, budget, length, rules);
		return flip.amount > 0 ? [{ item, risk, reason, ...flip }] : [];
	});
	const learned = items.flatMap(({ item, advice: { offer, expected } }) => {
		if (!offer || expected === null) return [];
		const flip = createFlip(offer, budget, length, rules, expected);
		const risk = "learned" as const;
		return flip.amount > 0 ? [{ item, risk, reason: null, ...flip }] : [];
	});

	const rank = (flip: Flip) => rankFlip(flip, budget, rules.slots);
	flips.sort((a, b) => rank(b) - rank(a));
	learned.sort((a, b) => rank(b) - rank(a));

	return {
		safe: pickBest(flips.filter((flip) => flip.risk === "safe")),
		risky: pickBest(flips.filter((flip) => flip.risk === "risky")),
		learned: pickBest(learned),
		leftOut: flips.filter((flip) => flip.risk === null),
	};
}

// The flips to do right now, for the flip finder
export async function getFlips(budget: number, length: FlipLength) {
	const { at, trades } = await getMarket();
	const { safe, risky, learned, leftOut } = pickFlips(
		trades.map((itemTrades) => ({
			item: { ...itemTrades.item, hours: itemTrades.hours },
			advice: getAdvice(itemTrades, length),
		})),
		budget,
		length,
	);

	const describe = ({
		item,
		...flip
	}: (typeof safe | typeof learned)[number]) => ({
		id: item.id,
		name: item.name,
		icon: item.icon,
		...flip,
		// The highest goes first, also when the lists are shown as one
		rank: rankFlip(flip, budget, RULES.slots),
		last24h: getPrices(item.hours),
	});
	return {
		at,
		safe: safe.map(describe),
		risky: risky.map(describe),
		learned: learned.map(describe),
		leftOut: leftOut.map(({ item, reason }) => ({
			id: item.id,
			name: item.name,
			icon: item.icon,
			reason,
		})),
	};
}

// What to offer for one item, or why it isn't worth it.
// Undefined if the item doesn't exist.
export async function getFlip(id: number, budget: number, length: FlipLength) {
	const market = await getMarket();
	const trades = market.trades.find((trades) => trades.item.id === id);
	if (!trades) return undefined;

	const { offer, risk, reason, expected } = getAdvice(trades, length);
	if (offer && !risk && expected !== null) {
		const flip = createFlip(offer, budget, length, RULES, expected);
		return { flip, risk: "learned", reason: null };
	}
	return {
		flip: offer && risk && createFlip(offer, budget, length),
		risk,
		reason,
	};
}

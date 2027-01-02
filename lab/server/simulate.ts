// Follows the flip finder through past prices, hour by hour: puts up the offers
// it recommended, and fills them with trades that really happened.

import { pickFlips } from "../../src/flips.js";
import { getTax } from "../../src/tax.js";
import type {
	Settings,
	Summary,
	TestFlip,
	TestResult,
} from "../shared/types.js";
import { type Found, type FoundAt, isCheck } from "./find.js";
import type { History, ItemHistory, Series } from "./history.js";

const HOUR = 60 * 60;
const WEEK = 7 * 24; // in hours
const LIMIT_HOURS = 4; // buy limits reset this long after your first buy

// How patient you are, in hours. Long-term flips have their own rule for
// selling: see `days` in src/rules.ts.
const PATIENCE = {
	quick: { buying: 4, selling: 12 },
	overnight: { buying: 8, selling: 24 },
	long: { buying: 24 },
};

interface OpenFlip {
	record: TestFlip; // what ends up on the page
	prices: ItemHistory;
	gap: number; // between its buy and sell price, over the day before
	isBuying: boolean;
	since: number; // the hour it started buying, or selling
	offer: number | null; // the price of its offer, or null if it has none
	left: number; // how many it still wants to buy
	stock: number; // how many it has bought and not sold
	part: number; // of the next one that's traded
}

// ---------- Prices ----------

// An hour's average hides that some trades were cheaper and others dearer. This
// is the share of them that were at your price or better. How far they're spread
// was measured on the wiki's 5-minute prices, compared with the gap between an
// item's buy and sell price.
export function getReach(better: number, gap: number, price: number): number {
	const spread = (price < 1_000_000 ? 0.055 : 0.12) * Math.max(1, gap);
	return 1 / (1 + Math.exp(-(better + 0.5) / spread));
}

// The average price before an hour: of the newest trades, or of a whole day
function getAverage(
	hours: Series,
	side: "high" | "low",
	before: number,
	{ trades = Infinity, reach = WEEK },
): number {
	const volumes = side === "high" ? hours.highVolume : hours.lowVolume;
	let gold = 0;
	let count = 0;
	for (let i = before - 1; i >= before - reach && count < trades; i--) {
		const volume = volumes[i] ?? 0;
		if (volume === 0) continue;
		gold += (hours[side][i] ?? 0) * volume;
		count += volume;
	}
	return gold / count;
}

// What buyers pay, or what sellers get. One trade alone could be odd, so this goes
// back until there are 3.
export const getGoingPrice = (
	hours: Series,
	before: number,
	side: "high" | "low",
) => Math.round(getAverage(hours, side, before, { trades: 3 }));

// 1 less than what buyers pay, so that yours is sold first
const getQuickPrice = (hours: Series, before: number) =>
	getGoingPrice(hours, before, "high") - 1;

export const getGap = (hours: Series, before: number) =>
	getAverage(hours, "high", before, { reach: 24 }) -
	getAverage(hours, "low", before, { reach: 24 });

// ---------- The whole test ----------

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

export function simulate(
	history: History,
	foundAt: FoundAt,
	settings: Settings,
	onProgress: (done: number) => void = () => {},
): Pick<TestResult, "summary" | "weeks" | "flips"> {
	const { length, list, budget, share, rules } = settings;
	const isLong = length === "long";
	const patience = isLong
		? { ...PATIENCE.long, selling: rules.long.days * 24 }
		: PATIENCE[length];

	// Your days start at midnight here, and the wiki's at midnight UTC
	const midnight = new Date(`${settings.from}T00:00`);
	const first = (midnight.getTime() / 1000 - history.start) / HOUR;
	const pricesOf = new Map(history.items.map((prices) => [prices.item.id, prices]));
	const getTime = (hour: number) => history.start + hour * HOUR;

	const open: OpenFlip[] = [];
	const done: TestFlip[] = [];
	let unfilled = 0;
	let shown = 0;

	function close(flip: OpenFlip, hour: number): void {
		open.splice(open.indexOf(flip), 1);
		const { record } = flip;
		if (record.buys.length === 0) {
			unfilled++;
			return;
		}
		record.end = getTime(hour) * 1000;
		record.profit = record.earned - record.paid;
		done.push(record);
	}

	// ---------- Looking at your offers ----------

	// Gold in items that aren't sold yet, and in offers that aren't filled yet
	const getGoldInUse = () =>
		sum(
			open.map(({ record, stock, left, offer, isBuying }) => {
				const bought = sum(record.buys.map(({ amount }) => amount));
				const inStock = bought > 0 ? (record.paid / bought) * stock : 0;
				return inStock + (isBuying ? left * (offer ?? 0) : 0);
			}),
		);

	function lookAtBuying(flip: OpenFlip, hour: number, found: Found[]): void {
		if (flip.left > 0 && hour - flip.since < patience.buying) {
			if (!isLong) return;

			// Long-term offers follow the price, for as long as it's recommended and
			// there's enough gold
			const now = found.find(({ id }) => id === flip.record.id)?.advice.offer;
			if (now) {
				const gold = budget - getGoldInUse() + flip.left * (flip.offer ?? 0);
				flip.left = Math.min(flip.left, Math.floor(gold / now.buyAt));
				flip.offer = now.buyAt;
				if (flip.left > 0) return;
			}
		}

		flip.isBuying = false;
		flip.since = hour;
		flip.part = 0;
		if (flip.stock === 0) close(flip, hour);
	}

	// What to ask for an item that was bought, or null to keep it for now
	function getSellPrice({ record, prices, since }: OpenFlip, hour: number) {
		const { sellAt } = record;
		const going = getQuickPrice(prices.hours, hour) || sellAt;
		if (hour - since >= patience.selling) {
			record.isLate = true;
			return going;
		}
		if (!isLong) return sellAt;
		return going >= sellAt ? going : null;
	}

	function check(hour: number, found: Found[]): void {
		for (const flip of open.filter((flip) => flip.isBuying)) {
			lookAtBuying(flip, hour, found);
		}

		// Selling goes first, since that's where the profit is
		let slots = rules.slots - open.filter((flip) => flip.isBuying).length;
		for (const flip of open.filter((flip) => !flip.isBuying)) {
			flip.offer = slots > 0 ? getSellPrice(flip, hour) : null;
			if (flip.offer !== null) slots--;
		}
		if (slots <= 0) return;

		const isOpen = new Set(open.map(({ record }) => record.id));
		const { safe, risky, learned } = pickFlips(
			found
				.filter(({ id }) => !isOpen.has(id))
				.map(({ id, advice }) => ({ item: { id }, advice })),
			budget,
			length,
			rules,
		);
		let gold = budget - getGoldInUse();
		const picks = list === "learned" ? learned : [...safe, ...risky];
		for (const flip of picks) {
			if (slots === 0) break;
			const { item, risk, buyAt, sellAt, profit, amount: most } = flip;
			const prices = pricesOf.get(item.id);
			const amount = Math.min(most, Math.floor(gold / buyAt));
			if (!prices || !risk || amount < 1) continue;

			slots--;
			gold -= amount * buyAt;
			shown += (amount / most) * profit;
			open.push({
				record: {
					id: item.id,
					name: prices.item.name,
					icon: prices.item.icon,
					risk,
					start: getTime(hour) * 1000,
					end: 0,
					buyAt,
					sellAt,
					amount,
					buys: [],
					sells: [],
					paid: 0,
					earned: 0,
					profit: 0,
					shown: (amount / most) * profit,
					isLate: false,
					isOpen: false,
				},
				prices,
				gap: getGap(prices.hours, hour),
				isBuying: true,
				since: hour,
				offer: buyAt,
				left: amount,
				stock: 0,
				part: 0,
			});
		}
	}

	// ---------- Trading ----------

	const limits = new Map<number, { since: number; bought: number }>();

	function trade(flip: OpenFlip, hour: number): void {
		const { record, prices, offer, isBuying } = flip;
		const { hours, item } = prices;
		const average = (isBuying ? hours.low : hours.high)[hour] ?? NaN;
		if (offer === null || Number.isNaN(average)) return;

		// Of the trades in this hour that you could have had, some were yours
		const volume = (isBuying ? hours.lowVolume : hours.highVolume)[hour] ?? 0;
		const better = isBuying ? offer - average : average - offer;
		flip.part += volume * share * getReach(better, flip.gap, offer);
		const yours = Math.floor(flip.part);
		flip.part -= yours;

		if (isBuying) {
			let limit = limits.get(item.id);
			if (!limit || hour - limit.since >= LIMIT_HOURS) {
				limit = { since: hour, bought: 0 };
			}
			const room = (item.limit ?? 0) - limit.bought;
			const amount = Math.min(yours, flip.left, room);
			if (amount <= 0) return;

			limit.bought += amount;
			limits.set(item.id, limit);
			flip.left -= amount;
			flip.stock += amount;
			record.paid += amount * offer;
			record.buys.push({ time: getTime(hour) * 1000, amount, price: offer });
			return;
		}

		const amount = Math.min(yours, flip.stock);
		if (amount <= 0) return;
		flip.stock -= amount;
		record.earned += amount * (offer - getTax(item.id, offer));
		record.sells.push({ time: getTime(hour) * 1000, amount, price: offer });
		if (flip.stock === 0) close(flip, hour + 1);
	}

	const inUse: number[] = [];
	for (let hour = first; hour < history.hours; hour++) {
		const time = getTime(hour);
		if (isCheck(time, settings)) check(hour, foundAt.get(time) ?? []);
		inUse.push(getGoldInUse());
		for (const flip of [...open]) trade(flip, hour);
		if (hour % 24 === 0) onProgress((hour - first) / (history.hours - first));
	}

	// What's left is counted as if it was sold for the going price
	for (const flip of [...open]) {
		const { hours, item } = flip.prices;
		const price = getQuickPrice(hours, history.hours) || 0;
		flip.record.isOpen = true;
		flip.record.earned += flip.stock * (price - getTax(item.id, price));
		close(flip, history.hours);
	}

	// ---------- Adding it up ----------

	const hours = history.hours - first;
	const weeks: TestResult["weeks"] = [];
	const end = getTime(history.hours) * 1000;
	for (const day = midnight; day.getTime() < end; ) {
		const start = day.getTime();
		day.setDate(day.getDate() + 7);
		const finished = done.filter(
			(flip) => flip.end > start && flip.end <= day.getTime(),
		);
		weeks.push({ start, profit: sum(finished.map(({ profit }) => profit)) });
	}
	const profit = sum(done.map((flip) => flip.profit));
	const summary: Summary = {
		profit,
		shown,
		weeks: weeks.length,
		perWeek: (profit / hours) * WEEK,
		weeksWon: weeks.filter((week) => week.profit > 0).length,
		worstWeek: Math.min(...weeks.map((week) => week.profit)),
		flips: done.length,
		flipsWon: done.filter((flip) => flip.profit > 0).length,
		unfilled,
		paid: sum(done.map((flip) => flip.paid)),
		goldInUse: sum(inUse) / hours,
		mostInUse: inUse.reduce((a, b) => Math.max(a, b), 0),
	};
	return { summary, weeks, flips: done };
}

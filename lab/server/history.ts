// Puts past prices back into the shape the flip finder gets them in, so that its
// own rules can be used at any moment in the past.

import type { Steps, Trades } from "../../src/trades.js";
import type { WikiItem } from "../../src/wiki.js";
import { addDays, readDay, toSeconds } from "./prices.js";

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

// How far back the rules look
export const DAYS_BEFORE = 21;

// Average prices and how many were traded, for every hour, 6 hours or day.
// A price is NaN when nobody traded it then.
export interface Series {
	high: Float64Array;
	low: Float64Array;
	highVolume: Uint32Array;
	lowVolume: Uint32Array;
}

export interface ItemHistory {
	item: WikiItem;
	hours: Series;
	quarters: Series; // of a day: 6 hours each
	days: Series;
}

export interface History {
	start: number; // of the first day, in seconds
	hours: number;
	items: ItemHistory[];
}

const createSeries = (length: number): Series => ({
	high: new Float64Array(length).fill(NaN),
	low: new Float64Array(length).fill(NaN),
	highVolume: new Uint32Array(length),
	lowVolume: new Uint32Array(length),
});

// Adds up hours into longer steps. The wiki's own 6-hour and daily prices are
// made the same way.
function addUp(hours: Series, length: number): Series {
	const steps = createSeries(hours.high.length / length);

	for (const [side, volumes] of [
		["high", "highVolume"],
		["low", "lowVolume"],
	] as const) {
		for (let step = 0; step < steps[side].length; step++) {
			let gold = 0;
			let volume = 0;
			for (let i = step * length; i < (step + 1) * length; i++) {
				const traded = hours[volumes][i] ?? 0;
				if (traded === 0) continue;
				gold += (hours[side][i] ?? 0) * traded;
				volume += traded;
			}
			steps[side][step] = gold / volume; // 0 / 0 is NaN
			steps[volumes][step] = volume;
		}
	}
	return steps;
}

// Loads some days. To use the rules on them, start DAYS_BEFORE days earlier.
export async function loadHistory(
	items: WikiItem[],
	from: string,
	to: string,
	onProgress: (done: number) => void = () => {},
): Promise<History> {
	const start = toSeconds(from);
	const days = (toSeconds(to) - start) / DAY + 1;
	const byId = new Map(
		items.map((item) => [item.id, { item, hours: createSeries(days * 24) }]),
	);

	for (let i = 0; i < days; i++) {
		const day = await readDay(addDays(from, i));
		for (const [id, prices] of Object.entries(day)) {
			const hours = byId.get(Number(id))?.hours;
			if (!hours) continue; // the item doesn't exist anymore

			prices.forEach((price, hour) => {
				if (price === 0) return; // nobody traded it
				const at = i * 24 + hour;
				const [high, low, highVolume, lowVolume] = price;
				hours.high[at] = high ?? NaN;
				hours.low[at] = low ?? NaN;
				hours.highVolume[at] = highVolume;
				hours.lowVolume[at] = lowVolume;
			});
		}
		onProgress((i + 1) / days);
	}

	return {
		start,
		hours: days * 24,
		items: [...byId.values()].map(({ item, hours }) => ({
			item,
			hours,
			quarters: addUp(hours, 6),
			days: addUp(hours, 24),
		})),
	};
}

// Some steps in the wiki's own shape
export function toSteps(series: Series, from: number, to: number): Steps {
	const known = (price = NaN) => (Number.isNaN(price) ? null : price);
	const steps: Steps = [];

	for (let i = from; i < to; i++) {
		const avgHighPrice = known(series.high[i]);
		const avgLowPrice = known(series.low[i]);
		steps.push(
			avgHighPrice === null && avgLowPrice === null
				? undefined
				: {
						avgHighPrice,
						avgLowPrice,
						highPriceVolume: series.highVolume[i] ?? 0,
						lowPriceVolume: series.lowVolume[i] ?? 0,
					},
		);
	}
	return steps;
}

// What the flip finder knew about an item at the start of an hour
export function lookUp(
	{ start }: History,
	{ item, hours, quarters, days }: ItemHistory,
	hour: number,
): Trades {
	// The wiki doesn't keep old single trades, so the newest hour's average is
	// used as the latest price
	function getLatest(side: "high" | "low") {
		for (let i = hour - 1; i >= hour - 24; i--) {
			const price = hours[side][i] ?? NaN;
			if (!Number.isNaN(price)) {
				return { price: Math.round(price), time: start + (i + 1) * HOUR };
			}
		}
		return { price: null, time: null };
	}

	const high = getLatest("high");
	const low = getLatest("low");
	const quarter = Math.floor(hour / 6);
	const day = Math.floor(hour / 24);

	return {
		item,
		at: start + hour * HOUR,
		latest: {
			high: high.price,
			highTime: high.time,
			low: low.price,
			lowTime: low.time,
		},
		hours: toSteps(hours, hour - 24, hour),
		week: toSteps(quarters, quarter - 4 * 8, quarter),
		days: toSteps(days, day - DAYS_BEFORE, day),
	};
}

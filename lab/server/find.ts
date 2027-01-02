// Runs the flip finder at every moment of a test that you look at your offers.

import { type Advice, getAdvice } from "../../src/advice.js";
import type { Settings } from "../shared/types.js";
import { DAYS_BEFORE, type History, type ItemHistory, lookUp } from "./history.js";
import { toSeconds } from "./prices.js";

const HOUR = 60 * 60;
const WAKE_UP = 8; // o'clock, on this computer

// What it recommended for one item
export interface Found {
	id: number;
	advice: Omit<Advice, "checks">;
}

// By the time it was recommended, in seconds
export type FoundAt = Map<number, Found[]>;

// Do you look at your offers at this moment?
export function isCheck(
	seconds: number,
	{ hoursAwake, checkHours }: Pick<Settings, "hoursAwake" | "checkHours">,
): boolean {
	const hour = new Date(seconds * 1000).getHours();
	const sinceWaking = (hour - WAKE_UP + 24) % 24;
	return sinceWaking <= hoursAwake && sinceWaking % checkHours === 0;
}

// Most items are traded too little to be on a list. Skipping them saves time.
function isTraded(
	{ hours, days }: ItemHistory,
	hour: number,
	{ length, rules }: Settings,
): boolean {
	let bought = 0;
	let sold = 0;
	const add = ({ highVolume, lowVolume }: typeof hours, from: number, to: number) => {
		for (let i = from; i < to; i++) {
			bought += highVolume[i] ?? 0;
			sold += lowVolume[i] ?? 0;
		}
	};

	if (length === "long") {
		const { safe, risky, learned } = rules.long.checks.tradesPerDay;
		const yesterday = Math.floor(hour / 24) - 1;
		add(days, yesterday - (DAYS_BEFORE - 1), yesterday);
		const perDay = Math.min(bought, sold) / (DAYS_BEFORE - 1);
		return (
			perDay >= Math.min(safe.min ?? 0, risky.min ?? 0, learned.min ?? 0)
		);
	}

	const { safe, risky } = rules[length].checks.trades;
	add(hours, hour - 24, hour);
	return bought + sold >= Math.min(safe.min ?? 0, risky.min ?? 0);
}

export function findFlips(
	history: History,
	settings: Settings,
	onProgress: (done: number) => void = () => {},
): FoundAt {
	const { length, list, rules } = settings;
	const found: FoundAt = new Map();
	const first = (toSeconds(settings.from) - history.start) / HOUR;

	for (let hour = first; hour < history.hours; hour++) {
		const time = history.start + hour * HOUR;
		if (!isCheck(time, settings)) continue;

		const flips: Found[] = [];
		for (const prices of history.items) {
			if (!isTraded(prices, hour, settings)) continue;
			const { checks, ...advice } = getAdvice(
				lookUp(history, prices, hour),
				length,
				rules,
			);
			const { risk, expected } = advice;
			const isListed =
				list === "learned"
					? expected !== null
					: risk !== null && (list === "both" || list === risk);
			if (isListed) flips.push({ id: prices.item.id, advice });
		}
		found.set(time, flips);
		onProgress((hour - first) / (history.hours - first));
	}
	return found;
}

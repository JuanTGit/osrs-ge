// The flips the server finds, and the rows the table makes of them.

import type { Flip, FlipLength } from "../../client/budget.js";
import type { Choice } from "./Choices.js";

export type Risk = "safe" | "risky" | "learned";
export type List = Risk | "all";

export const RISK_NAMES: Record<Risk, string> = {
	safe: "Safe",
	risky: "Risky",
	learned: "Learned",
};

export const LENGTHS: Choice<FlipLength>[] = [
	{ value: "quick", label: "Quick" },
	{ value: "overnight", label: "Overnight" },
	{ value: "long", label: "Long term" },
];

export interface ListedFlip extends Flip {
	id: number;
	name: string;
	icon: string;
	risk: Risk;
	rank: number; // the highest goes first
	last24h: (number | null)[]; // a price for each hour, or null without trades
}

// What getFlips in src/flips.ts sends
export interface Flips {
	at: number; // when its prices were fetched
	safe: ListedFlip[];
	risky: ListedFlip[];
	learned: ListedFlip[]; // only for long-term flips
	leftOut: { id: number; name: string; reason: string }[];
}

export interface Row extends ListedFlip {
	risks: Risk[]; // every list it's on
}

// One row for each item, in the usual order: first what earns the most for the
// money and the slot it takes up. An item can be on the learned list and on
// another one. With all lists together, it then shows the other one's numbers,
// like the item page.
export function getRows({ safe, risky, learned }: Flips, list: List): Row[] {
	const all = [...safe, ...risky, ...learned];
	const risks = new Map<number, Risk[]>();
	for (const { id, risk } of all) {
		risks.set(id, [...(risks.get(id) ?? []), risk]);
	}

	return { safe, risky, learned, all }[list]
		.map((flip) => ({ ...flip, risks: risks.get(flip.id) ?? [flip.risk] }))
		.filter(({ risk, risks }) => list !== "all" || risk === risks[0])
		.sort((a, b) => b.rank - a.rank);
}

// ---------- Numbers ----------

// From the first offer to the last sale. Null for long-term flips: they take days.
export function getHours({ hoursToBuy, hoursToSell }: Flip): number | null {
	if (hoursToBuy === null || hoursToSell === null) return null;
	return hoursToBuy + hoursToSell;
}

export function getPerHour(flip: Flip): number | null {
	const hours = getHours(flip);
	return hours === null ? null : Math.round(flip.profit / Math.max(hours, 0.5));
}

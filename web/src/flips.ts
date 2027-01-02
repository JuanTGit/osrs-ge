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

// A flip with its item, and the list that it's on
export interface ItemFlip extends Flip {
	id: number;
	name: string;
	risk: Risk;
}

export interface ListedFlip extends ItemFlip {
	icon: string;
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

// They stay on the page while other ones load, so they know what they're for
export interface FoundFlips extends Flips {
	query: string;
	budget: number;
	length: FlipLength;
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

// ---------- What the table shows ----------

export interface Column {
	title: string;
	width: string;
	value?: (flip: Row) => number | string; // what it's sorted by
	isLowestBest?: boolean; // instead of the highest
}

export interface Sort {
	column: Column;
	isReversed: boolean; // the best ones last
}

export const isAscending = ({ column, isReversed }: Sort) =>
	(column.isLowestBest ?? false) !== isReversed;

// Rows with the same value stay in the usual order
function sortRows(rows: Row[], sort: Sort | null): Row[] {
	const value = sort?.column.value;
	if (!sort || !value) return rows;

	const direction = isAscending(sort) ? 1 : -1;
	return rows.toSorted((a, b) => {
		const [first, second] = [value(a), value(b)];
		return typeof first === "string"
			? first.localeCompare(String(second)) * direction
			: (first - Number(second)) * direction;
	});
}

export interface View {
	list: List;
	name: string; // only items with this in their name
	sort: Sort | null; // null is the usual order
}

// Only long-term flips have a learned list
export const getList = (picked: List, length: FlipLength): List =>
	picked === "learned" && length !== "long" ? "all" : picked;

// The rows of the table, from top to bottom
export function getTableRows(flips: FoundFlips, view: View): Row[] {
	const text = view.name.trim().toLowerCase();
	const rows = getRows(flips, getList(view.list, flips.length));
	return sortRows(
		rows.filter(({ name }) => name.toLowerCase().includes(text)),
		view.sort,
	);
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

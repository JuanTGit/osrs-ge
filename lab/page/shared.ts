// Small helpers for all of the lab's pages.

import type { FlipLength } from "../../src/rules.js";
import { createElement } from "../../client/page.js";
import type { List } from "../shared/types.js";

const LENGTHS: Record<FlipLength, string> = {
	quick: "Quick",
	overnight: "Overnight",
	long: "Long-term",
};

// "Long-term flips, safe"
export const describeFlips = (length: FlipLength, list: List) =>
	`${LENGTHS[length]} flips, ${list === "both" ? "safe and risky" : list}`;

// Makes a group of buttons of which one is picked. Gives back a function that
// picks another.
export function setUpPicker<T extends string>(
	name: string, // the buttons have it as data-name="value"
	onPick: (value: T) => void,
): (value: T) => void {
	const buttons = document.querySelectorAll<HTMLButtonElement>(
		`button[data-${name}]`,
	);
	const show = (value: T) => {
		for (const button of buttons) {
			const isPicked = button.dataset[name] === value;
			button.setAttribute("aria-pressed", String(isPicked));
		}
	};
	for (const button of buttons) {
		button.addEventListener("click", () => {
			const value = button.dataset[name] as T;
			show(value);
			onPick(value);
		});
	}
	return show;
}

// A name and its value, for a list of facts
export function createFact(
	name: string,
	value: string,
	tone = "",
	note = "",
): HTMLDivElement {
	const fact = createElement("div");
	fact.append(
		createElement("dt", "soft", name),
		createElement("dd", tone, value),
	);
	if (note) fact.append(createElement("dd", "note soft", note));
	return fact;
}

export function createHead(table: HTMLTableElement, titles: string[]): void {
	const head = table.createTHead().insertRow();
	for (const title of titles) {
		const cell = createElement("th", "", title);
		cell.scope = "col";
		head.append(cell);
	}
}

const days = new Intl.DateTimeFormat(undefined, {
	dateStyle: "medium",
	timeZone: "UTC",
});

// "Oct 3, 2026"
export const formatDay = (date: string) => days.format(new Date(date));

// "Oct 3 – Dec 31, 2026"
export const formatDays = (from: string, to: string) =>
	days.formatRange(new Date(from), new Date(to));

// "Oct 3, 2:00 PM"
export const formatMoment = (time: number) =>
	new Date(time).toLocaleString(undefined, {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});

// "9 hours" or "2.3 days"
export function formatTook(ms: number): string {
	const hours = Math.round(ms / 60 / 60 / 1000);
	if (hours < 48) return `${hours} ${hours === 1 ? "hour" : "hours"}`;
	return `${(hours / 24).toFixed(1)} days`;
}

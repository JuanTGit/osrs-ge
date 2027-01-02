// The form for finding flips, used by the flip finder and the item page: your
// budget, and how long a flip may take. It remembers what you last picked.

import { formatFull, formatHours } from "./format.js";
import { getElement } from "./page.js";

export const LENGTHS = {
	quick: "Usually bought and sold within the same day.",
	overnight: "Buys while you sleep, and sells the next day.",
	long: "Buys while it's cheap, and waits for its usual price. If that takes more than 2 weeks, sell it anyway.",
};

export type FlipLength = keyof typeof LENGTHS;

// What to offer for an item, as worked out by src/flips.ts
export interface Flip {
	buyAt: number;
	sellAt: number;
	margin: number;
	amount: number;
	cost: number;
	profit: number;
	hoursToBuy: number | null; // null for long-term flips, which take days
	hoursToSell: number | null;
}

export const getBuyTime = ({ hoursToBuy }: Flip) =>
	hoursToBuy === null ? "up to a day" : formatHours(hoursToBuy);

export const getSellTime = ({ hoursToSell }: Flip) =>
	hoursToSell === null ? "up to 2 weeks" : formatHours(hoursToSell);

// ---------- Reading amounts ----------

const AMOUNT =
	/^(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s*(k|thousand|m|mill?(?:ions?)?|b|bill?(?:ions?)?)?\s*(?:gp)?$/i;
const UNITS: Record<string, number> = { k: 1e3, t: 1e3, m: 1e6, b: 1e9 };

// Reads "10m", "10 mil", "1.5b", "500k" or "2,500,000". Null if it can't.
export function parseBudget(text: string): number | null {
	const match = AMOUNT.exec(text.trim());
	if (!match) return null;

	const [, whole = "", decimals = "", unit = ""] = match;
	const number = Number.parseFloat(whole.replaceAll(",", "") + decimals);
	const budget = Math.round(number * (UNITS[unit.charAt(0).toLowerCase()] ?? 1));
	return Number.isSafeInteger(budget) && budget > 0 ? budget : null;
}

// ---------- Remembering them ----------

// An address like /flips?budget=10m goes before what was saved
function load(name: string): string | null {
	const inAddress = new URLSearchParams(location.search).get(name);
	if (inAddress !== null) return inAddress;

	try {
		return localStorage.getItem(`flip-${name}`);
	} catch {
		return null; // the browser doesn't let this site save anything
	}
}

function save(name: string, value: string): void {
	try {
		localStorage.setItem(`flip-${name}`, value);
	} catch {
		// It still works, it just won't be remembered
	}
}

// What the box starts with
export function getFirstBudget(): string {
	const text = load("budget") ?? "10M";
	const budget = parseBudget(text);
	return budget === null ? text : formatFull(budget);
}

// ---------- The form ----------

// Runs `show` at the start, and each time the budget or length changes
export function setUpFlipForm(
	show: (budget: number, length: FlipLength) => void,
): void {
	const form = getElement("#flip-form", HTMLFormElement);
	const input = getElement("#budget", HTMLInputElement);
	const error = getElement("#budget-error", HTMLParagraphElement);
	const about = getElement("#length-about", HTMLParagraphElement);
	const buttons = form.querySelectorAll<HTMLButtonElement>("[data-length]");

	function setLength(name: string | null | undefined): FlipLength {
		const length =
			name && Object.hasOwn(LENGTHS, name) ? (name as FlipLength) : "overnight";
		for (const button of buttons) {
			const isPicked = button.dataset.length === length;
			button.setAttribute("aria-pressed", String(isPicked));
		}
		about.textContent = LENGTHS[length];
		return length;
	}

	let length = setLength(load("length"));
	input.value = getFirstBudget();

	function update(): void {
		const budget = parseBudget(input.value);
		const isValid = budget !== null;
		input.setAttribute("aria-invalid", String(!isValid));
		error.textContent = isValid
			? ""
			: "Enter an amount like 10M, 500K or 2,500,000.";
		if (!isValid) return;

		input.value = formatFull(budget);
		save("budget", String(budget));
		save("length", length);
		show(budget, length);
	}

	form.addEventListener("submit", (event) => {
		event.preventDefault();
		update();
	});
	for (const button of buttons) {
		button.addEventListener("click", () => {
			length = setLength(button.dataset.length);
			update();
		});
	}
	update();
}

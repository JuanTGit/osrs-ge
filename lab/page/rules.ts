// The form for changing the flip finder's rules, and a description of what was
// changed.

import {
	type CheckName,
	type FlipLength,
	type Needs,
	RULES,
	type Rules,
} from "../../src/rules.js";
import { parseBudget } from "../../shared/budget.js";
import { formatFull } from "../../shared/format.js";
import { createElement, getElement } from "../../shared/page.js";
import {
	CHECKS,
	formatRange,
	formatUnit,
	NUMBERS,
	UNITS,
	type Unit,
} from "../shared/labels.js";

type Checks = Record<string, Needs>;
type NumberName = keyof typeof NUMBERS;

// Unlike structuredClone, this also splits up numbers that are used in several
// places, such as for both lists. Otherwise, changing one would change them all.
const copy = (rules: Rules): Rules => JSON.parse(JSON.stringify(rules));

// The rules in the form. They start out as the website's.
let rules = copy(RULES);
let length: FlipLength = "overnight";

export const getRules = () => rules;

// ---------- Reading and changing them ----------

const isNumber = (name: string): name is NumberName =>
	Object.hasOwn(NUMBERS, name);

// The numbers that aren't a check: some are for every flip, others only for
// flips of this length
function getNumbers(from: Rules, length: FlipLength) {
	const places: Record<string, unknown>[] = [from, from[length]];
	return places.flatMap((place) =>
		Object.keys(place)
			.filter(isNumber)
			.map((name) => ({ name, place, value: Number(place[name]) })),
	);
}

const getChecks = (from: Rules, length: FlipLength): Checks =>
	from[length].checks;

const TITLES = { safe: "Safe", risky: "Risky", learned: "Learned" };

// Only long-term flips have a learned list
const getLists = (length: FlipLength) =>
	length === "long"
		? (["safe", "risky", "learned"] as const)
		: (["safe", "risky"] as const);

const SIDES = ["min", "max"] as const;

// ---------- What was changed ----------

export function describeChanges(changed: Rules, length: FlipLength): string[] {
	const before = getNumbers(RULES, length);
	const numbers = getNumbers(changed, length).flatMap(({ name, value }) => {
		const was = before.find((number) => number.name === name)?.value ?? NaN;
		if (value === was) return [];
		const { name: title, unit } = NUMBERS[name];
		return [
			`${title}: ${formatUnit(value, unit)} instead of ${formatUnit(was, unit)}`,
		];
	});

	const checks = Object.entries(getChecks(changed, length)).flatMap(
		([name, needs]) =>
			getLists(length).flatMap((list) => {
				const { name: title, unit } = CHECKS[name as CheckName];
				const now = formatRange(needs[list], unit);
				const was = formatRange(
					getChecks(RULES, length)[name]?.[list] ?? {},
					unit,
				);
				return now === was
					? []
					: [`${title}, for ${list} flips: ${now} instead of ${was}`];
			}),
	);
	return [...numbers, ...checks];
}

// ---------- The form ----------

// A box for one number. An empty one means that there's no limit.
function createBox(
	value: number | undefined,
	was: number | undefined,
	unit: Unit,
	label: string,
	onChange: (value: number | undefined) => void,
): HTMLInputElement {
	const { scale } = UNITS[unit];
	const isGold = unit === "gp"; // those can be written like "10M"
	const toText = (value?: number) => {
		if (value === undefined) return "";
		if (isGold) return formatFull(value);
		return String(Number((value * scale).toPrecision(12))); // 7.000000000001
	};

	const box = createElement("input");
	box.type = isGold ? "text" : "number";
	box.step = "any";
	box.min = "0";
	box.value = toText(value);
	box.setAttribute("aria-label", label);

	const mark = (value: number | undefined) => {
		const isChanged = value !== was;
		box.classList.toggle("changed", isChanged);
		box.title = isChanged ? `The website uses ${toText(was) || "no limit"}` : "";
	};
	mark(value);

	// NaN when it isn't a number (yet)
	const read = () => {
		const text = box.value.trim();
		if (isGold) {
			if (!text) return undefined;
			return text === "0" ? 0 : (parseBudget(text) ?? NaN);
		}
		if (!box.validity.valid) return NaN;
		return text ? Number((Number(text) / scale).toPrecision(12)) : undefined;
	};
	box.addEventListener("input", () => {
		const value = read();
		const isWrong = Number.isNaN(value);
		if (isGold) {
			box.setCustomValidity(isWrong ? "Enter an amount like 10M or 500K." : "");
		}
		if (isWrong) return;
		onChange(value);
		mark(value);
		showCount();
	});
	if (isGold) {
		box.addEventListener("change", () => {
			const value = parseBudget(box.value);
			if (value !== null) box.value = formatFull(value);
		});
	}
	return box;
}

function showCount(): void {
	const count = describeChanges(rules, length).length;
	getElement("#rules-changed", HTMLSpanElement).textContent =
		count === 0 ? "" : ` (${count} changed)`;
}

function showNumbers(): void {
	const before = getNumbers(RULES, length);
	getElement("#rule-numbers", HTMLDivElement).replaceChildren(
		...getNumbers(rules, length).map(({ name, place, value }) => {
			const { name: title, unit } = NUMBERS[name];
			const was = before.find((number) => number.name === name)?.value;
			const field = createElement("div", "field");
			const suffix = UNITS[unit].suffix.trim();
			const box = createBox(value, was, unit, title, (value) => {
				if (value !== undefined) place[name] = value;
			});
			box.required = true;
			field.append(
				createElement("span", "", suffix ? `${title}, ${suffix}` : title),
				box,
			);
			return field;
		}),
	);
}

// One row for each thing that's checked, with a box for the least and the most
function showChecks(): void {
	const table = getElement("#rule-checks", HTMLTableElement);
	table.replaceChildren();

	const lists = getLists(length);
	const head = table.createTHead().insertRow();
	const titles = lists.map((list) => `${TITLES[list]} flips`);
	for (const title of ["What's checked", ...titles]) {
		const cell = createElement("th", "", title);
		cell.scope = "col";
		head.append(cell);
	}

	const body = table.createTBody();
	for (const [name, needs] of Object.entries(getChecks(rules, length))) {
		const { name: title, unit } = CHECKS[name as CheckName];
		const was = getChecks(RULES, length)[name];
		const sides = SIDES.filter((side) =>
			lists.some((list) => was?.[list][side] !== undefined),
		);

		for (const side of sides) {
			const row = body.insertRow();
			const words = side === "min" ? "at least" : "less than";
			const label = createElement("th", "", `${title} `);
			label.scope = "row";
			label.append(createElement("span", "soft", words));
			row.append(label);

			for (const list of lists) {
				const cell = row.insertCell();
				cell.dataset.label = TITLES[list];
				cell.append(
					createBox(
						needs[list][side],
						was?.[list][side],
						unit,
						`${title}, ${words}, for ${list} flips`,
						(value) => {
							if (value === undefined) delete needs[list][side];
							else needs[list][side] = value;
						},
					),
					createElement("span", "soft", UNITS[unit].suffix.trim()),
				);
			}
		}
	}
}

// Puts rules in the form, e.g. those of an earlier test
export function showRules(newRules: Rules, newLength: FlipLength): void {
	rules = copy(newRules);
	length = newLength;
	showNumbers();
	showChecks();
	showCount();
}

// A wrong number can't be pointed out while the rules are folded up
const section = getElement("#rules", HTMLDetailsElement);
section.addEventListener(
	"invalid",
	() => {
		section.open = true;
	},
	true,
);

getElement("#reset", HTMLButtonElement).addEventListener("click", () => {
	showRules(RULES, length);
});

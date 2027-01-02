// Shows where the numbers of one flip come from: one from a test, or any item,
// now or at a moment in the past.

import type { FlipLength } from "../../src/rules.js";
import { parseBudget } from "../../shared/budget.js";
import { formatFull, formatGain } from "../../shared/format.js";
import {
	api,
	createElement,
	createIcon,
	errorText,
	getElement,
} from "../../shared/page.js";
import { createSymbol } from "../../shared/symbols.js";
import { CHECKS } from "../shared/labels.js";
import type {
	ExplainedCheck,
	Explanation,
	PriceRow,
	Step,
	TestFlip,
} from "../shared/types.js";
import { drawPrices } from "./charts.js";
import {
	createHead,
	formatDay,
	formatMoment,
	formatTook,
	setUpPicker,
} from "./shared.js";

interface Item {
	id: number;
	name: string;
	icon: string;
}

// ---------- The answer ----------

const VERDICTS = {
	safe: "On the list of safe flips",
	risky: "On the list of risky flips",
	learned: "On the learned list",
	avoid: "Not on a list",
};

function showVerdict(explanation: Explanation): void {
	const { item, at, risk, reason, isOdd, expected, flip } = explanation;
	const isLearned = flip ? flip.risk === "learned" : expected !== null;
	getElement("#icon", HTMLSpanElement).replaceChildren(createIcon(item.icon));
	getElement("#name", HTMLHeadingElement).textContent = item.name;

	const kind =
		isLearned && (flip || !risk) ? "learned" : (risk ?? "avoid");
	const others: string[] = [];
	if (kind === "learned" && risk) others.push(`It was also on the ${risk} list.`);
	if (kind === "learned" && reason) {
		others.push(`The other lists leave it out: ${reason}`);
	}
	if (kind !== "learned" && isLearned) others.push("It's also on the learned list.");

	const verdict = getElement("#verdict", HTMLParagraphElement);
	verdict.className = kind;
	verdict.replaceChildren(createSymbol(kind), VERDICTS[kind]);
	getElement("#reason", HTMLParagraphElement).textContent =
		others.length > 0
			? others.join(" ")
			: (reason ?? "") +
				(isOdd ? " Without that, it would have been on a list." : "");
	getElement("#moment", HTMLParagraphElement).textContent =
		`What the flip finder knew on ${formatMoment(at)}${flip ? ", with the rules of this test" : ""}.`;
}

function createStep({ name, value, how }: Step): HTMLLIElement {
	const step = createElement("li");
	step.append(
		createElement("span", "soft", name),
		createElement("b", "", value),
		createElement("p", "soft", how),
	);
	return step;
}

function showChecks(checks: ExplainedCheck[]): void {
	const table = getElement("#checks", HTMLTableElement);
	table.replaceChildren();
	const hasLearned = checks.some(({ learned }) => learned !== null);
	createHead(table, [
		"Check",
		"This item",
		"Safe flips need",
		"Risky flips need",
		...(hasLearned ? ["Learned flips need"] : []),
	]);

	const body = table.createTBody();
	for (const { name, value, safe, risky, learned, isOdd } of checks) {
		const row = body.insertRow();
		const title = createElement("th", "", CHECKS[name].name);
		title.scope = "row";
		if (isOdd) {
			title.append(createElement("span", "note soft", "A sign of manipulation"));
		}
		const own = createElement("td", "", value);
		own.dataset.label = "Item";
		row.append(title, own);

		for (const [list, need] of [
			["Safe", safe],
			["Risky", risky],
			["Learned", learned],
		] as const) {
			if (!need) continue;
			const { needs, passes } = need;
			const cell = row.insertCell();
			cell.dataset.label = list;
			cell.className = passes ? "passes" : "fails";
			cell.append(
				createElement("span", "mark-text", passes ? "✓" : "✗"),
				` ${needs}`,
			);
			cell.title = passes ? "It passes" : "It doesn't pass";
		}
	}
}

function showRows(
	selector: string,
	rows: PriceRow[],
	format: (time: number) => string,
): void {
	const table = getElement(selector, HTMLTableElement);
	table.replaceChildren();
	createHead(table, [
		"From",
		"Buyers paid",
		"Traded",
		"Sellers got",
		"Traded",
		"Source",
	]);

	const body = table.createTBody();
	for (const { time, high, low, highVolume, lowVolume, source } of [
		...rows,
	].reverse()) {
		const row = body.insertRow();
		for (const text of [
			format(time),
			formatFull(high),
			formatFull(highVolume),
			formatFull(low),
			formatFull(lowVolume),
		]) {
			row.insertCell().textContent = text;
		}
		const link = createElement("a", "link", "wiki");
		link.href = source;
		link.target = "_blank";
		link.rel = "noreferrer";
		row.insertCell().append(link);
	}
}

// ---------- What happened to a flip from a test ----------

const count = (trades: TestFlip["buys"]) =>
	trades.reduce((sum, { amount }) => sum + amount, 0);

function describeFlip(flip: TestFlip): string {
	const bought = count(flip.buys);
	const sold = count(flip.sells);
	const each = (gold: number, amount: number) =>
		`${formatFull(Math.round(gold / amount))} gp each`;
	const received = flip.sells.reduce((sum, t) => sum + t.amount * t.price, 0);

	const sentences = [
		`You offered to buy ${formatFull(flip.amount)} for ${formatFull(flip.buyAt)} gp each, and got ${formatFull(bought)} for ${each(flip.paid, bought)} on average.`,
	];
	if (flip.buys.some(({ price }) => price !== flip.buyAt)) {
		sentences.push("You kept moving that offer along with the price.");
	}
	if (sold > 0) {
		sentences.push(
			`You sold ${sold === bought ? "them" : formatFull(sold)} for ${each(received, sold)}, before tax.`,
		);
	}
	if (!flip.isLate && flip.sells.some(({ price }) => price > flip.sellAt)) {
		sentences.push("That was the going price by then, and more than you hoped for.");
	}
	if (flip.isLate) {
		sentences.push(
			"It didn't get back to the price you wanted in time, so you took the going price.",
		);
	}
	if (flip.isOpen) {
		sentences.push(
			`The test ended before ${sold > 0 ? "the rest" : "any of them"} were sold, so ${sold > 0 ? "those are" : "they're"} counted at the going price.`,
		);
	}
	sentences.push(
		`After ${formatTook(flip.end - flip.start)}, that made ${formatGain(Math.round(flip.profit), formatFull)} gp after tax.`,
	);
	return sentences.join(" ");
}

function showFlip(flip: TestFlip | null): void {
	getElement("#happened", HTMLElement).hidden = flip === null;
	if (!flip) return;

	const text = getElement("#happened-text", HTMLParagraphElement);
	text.textContent = describeFlip(flip);

	const table = getElement("#trades", HTMLTableElement);
	table.replaceChildren();
	createHead(table, ["Hour", "", "Amount", "Price"]);
	const body = table.createTBody();
	const trades = [
		...flip.buys.map((trade) => ({ ...trade, what: "Bought" })),
		...flip.sells.map((trade) => ({ ...trade, what: "Sold" })),
	].sort((a, b) => a.time - b.time);
	for (const { time, what, amount, price } of trades) {
		const row = body.insertRow();
		for (const text of [
			formatMoment(time),
			what,
			formatFull(amount),
			formatFull(price),
		]) {
			row.insertCell().textContent = text;
		}
	}
}

// ---------- The chart ----------

let current: Explanation | null = null;

function showChart(): void {
	if (!current) return;
	const { chart, at, flip } = current;
	const holder = getElement("#chart", HTMLDivElement);
	holder.hidden = false; // it's drawn for the size it has
	const problem = drawPrices(holder, chart, at, flip);
	holder.hidden = problem !== "";
	getElement("#chart-note", HTMLParagraphElement).textContent = problem;

	const legend = [
		createElement("li", "key buy", "What buyers paid"),
		createElement("li", "key sell", "What sellers got"),
		createElement("li", "key-moment", "This moment"),
	];
	if (flip) {
		legend.push(
			createElement("li", "", "▲ You bought"),
			createElement("li", "", "▼ You sold"),
		);
	}
	getElement("#legend", HTMLUListElement).replaceChildren(...legend);
}

let resizing: number | undefined;
window.addEventListener("resize", () => {
	clearTimeout(resizing);
	resizing = window.setTimeout(showChart, 100);
});

function show(explanation: Explanation): void {
	current = explanation;
	document.title = `${explanation.item.name} – Flip lab`;
	search.value = explanation.item.name;
	getElement("#answer", HTMLDivElement).hidden = false;
	showVerdict(explanation);
	showFlip(explanation.flip);

	const { steps, checks, hours, week, days } = explanation;
	getElement("#steps-section", HTMLElement).hidden = steps.length === 0;
	getElement("#steps", HTMLOListElement).replaceChildren(
		...steps.map(createStep),
	);
	showChecks(checks);
	getElement("#raw-id", HTMLElement).textContent = `"${explanation.item.id}"`;
	showRows("#hours", hours, formatMoment);
	showRows("#week", week, formatMoment);
	showRows("#days", days, (time) => formatDay(new Date(time).toISOString()));
	showChart();
}

// ---------- Asking for it ----------

const note = getElement("#form-note", HTMLParagraphElement);
const search = getElement("#search", HTMLInputElement);
const results = getElement("#results", HTMLUListElement);
const budget = getElement("#budget", HTMLInputElement);
const at = getElement("#at", HTMLInputElement);

let latest = 0;

async function load(path: string): Promise<void> {
	const thisLoad = ++latest;
	note.className = "soft";
	note.textContent = "Looking it up…";
	try {
		const explanation = await api<Explanation>(path);
		if (thisLoad !== latest) return; // something else was asked meanwhile
		note.textContent = "";
		show(explanation);
	} catch (error) {
		if (thisLoad !== latest) return;
		note.className = "down";
		note.textContent = errorText(error);
		getElement("#answer", HTMLDivElement).hidden = true;
	}
}

let item: Pick<Item, "id"> | null = null;
let length: FlipLength = "long";

// Asks about what's in the form, and keeps it in the address
function ask(): void {
	if (!item) return;
	const amount = parseBudget(budget.value);
	budget.setAttribute("aria-invalid", String(amount === null));
	if (amount === null) {
		note.className = "down";
		note.textContent = "Enter a budget like 10M, 500K or 2,500,000.";
		return;
	}
	budget.value = formatFull(amount);

	const query = new URLSearchParams({
		item: String(item.id),
		length,
		budget: String(amount),
	});
	if (at.value) query.set("at", String(new Date(at.value).getTime()));
	history.replaceState(null, "", `?${query}`);
	void load(`/api/explain?${query}`);
}

const pickLength = setUpPicker<FlipLength>("length", (picked) => {
	length = picked;
	ask();
});
budget.addEventListener("change", ask);
at.addEventListener("change", ask);
getElement("#item-form", HTMLFormElement).addEventListener("submit", (event) => {
	event.preventDefault();
	const first = results.querySelector("button");
	if (!results.hidden && first) first.click();
	else ask();
});

// ---------- Searching ----------

function showResults(items: Item[]): void {
	results.replaceChildren(
		...items.map((found) => {
			const row = createElement("li");
			const button = createElement("button");
			button.type = "button";
			button.append(
				createIcon(found.icon),
				createElement("span", "name", found.name),
			);
			button.addEventListener("click", () => {
				item = found;
				search.value = found.name;
				results.hidden = true;
				ask();
			});
			row.append(button);
			return row;
		}),
	);
	if (items.length === 0) {
		const row = createElement("li");
		row.append(createElement("p", "soft", "No items match that name."));
		results.append(row);
	}
	results.hidden = false;
}

let typing: number | undefined;
search.addEventListener("input", () => {
	clearTimeout(typing);
	typing = window.setTimeout(async () => {
		const text = search.value.trim();
		if (!text) {
			results.hidden = true;
			return;
		}
		const path = `/api/items?search=${encodeURIComponent(text)}`;
		const items = await api<Item[]>(path).catch(() => []);
		if (text === search.value.trim()) showResults(items);
	}, 200);
});
document.addEventListener("click", (event) => {
	if (!search.parentElement?.contains(event.target as Node)) {
		results.hidden = true;
	}
});

// ---------- Starting up ----------

// The form's box for a moment uses this computer's own time
function toLocal(time: number): string {
	const date = new Date(time);
	date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
	return date.toISOString().slice(0, 16);
}

const query = new URLSearchParams(location.search);
const test = query.get("test");

if (test) {
	// A flip from a test: there's nothing to fill in
	const back = getElement("#back", HTMLParagraphElement);
	const link = back.querySelector("a");
	if (link) {
		link.href = `/?test=${test}`;
		link.textContent = "← Back to the test";
	}
	back.hidden = false;
	getElement("#item-form", HTMLFormElement).hidden = true;
	getElement("#intro", HTMLParagraphElement).hidden = true;
	getElement("#item-form", HTMLFormElement).after(note);
	void load(`/api/tests/${test}/flips/${query.get("flip")}`);
} else {
	const asked = query.get("length");
	if (asked === "quick" || asked === "overnight") length = asked;
	pickLength(length);
	budget.value = formatFull(Number(query.get("budget")) || 10_000_000);
	const moment = Number(query.get("at"));
	if (moment) at.value = toLocal(moment);

	const id = Number(query.get("item"));
	if (id) {
		item = { id };
		ask();
	}
}

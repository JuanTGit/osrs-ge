// The front page: runs tests on past prices, and shows what came out of them.

import type { FlipLength } from "../../src/rules.js";
import { RULES } from "../../src/rules.js";
import { parseBudget } from "../../client/budget.js";
import {
	formatFull,
	formatGain,
	formatShort,
	getTone,
} from "../../client/format.js";
import {
	api,
	createElement,
	createIcon,
	errorText,
	getElement,
	showMessage,
} from "../../client/page.js";
import type {
	List,
	Progress,
	Settings,
	Status,
	Test,
	TestFlip,
	TestResult,
} from "../shared/types.js";
import { formatUnit } from "../shared/labels.js";
import { drawWeeks, formatWeek } from "./charts.js";
import { describeChanges, getRules, showRules } from "./rules.js";
import {
	createFact,
	createHead,
	describeFlips,
	formatDays,
	formatMoment,
	formatTook,
	setUpPicker,
} from "./shared.js";

const WEEK = 7 * 24 * 60 * 60 * 1000;
const PAGE = 50; // how many flips to show at a time

const percent = (share: number) => `${Math.round(share * 100)}%`;

const formatEvery = (hours: number) =>
	hours === 1 ? "every hour" : `every ${hours} hours`;
const gp = (value: number) => `${formatFull(Math.round(value))} gp`;

// ---------- The form ----------

const form = getElement("#test-form", HTMLFormElement);
const budget = getElement("#budget", HTMLInputElement);
const from = getElement("#from", HTMLInputElement);
const to = getElement("#to", HTMLInputElement);
const checkHours = getElement("#check-hours", HTMLInputElement);
const hoursAwake = getElement("#hours-awake", HTMLInputElement);
const share = getElement("#share", HTMLInputElement);
const runNote = getElement("#run-note", HTMLParagraphElement);

let length: FlipLength;
let list: List;

const pickLength = setUpPicker<FlipLength>("length", (picked) => {
	length = picked;
	showRules(getRules(), length);
	fitLearned();
});
const pickList = setUpPicker<List>("list", (picked) => {
	list = picked;
	fitLearned();
});

// Only long-term flips have a learned list. Tests of it start later, since there
// has to be something to learn from first.
let firstTest = "";
let firstLearned: string | null = null;

function fitLearned(): void {
	const hasLearned = length === "long" && firstLearned !== null;
	getElement("[data-list=learned]", HTMLButtonElement).hidden = !hasLearned;
	if (list === "learned" && !hasLearned) {
		list = "safe";
		pickList(list);
	}
	from.min = list === "learned" ? (firstLearned ?? "") : firstTest;
	if (from.value < from.min) from.value = from.min;
}

function fillForm(settings: Settings): void {
	({ length, list } = settings);
	pickLength(length);
	pickList(list);
	budget.value = formatFull(settings.budget);
	from.value = settings.from;
	to.value = settings.to;
	checkHours.value = String(settings.checkHours);
	hoursAwake.value = String(settings.hoursAwake);
	share.value = String(Number((settings.share * 100).toPrecision(12)));
	showRules(settings.rules, length);
	fitLearned();
}

function readForm(): Settings {
	const amount = parseBudget(budget.value);
	budget.setAttribute("aria-invalid", String(amount === null));
	if (amount === null) {
		throw new Error("Enter a budget like 10M, 500K or 2,500,000.");
	}
	budget.value = formatFull(amount);

	return {
		length,
		list,
		budget: amount,
		from: from.value,
		to: to.value,
		checkHours: checkHours.valueAsNumber,
		hoursAwake: hoursAwake.valueAsNumber,
		share: share.valueAsNumber / 100,
		rules: getRules(),
	};
}

// ---------- Running a test ----------

// The server sends a line for every bit of progress, and then the result
async function run(
	settings: Settings,
	onProgress: (done: number, isLearning: boolean) => void,
): Promise<TestResult> {
	const response = await fetch("/api/tests", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(settings),
	});
	if (!response.ok || !response.body) {
		const body = await response.json().catch(() => ({}));
		throw new Error(body.error ?? "The lab didn't answer.");
	}

	const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
	let text = "";
	for (;;) {
		const { done, value = "" } = await reader.read();
		if (done) throw new Error("The test stopped halfway.");
		text += value;

		const lines = text.split("\n");
		text = lines.pop() ?? ""; // the rest of this line is still on its way
		for (const line of lines) {
			const progress: Progress = JSON.parse(line);
			if ("error" in progress) throw new Error(progress.error);
			if ("result" in progress) return progress.result;
			if ("learning" in progress) onProgress(progress.learning, true);
			else onProgress(progress.done, false);
		}
	}
}

const runButton = getElement("#test-form [type=submit]", HTMLButtonElement);
const bar = getElement("#progress", HTMLProgressElement);

form.addEventListener("submit", async (event) => {
	event.preventDefault();
	runNote.className = "";
	runNote.textContent = "";
	runButton.disabled = true;

	try {
		const settings = readForm();
		bar.value = 0;
		bar.hidden = false;
		const result = await run(settings, (done, isLearning) => {
			bar.value = done;
			runNote.textContent = isLearning
				? "Learning from past price drops first. That takes a few minutes, but only once every 4 weeks."
				: "";
		});
		tests = await api<Test[]>("/api/tests");
		history.pushState(null, "", `?test=${result.id}`);
		showResult(result);
		getElement("#result", HTMLElement).scrollIntoView({ behavior: "smooth" });
	} catch (error) {
		runNote.className = "down";
		runNote.textContent = errorText(error);
	}
	bar.hidden = true;
	runButton.disabled = false;
});

// ---------- Every test so far ----------

let tests: Test[] = [];
let current: TestResult | null = null;

// A button that asks once more before it deletes a test
function createDelete(test: Test): HTMLButtonElement {
	const button = createElement("button", "", "Delete");
	button.type = "button";
	button.addEventListener("blur", () => {
		button.textContent = "Delete";
	});
	button.addEventListener("click", async () => {
		if (button.textContent === "Delete") {
			button.textContent = "Sure?";
			return;
		}
		try {
			await api(`/api/tests/${test.id}`, { method: "DELETE" });
			tests = tests.filter(({ id }) => id !== test.id);
			if (current?.id === test.id) {
				current = null;
				getElement("#result", HTMLElement).hidden = true;
				history.replaceState(null, "", "/");
			}
			showTests();
		} catch (error) {
			showMessage(errorText(error), true);
		}
	});
	return button;
}

function showTests(): void {
	const holder = getElement("#tests", HTMLDivElement);
	if (tests.length === 0) {
		const text = "None yet. Run one above, and it's kept here to compare with.";
		holder.replaceChildren(createElement("p", "soft", text));
		return;
	}

	const table = createElement("table", "lab-table tests");
	const columns = [
		"Budget",
		"Days",
		"Profit a week",
		"Weeks that made money",
		"Worst week",
		"Gold in use",
	];
	createHead(table, ["Test", ...columns, ""]);
	const body = table.createTBody();
	for (const test of tests) {
		const { settings, summary } = test;
		const row = body.insertRow();
		if (test.id === current?.id) row.setAttribute("aria-current", "true");

		const link = createElement("a", "", describeFlips(settings.length, settings.list));
		link.href = `?test=${test.id}`;
		link.addEventListener("click", (event) => {
			if (event.ctrlKey || event.metaKey) return; // opens a new tab
			event.preventDefault();
			history.pushState(null, "", link.href);
			void openTest(test.id);
		});
		const changes = describeChanges(settings.rules, settings.length);
		const looks =
			`A look ${formatEvery(settings.checkHours)}, ${settings.hoursAwake} hours a day, ` +
			`${formatUnit(settings.share, "percent")} of the trades`;
		const name = row.insertCell();
		name.append(link, createElement("span", "looks soft", looks));
		if (changes.length > 0) {
			const text =
				changes.length === 1 ? changes[0] : `${changes.length} rules changed`;
			const note = createElement("span", "changes", text);
			note.title = changes.join("\n");
			name.append(note);
		}

		const cells: [text: string, tone?: string][] = [
			[formatShort(settings.budget)],
			[formatDays(settings.from, settings.to)],
			[formatGain(summary.perWeek), getTone(summary.perWeek)],
			[`${summary.weeksWon} of ${summary.weeks}`],
			[formatGain(summary.worstWeek), getTone(summary.worstWeek)],
			[formatShort(summary.goldInUse)],
		];
		cells.forEach(([text, tone = ""], i) => {
			const cell = row.insertCell();
			cell.textContent = text;
			cell.className = tone;
			cell.dataset.label = columns[i]; // for small screens
		});
		row.insertCell().append(createDelete(test));
	}
	holder.replaceChildren(table);
}

async function openTest(id: string): Promise<void> {
	try {
		const test = await api<TestResult>(`/api/tests/${id}`);
		fillForm(test.settings);
		showResult(test);
	} catch (error) {
		showMessage(errorText(error), true);
	}
}

window.addEventListener("popstate", () => {
	const id = new URLSearchParams(location.search).get("test");
	if (id) void openTest(id);
});

// ---------- One test ----------

let week: number | null = null; // the one that was picked
let sort: "date" | "best" | "worst" = "date";
let shown = PAGE;

// From putting up the offer until the last one was sold
function getUsualTime(flips: TestFlip[]): string {
	const times = flips.map(({ start, end }) => end - start).sort((a, b) => a - b);
	const middle = times[Math.floor(times.length / 2)];
	return middle === undefined ? "–" : formatTook(middle);
}

function showResult(result: TestResult): void {
	current = result;
	week = null;
	shown = PAGE;
	showTests();

	const { settings, summary } = result;
	getElement("#result", HTMLElement).hidden = false;
	getElement("#result-title", HTMLHeadingElement).textContent =
		`${describeFlips(settings.length, settings.list)}, with ${formatShort(settings.budget)}`;
	getElement("#result-settings", HTMLParagraphElement).textContent =
		`${formatDays(settings.from, settings.to)}. ` +
		`You look at your offers ${formatEvery(settings.checkHours)}, ${settings.hoursAwake} hours a day, ` +
		`and ${formatUnit(settings.share, "percent")} of the trades at your prices are yours.`;
	getElement("#result-changes", HTMLUListElement).replaceChildren(
		...describeChanges(settings.rules, settings.length).map((change) =>
			createElement("li", "changes", change),
		),
	);

	const average = formatGain(Math.round(summary.perWeek), formatShort);
	getElement("#result-facts", HTMLDListElement).replaceChildren(
		createFact("Profit a week", average, getTone(summary.perWeek)),
		createFact(
			"Weeks that made money",
			`${summary.weeksWon} of ${summary.weeks}`,
		),
		createFact(
			"Worst week",
			formatGain(summary.worstWeek),
			getTone(summary.worstWeek),
		),
		createFact(
			"Flips that made money",
			summary.flips > 0
				? `${percent(summary.flipsWon / summary.flips)} of ${formatFull(summary.flips)}`
				: "No flips",
		),
		createFact(
			"Gold in use, on average",
			formatShort(summary.goldInUse),
			"",
			`${percent(summary.goldInUse / settings.budget)} of your budget`,
		),
		createFact("Most gold in use", formatShort(summary.mostInUse)),
		createFact("Usual time for a flip", getUsualTime(result.flips)),
		createFact(
			"Profit for what you paid",
			summary.paid > 0
				? `${((summary.profit / summary.paid) * 100).toFixed(1)}%`
				: "–",
		),
		createFact(
			"Of the profit it showed",
			summary.shown > 0 ? percent(summary.profit / summary.shown) : "–",
			"",
			`The flip finder showed ${formatShort(summary.shown)}`,
		),
		createFact("Offers that bought nothing", formatFull(summary.unfilled)),
	);
	getElement("#result-sum", HTMLParagraphElement).textContent =
		`In total, you'd have bought items for ${gp(summary.paid)} and got ${gp(summary.paid + summary.profit)} back after tax. ` +
		`That's ${gp(Math.abs(summary.profit))} of ${summary.profit < 0 ? "loss" : "profit"}.`;

	showWeeks();
	showFlips();
}

function showWeeks(): void {
	if (!current) return;
	const highlight = drawWeeks(
		getElement("#weeks", HTMLDivElement),
		current.weeks,
		(picked) => {
			week = picked === week ? null : picked;
			shown = PAGE;
			highlight(week);
			showFlips();
		},
	);
	highlight(week);
}

const average = (gold: number, trades: { amount: number }[]) =>
	gold / trades.reduce((sum, { amount }) => sum + amount, 0);

function createFlipRow(
	body: HTMLTableSectionElement,
	flip: TestFlip,
	url: string,
	hasLists: boolean,
): void {
	const row = body.insertRow();
	const link = createElement("a");
	link.href = url;
	link.append(createIcon(flip.icon), createElement("span", "name", flip.name));
	row.insertCell().append(link);

	const bought = flip.buys.reduce((sum, { amount }) => sum + amount, 0);
	const note = flip.isOpen
		? "not all sold yet"
		: flip.isLate
			? "gave up waiting"
			: "";
	const cells: [text: string, tone?: string][] = [
		...(hasLists ? [[flip.risk, "more"] as [string, string]] : []),
		[formatMoment(flip.start), "more"],
		[`${formatFull(bought)} of ${formatFull(flip.amount)}`, "more"],
		[formatFull(Math.round(average(flip.paid, flip.buys))), "more"],
		[formatFull(Math.round(flip.earned / bought)), "more"],
		[formatFull(Math.round(flip.paid))],
		[formatGain(Math.round(flip.profit), formatFull), getTone(flip.profit)],
		[formatTook(flip.end - flip.start)],
	];
	for (const [text, tone = ""] of cells) {
		const cell = row.insertCell();
		cell.textContent = text;
		cell.className = tone;
	}
	if (note) row.lastElementChild?.append(createElement("span", "note soft", note));
	row.addEventListener("click", (event) => {
		if (!link.contains(event.target as Node)) link.click();
	});
}

function showFlips(): void {
	if (!current) return;
	const { id, flips, weeks, settings } = current;
	const hasLists = settings.list === "both";
	const start = week === null ? undefined : weeks[week]?.start;
	const end = (week !== null && weeks[week + 1]?.start) || Infinity;

	// Each flip keeps its place in the test, to link to it
	const picked = flips
		.map((flip, number) => ({ flip, number }))
		.filter(
			({ flip }) =>
				start === undefined || (flip.end > start && flip.end <= end),
		)
		.sort((a, b) => {
			if (sort === "best") return b.flip.profit - a.flip.profit;
			if (sort === "worst") return a.flip.profit - b.flip.profit;
			return a.flip.start - b.flip.start;
		});

	getElement("#flips-title", HTMLHeadingElement).textContent =
		start === undefined
			? `Every flip (${formatFull(picked.length)})`
			: `The flips that ended ${formatWeek(start)} (${formatFull(picked.length)})`;

	const table = createElement("table", "lab-table items");
	const details = [
		...(hasLists ? ["List"] : []),
		"Started",
		"Bought",
		"Paid for each",
		"Got for each, after tax",
	];
	createHead(table, ["Item", ...details, "You paid", "Profit", "Took"]);
	for (const cell of [...table.querySelectorAll("th")].slice(1, details.length + 1)) {
		cell.className = "more"; // small screens leave these out
	}
	const body = table.createTBody();
	for (const { flip, number } of picked.slice(0, shown)) {
		createFlipRow(body, flip, `/item?test=${id}&flip=${number}`, hasLists);
	}
	getElement("#flips", HTMLDivElement).replaceChildren(table);

	const left = picked.length - shown;
	const more = getElement("#more", HTMLButtonElement);
	more.hidden = left <= 0;
	more.textContent = `Show ${Math.min(PAGE, left)} more of ${formatFull(left)}`;
}

setUpPicker<typeof sort>("sort", (picked) => {
	sort = picked;
	shown = PAGE;
	showFlips();
})(sort);

getElement("#more", HTMLButtonElement).addEventListener("click", () => {
	shown += PAGE;
	showFlips();
});

// Charts are drawn for the width they have
let resizing: number | undefined;
window.addEventListener("resize", () => {
	clearTimeout(resizing);
	resizing = window.setTimeout(showWeeks, 100);
});

// ---------- Starting up ----------

// Waits until there are enough past prices for a test
async function waitForPrices(): Promise<Status> {
	for (;;) {
		const status = await api<Status>("/api/status");
		if (status.firstTest && status.last) return status;
		if (status.problem) throw new Error(status.problem);
		runNote.textContent = `Getting past prices from the wiki. ${status.daysLeft} days to go…`;
		await new Promise((resolve) => setTimeout(resolve, 1000));
	}
}

// Three months, or as long as there are prices for
function getFirstSettings({ firstTest, last }: Status): Settings {
	const until = last ?? "";
	const start = new Date(new Date(until).getTime() - 13 * WEEK + WEEK / 7);
	const date = start.toISOString().slice(0, 10);
	return {
		length: "long",
		list: "safe",
		budget: 10_000_000,
		from: date > (firstTest ?? "") ? date : (firstTest ?? ""),
		to: until,
		checkHours: 2,
		hoursAwake: 16,
		share: 0.25,
		rules: RULES,
	};
}

async function start(): Promise<void> {
	runButton.disabled = true;
	try {
		tests = await api<Test[]>("/api/tests");
		showTests();
		const status = await waitForPrices();
		firstTest = status.firstTest ?? "";
		firstLearned = status.firstLearned;
		to.min = firstTest;
		for (const input of [from, to]) input.max = status.last ?? "";
		runNote.textContent = "";
		fillForm(tests[0]?.settings ?? getFirstSettings(status));
		runButton.disabled = false;

		const asked = new URLSearchParams(location.search).get("test");
		const id = asked ?? tests[0]?.id;
		if (id) await openTest(id);

		// A new test starts from the rules that the website uses now, not from those
		// of the last test
		if (!asked) showRules(RULES, length);
	} catch (error) {
		runNote.className = "down";
		runNote.textContent = errorText(error);
	}
}

void start();

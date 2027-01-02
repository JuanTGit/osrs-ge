// The tests that were run. They're saved in lab/data, to compare them later.

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { type FlipLength, type Needs, RULES, type Rules } from "../../src/rules.js";
import { getItems } from "../../src/wiki.js";
import type {
	Progress,
	Settings,
	Test,
	TestResult,
} from "../shared/types.js";
import { DAYS_BEFORE } from "./history.js";
import { getLessonDates, learnMissing } from "./lessons.js";
import { addDays, DATA, listDays } from "./prices.js";
import { runTest } from "./worker.js";

const LIST = new URL("tests.json", DATA);
const FOLDER = new URL("tests/", DATA); // each test in full

const zip = promisify(gzip);
const unzip = promisify(gunzip);

const getFile = (id: string) => new URL(`${id}.json.gz`, FOLDER);

// Adds the rules that didn't exist yet when a test was run. They didn't change
// how it went.
function addNewRules<T extends Test>(test: T): T {
	const checks: Record<string, Partial<Needs>> = test.settings.rules.long.checks;
	for (const [name, needs] of Object.entries(RULES.long.checks)) {
		checks[name] = { ...needs, ...checks[name] };
	}
	return test;
}

// Newest first
export async function listTests(): Promise<Test[]> {
	const text = await readFile(LIST, "utf8").catch(() => "[]");
	const tests: Test[] = JSON.parse(text);
	return tests.map(addNewRules);
}

export async function readTest(id: string): Promise<TestResult | undefined> {
	// Only what's on the list, so that no other file can be asked for
	const tests = await listTests();
	if (!tests.some((test) => test.id === id)) return undefined;
	return addNewRules(
		JSON.parse(String(await unzip(await readFile(getFile(id))))),
	);
}

// Changes the list. One at a time, so that two tests that finish together are
// both kept.
let lastChange: Promise<void> = Promise.resolve();
function changeList(change: (tests: Test[]) => Test[]): Promise<void> {
	const next = async () => {
		const tests = change(await listTests());
		await writeFile(LIST, JSON.stringify(tests, null, "\t"));
	};
	lastChange = lastChange.then(next, next);
	return lastChange;
}

export async function deleteTest(id: string): Promise<void> {
	const tests = await listTests();
	if (!tests.some((test) => test.id === id)) return;
	await changeList((tests) => tests.filter((test) => test.id !== id));
	await rm(getFile(id), { force: true });
}

export async function createTest(
	settings: Settings,
	onProgress: (progress: Progress) => void,
): Promise<TestResult> {
	const items = await getItems();
	if (settings.list === "learned") {
		await learnMissing(items, (learning) => onProgress({ learning }));
	}
	const outcome = await runTest(settings, items, (done) => onProgress({ done }));
	const ranAt = Date.now();
	const test: Test = {
		id: String(ranAt),
		ranAt,
		settings,
		summary: outcome.summary,
	};
	const result: TestResult = { ...test, ...outcome };

	await mkdir(FOLDER, { recursive: true });
	await writeFile(getFile(test.id), await zip(JSON.stringify(result)));
	await changeList((tests) => [test, ...tests]);
	return result;
}

// ---------- Checking what the page sent ----------

export class BadSettings extends Error {}

type Given = Record<string, unknown>;

const isObject = (value: unknown): value is Given =>
	typeof value === "object" && value !== null;

function readNumber(
	given: unknown,
	name: string,
	min: number,
	max = Number.MAX_SAFE_INTEGER,
): number {
	if (typeof given !== "number" || !(given >= min)) {
		throw new BadSettings(`${name} has to be at least ${min}.`);
	}
	if (given > max) throw new BadSettings(`${name} can't be over ${max}.`);
	return given;
}

export const isLength = (value: unknown): value is FlipLength =>
	value === "quick" || value === "overnight" || value === "long";

// The site's rules, with the numbers that were changed. Anything that isn't a
// rule is left out.
export function readRules(given: unknown): Rules {
	const copy = <T>(rules: T, given: unknown, path: string): T => {
		if (!isObject(given)) throw new BadSettings(`${path} is missing.`);
		const entries = Object.entries(rules as Given).map(([name, rule]) => {
			if (name === "checks") return [name, readChecks(rule as Given, given[name])];
			if (isObject(rule)) return [name, copy(rule, given[name], name)];
			return [name, readNumber(given[name], name, 0)];
		});
		return Object.fromEntries(entries);
	};
	return copy(RULES, given, "rules");
}

function readChecks(checks: Given, given: unknown): Given {
	const readRange = (range: unknown, name: string) => {
		const { min, max } = isObject(range) ? range : {};
		return {
			...(min == null ? {} : { min: readNumber(min, name, 0) }),
			...(max == null ? {} : { max: readNumber(max, name, 0) }),
		};
	};
	return Object.fromEntries(
		Object.keys(checks).map((name) => {
			const needs = isObject(given) ? given[name] : undefined;
			if (!isObject(needs)) throw new BadSettings(`${name} is missing.`);
			const { safe, risky, learned } = needs;
			return [
				name,
				{
					safe: readRange(safe, name),
					risky: readRange(risky, name),
					learned: readRange(learned, name),
				},
			];
		}),
	);
}

export async function readSettings(given: unknown): Promise<Settings> {
	if (!isObject(given)) throw new BadSettings("There are no settings.");
	const { length, list, from, to } = given;
	if (!isLength(length)) throw new BadSettings("Pick how long a flip may take.");
	const isLearned = list === "learned";
	if (list !== "safe" && list !== "risky" && list !== "both" && !isLearned) {
		throw new BadSettings("Pick which flips to follow.");
	}
	if (isLearned && length !== "long") {
		throw new BadSettings("Only long-term flips have a learned list.");
	}

	// The rules look back 3 weeks, so a test can't start before that
	const days = await listDays();
	const first = days[DAYS_BEFORE];
	const last = days.at(-1);
	if (!first || !last) throw new BadSettings("There are no past prices yet.");
	const isKnown = (date: unknown): date is string =>
		typeof date === "string" && days.includes(date) && date >= first;
	if (!isKnown(from) || !isKnown(to) || from > to) {
		throw new BadSettings(`Pick two days between ${first} and ${last}.`);
	}
	const firstLearned = getLessonDates(days)[0];
	if (isLearned && !(firstLearned && from >= firstLearned)) {
		throw new BadSettings(
			firstLearned
				? `Learned flips can be tested from ${firstLearned} on. Before that, there wasn't enough to learn from.`
				: "There aren't enough past prices to learn from yet.",
		);
	}
	const needed = new Set(days);
	for (let day = addDays(from, -DAYS_BEFORE); day <= to; day = addDays(day, 1)) {
		if (!needed.has(day)) throw new BadSettings(`There are no prices for ${day}.`);
	}

	return {
		length,
		list,
		from,
		to,
		budget: readNumber(given.budget, "Your budget", 1),
		checkHours: readNumber(given.checkHours, "The hours between checks", 1, 24),
		hoursAwake: readNumber(given.hoursAwake, "The hours you're awake", 1, 24),
		share: readNumber(given.share, "Your share of the trades", 0.01, 1),
		rules: readRules(given.rules),
	};
}

// Saves the tests that the website shows, since lab/data isn't in Git:
// npm run lab:save writes web/src/test-results.json.

import { writeFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { RULES, type Rules } from "../../src/rules.js";
import type { SavedTest, Settings } from "../shared/types.js";
import { readTest } from "./tests.js";

const FILE = new URL("../../../../web/src/test-results.json", import.meta.url);

// Run them again after changing the rules, and put the new ones here
const TESTS = [
	"1798868664887", // quick, safe
	"1798868650032", // quick, risky
	"1798912469965", // overnight, safe
	"1798873699615", // overnight, risky
	"1798863329109", // long term, safe
	"1798863330082", // long term, risky
	"1798872543124", // long term, learned
	"1798863385045", // the same three, with a big budget
	"1798858005765",
	"1798872620972",
];

// The rules that mattered in a test. Other lists and lengths can have changed.
function pickRules(rules: Rules, { length, list }: Settings) {
	const { checks, ...others } = rules[length];
	const needs = Object.fromEntries(
		Object.entries(checks).map(([name, needs]) => [
			name,
			list === "both" ? needs : needs[list],
		]),
	);
	return { slots: rules.slots, yourTrades: rules.yourTrades, others, needs };
}

async function prepare(id: string): Promise<SavedTest> {
	const test = await readTest(id);
	if (!test) throw new Error(`Test ${id} doesn't exist anymore.`);

	const { settings, summary, weeks } = test;
	const { rules, list, ...others } = settings;
	if (list === "both") throw new Error(`Test ${id} is of two lists together.`);
	if (!isDeepStrictEqual(pickRules(rules, settings), pickRules(RULES, settings))) {
		throw new Error(`Test ${id} used other rules than src/rules.ts has now.`);
	}

	const { flips, flipsWon, weeksWon, worstWeek, profit, shown, mostInUse } =
		summary;
	return {
		id,
		list,
		...others,
		flips,
		flipsWon,
		weeksWon,
		worstWeek,
		profit,
		shown: Math.round(shown),
		mostInUse: Math.round(mostInUse),
		weeks: weeks.map(({ profit }) => profit),
	};
}

const tests = await Promise.all(TESTS.map(prepare));
await writeFile(FILE, `${JSON.stringify(tests, null, "\t")}\n`);
console.log(`Saved ${tests.length} tests in web/src/test-results.json`);

// How flips did in the lab's tests. `npm run lab:save` writes the file they're in.

import type { SavedTest } from "../../lab/shared/types.js";
import type { FlipLength } from "../../client/budget.js";
import { RISK_NAMES, type Risk } from "./flips.js";
import saved from "./test-results.json";

const TESTS = saved as SavedTest[];

// A big budget buys more of each long-term item, and that worked out less often.
// So those have a test of their own.
const BIG_BUDGET = 100_000_000;
export const isBig = (budget: number) => budget >= BIG_BUDGET;

// One for each list, in the usual order
export function getTests(length: FlipLength, budget: number): SavedTest[] {
	return TESTS.filter(
		(test) =>
			test.length === length &&
			(length !== "long" || isBig(test.budget) === isBig(budget)),
	);
}

// "safe long-term", or "risky quick"
export const describeList = (risk: Risk, length: FlipLength) =>
	`${RISK_NAMES[risk].toLowerCase()} ${length === "long" ? "long-term" : length}`;

// ---------- In a few words ----------

// Ones that are easy to picture, in place of e.g. 61 in 73
const SHARES: [won: number, of: number][] = [
	[1, 4],
	[1, 3],
	[1, 2],
	[2, 3],
	[3, 4],
	[4, 5],
	[5, 6],
	[7, 8],
	[9, 10],
];

function describeShare(share: number): string {
	const distance = ([won, of]: [number, number]) => Math.abs(won / of - share);
	const [won, of] = SHARES.reduce((best, next) =>
		distance(next) < distance(best) ? next : best,
	);
	return `${won} in ${of}`;
}

export function describeResults(
	risk: Risk,
	length: FlipLength,
	budget: number,
): string {
	const test = getTests(length, budget).find(({ list }) => list === risk);
	if (!test) return "";
	const won = describeShare(test.flipsWon / test.flips);
	return `In tests, ${won} ${describeList(risk, length)} flips made money.`;
}

// How many flips made money in the lab's tests (npm run lab). client/flips.ts has the
// same numbers, and says which weeks and budgets they're from.

import type { FlipLength } from "../../client/budget.js";
import type { Risk } from "./flips.js";

type Winners = Partial<Record<Risk, string>>; // only long-term flips can be learned

const WINNERS: Record<FlipLength, Winners> = {
	quick: { safe: "9 in 10", risky: "7 in 8" },
	overnight: { safe: "9 in 10", risky: "5 in 6" },
	long: { safe: "9 in 10", risky: "4 in 5", learned: "7 in 8" },
};

// A big budget buys more of each long-term item, and that worked out less often
const BIG_BUDGET = 100_000_000;
const LONG_AND_BIG: Winners = {
	safe: "5 in 6",
	risky: "3 in 4",
	learned: "4 in 5",
};

export function describeResults(
	risk: Risk,
	length: FlipLength,
	budget: number,
): string {
	const isLong = length === "long";
	const isBig = isLong && budget >= BIG_BUDGET;
	const winners = (isBig ? LONG_AND_BIG : WINNERS[length])[risk];
	return `In tests, ${winners} ${risk} ${isLong ? "long-term" : length} flips made money.`;
}

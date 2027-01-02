// Gets the flips for a budget and length, with new prices once a minute.

import type { FlipLength } from "../../shared/budget.js";
import type { FoundFlips } from "./flips.js";
import { useHeld, useLive } from "./useLive.js";

// `isHeld` keeps the rows where they are: newer prices wait until it's over
export function useFlips(budget: number, length: FlipLength, isHeld = false) {
	const query = `budget=${budget}&length=${length}`;
	const { data, isOld, problem } = useLive<FoundFlips>(
		`/market/flips?${query}`,
		{ query, budget, length },
	);

	const flips = useHeld(data, isHeld, (a, b) => a.query === b.query);
	return { flips, isOld, problem };
}

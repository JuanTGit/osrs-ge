// Gets the flips for a budget and length, with new prices once a minute.

import { useState } from "react";
import type { FlipLength } from "../../client/budget.js";
import type { FoundFlips } from "./flips.js";
import { useLive } from "./useLive.js";

// `isHeld` keeps the rows where they are: newer prices wait until it's over
export function useFlips(budget: number, length: FlipLength, isHeld = false) {
	const query = `budget=${budget}&length=${length}`;
	const { data, isOld, problem } = useLive<FoundFlips>(
		`/market/flips?${query}`,
		{ query, budget, length },
	);

	const [flips, setFlips] = useState(data);
	const isSameSearch = data?.query === flips?.query;
	if (data !== flips && !(isHeld && isSameSearch)) setFlips(data);
	return { flips, isOld, problem };
}

// Gets the flips for a budget and length, with new prices once a minute.

import { useEffect, useState } from "react";
import type { FlipLength } from "../../client/budget.js";
import { api, errorText } from "../../client/page.js";
import type { Flips } from "./flips.js";

const MINUTE = 60 * 1000; // how long the server keeps its prices

// They stay on the page while other ones load, so they know what they're for
interface FoundFlips extends Flips {
	query: string;
	budget: number;
	length: FlipLength;
}

interface Failure {
	query: string;
	problem: string;
}

// `isHeld` keeps the rows where they are: newer prices wait until it's over
export function useFlips(
	budget: number | null,
	length: FlipLength,
	isHeld: boolean,
) {
	const query = `budget=${budget}&length=${length}`;
	const [latest, setLatest] = useState<FoundFlips | null>(null);
	const [shown, setShown] = useState<FoundFlips | null>(null);
	const [failure, setFailure] = useState<Failure | null>(null);

	useEffect(() => {
		if (budget === null) return;
		const search = { query, budget, length };
		const controller = new AbortController();
		const { signal } = controller;
		let askedAt = 0;

		async function load(): Promise<void> {
			askedAt = Date.now();
			try {
				const flips = await api<Flips>(`/market/flips?${query}`, { signal });
				if (signal.aborted) return; // something else was picked
				setLatest({ ...flips, ...search });
				setFailure(null);
			} catch (error) {
				if (!signal.aborted) setFailure({ query, problem: errorText(error) });
			}
		}

		// Waits while the page is in the background. Looking every second means
		// that it's up to date right after you come back.
		const timer = setInterval(() => {
			if (!document.hidden && Date.now() - askedAt >= MINUTE) load();
		}, 1000);
		load();

		return () => {
			controller.abort();
			clearInterval(timer);
		};
	}, [query, budget, length]);

	const isSameSearch = latest?.query === shown?.query;
	if (latest !== shown && !(isHeld && isSameSearch)) setShown(latest);

	const isOld = shown?.query !== query;
	const problem = failure?.query === query ? failure.problem : null;

	// After a problem, flips for another budget or length would be misleading
	return { flips: isOld && problem !== null ? null : shown, isOld, problem };
}

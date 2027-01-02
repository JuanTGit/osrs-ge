// What the flip lab's server and its page send each other.
// Times are in milliseconds, ready for new Date().

import type { CheckName, FlipLength, Rules } from "../../src/rules.js";

// Only long-term flips have a learned list
export type List = "safe" | "risky" | "both" | "learned";

// How to play through the past
export interface Settings {
	length: FlipLength;
	list: List; // which of the flip finder's lists to follow
	budget: number;
	from: string; // the first and last day, e.g. "2026-10-03"
	to: string;
	checkHours: number; // how often you look at your offers
	hoursAwake: number; // from 8 in the morning. You can't look while you sleep.
	share: number; // how many of the trades at your price are yours: 0.25 is 1 in 4
	rules: Rules;
}

export interface Trade {
	time: number;
	amount: number;
	price: number;
}

// One flip, from the first offer to the last sale
export interface TestFlip {
	id: number; // the item
	name: string;
	icon: string;
	risk: "safe" | "risky" | "learned";
	start: number;
	end: number;

	// What the flip finder said
	buyAt: number;
	sellAt: number;
	amount: number;
	shown?: number; // the profit. Tests from before January 2, 2027 don't have it.

	// What happened
	buys: Trade[];
	sells: Trade[];
	paid: number;
	earned: number; // after tax
	profit: number;
	isLate: boolean; // it waited too long, and was sold for the going price
	isOpen: boolean; // not all sold when the test ended: the rest is counted at the going price
}

export interface Summary {
	profit: number;
	shown: number; // what the flip finder said that profit would be
	weeks: number;
	perWeek: number;
	weeksWon: number;
	worstWeek: number;
	flips: number;
	flipsWon: number;
	unfilled: number; // offers that didn't buy anything
	paid: number; // for everything that was bought
	goldInUse: number; // in items and offers, on average
	mostInUse: number;
}

export interface Test {
	id: string;
	ranAt: number;
	settings: Settings;
	summary: Summary;
}

export interface TestResult extends Test {
	weeks: { start: number; profit: number }[]; // a flip counts for the week it ended
	flips: TestFlip[];
}

// A test that the website shows: see lab/server/save.ts
export interface SavedTest extends Omit<Settings, "list" | "rules"> {
	id: string;
	list: Exclude<List, "both">;
	flips: number;
	flipsWon: number;
	weeksWon: number;
	worstWeek: number;
	profit: number;
	shown: number; // what the flip finder said that profit would be
	mostInUse: number;
	weeks: number[]; // the profit of each. The last one can be shorter.
}

// The server answers a new test with one of these on each line
export type Progress =
	| { done: number } // from 0 to 1
	| { learning: number } // the same, while it learns what it needs for the test
	| { result: TestResult }
	| { error: string };

// The past prices that were saved
export interface Status {
	days: number;
	first: string | null; // e.g. "2026-10-03"
	firstTest: string | null; // the first day a test can start
	last: string | null;
	firstLearned: string | null; // the first day a test of learned flips can start
	daysLeft: number; // how many are still being downloaded
	learning: number | null; // from 0 to 1, or null when it isn't learning
	problem: string | null; // what went wrong with that
}

// ---------- Where the numbers come from ----------

// One number, and how it was worked out
export interface Step {
	name: string;
	value: string;
	how: string;
}

export interface ExplainedCheck {
	name: CheckName;
	value: string;
	safe: { needs: string; passes: boolean };
	risky: { needs: string; passes: boolean };
	learned: { needs: string; passes: boolean } | null; // null for shorter flips
	isOdd: boolean;
}

// What the wiki says about some hours or a day
export interface PriceRow {
	time: number;
	high: number | null;
	low: number | null;
	highVolume: number;
	lowVolume: number;
	source: string; // the address it came from
}

export interface Explanation {
	item: { id: number; name: string; icon: string };
	at: number;
	length: FlipLength;
	budget: number;
	risk: "safe" | "risky" | null;
	reason: string | null;
	isOdd: boolean;
	expected: number | null; // if it's on the learned list: see Advice in src/advice.ts
	steps: Step[];
	checks: ExplainedCheck[];
	hours: PriceRow[]; // the last 24
	week: PriceRow[]; // the last 8 days, in steps of 6 hours
	days: PriceRow[]; // the last 3 weeks
	chart: PriceRow[]; // some days before and after that moment, by the hour
	flip: TestFlip | null; // what happened, if it comes from a test
}

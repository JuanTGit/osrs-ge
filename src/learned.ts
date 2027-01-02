// What was learned from past price drops: how much flips like this one made
// before. The lab does the learning (see lab/server/learn.ts) and saves a new
// lesson in /models every 4 weeks. A lesson is only used from its own date on,
// and only learned from flips that had ended by then.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import type { Check, Offer } from "./advice.js";
import {
	average,
	getAllVolume,
	getMiddle,
	getMiddles,
	getNewestPrice,
	getSide,
	getVolume,
	type Trades,
} from "./trades.js";

// Asks one question after another, such as "is its price at least 5,000?", until
// it ends up at a leaf: how much to add to what's expected. The questions after
// question n are 2n + 1 (if it isn't) and 2n + 2 (if it is).
export interface Tree {
	numbers: number[]; // which number each question is about, or -1 for none
	limits: number[]; // what it has to be at least
	leaves: number[];
}

export interface Lesson {
	from: string; // the first day it's used, e.g. "2026-05-04"
	flips: number; // how many past flips it learned from
	usual: number; // what those made on average, as a share of what they cost
	trees: Tree[];
}

// ---------- The numbers it learns from ----------

// Only the checks it's judged on that say something about its price or trades
const FROM_CHECKS = [
	"daysTraded",
	"tradesPerDay",
	"goldPerDay",
	"hoursAgo",
	"price",
	"dip",
	"swing",
	"trend",
	"gap",
	"margin",
	"weekTraded",
	"usualPrice",
	"usualTrades",
	"busiestHour",
	"usualGap",
] as const;

const OTHERS = 10;
export const NUMBERS = FROM_CHECKS.length + OTHERS;

export function describeDrop(
	{ item, hours, week, days }: Trades,
	checks: Check[],
	{ buyAt }: Offer,
	usualPrice: number,
): number[] {
	const values = new Map(checks.map(({ name, value }) => [name, value]));
	const bought = getVolume(getSide(hours, "high"));
	const now = getMiddle(hours);
	const middles = getMiddles(hours).map(({ middle }) => middle);
	const spread = Math.sqrt(
		average(middles.map((middle) => (middle - now) ** 2)),
	);

	// What it cost some days ago. `week` has 4 steps for each day.
	const daysAgo = (day: number) =>
		getMiddle(week.slice(week.length - day * 4, week.length - day * 4 + 4));
	const weeksAgo = getMiddle(days.slice(0, 2));

	return [
		...FROM_CHECKS.map((name) => values.get(name) ?? NaN),
		getNewestPrice(getSide(hours, "high")) / buyAt,
		usualPrice / buyAt,
		(item.limit ?? 0) / (values.get("tradesPerDay") ?? NaN),
		now / daysAgo(2),
		now / daysAgo(4),
		now / daysAgo(8),
		now / weeksAgo,
		daysAgo(8) / weeksAgo,
		spread / now,
		bought / getAllVolume(hours),
	];
}

// ---------- Using what was learned ----------

// The project's own folder. This file also runs from the lab's folder.
function findProject(): URL {
	let folder = new URL(".", import.meta.url);
	while (!existsSync(new URL("package.json", folder))) {
		folder = new URL("..", folder);
	}
	return folder;
}

export const LESSONS = new URL("models/", findProject());

// They're read again after an hour, in case the lab learned something new
const KEEP_FOR = 60 * 60 * 1000;
let lessons: { start: number; lesson: Lesson }[] | null = null;
let readAt = 0;

// Oldest first
function getLessons() {
	if (lessons && Date.now() - readAt < KEEP_FOR) return lessons;
	readAt = Date.now();
	const files = existsSync(LESSONS) ? readdirSync(LESSONS) : [];
	lessons = files
		.filter((file) => file.endsWith(".json"))
		.map((file) => {
			const text = readFileSync(new URL(file, LESSONS), "utf8");
			const lesson: Lesson = JSON.parse(text);
			return { start: Date.parse(`${lesson.from}T00:00:00Z`) / 1000, lesson };
		})
		.sort((a, b) => a.start - b.start);
	return lessons;
}

// Reads them again right away, after a new one was saved
export function forgetLessons(): void {
	lessons = null;
}

function follow({ numbers, limits, leaves }: Tree, drop: number[]): number {
	let question = 0;
	while (question < numbers.length) {
		const value = drop[numbers[question] ?? -1] ?? NaN;
		question = question * 2 + (value >= (limits[question] ?? 0) ? 2 : 1);
	}
	return leaves[question - numbers.length] ?? 0;
}

// The one that's used at some moment. Undefined when there wasn't any yet.
export const getLesson = (at: number): Lesson | undefined =>
	getLessons().findLast(({ start }) => start <= at)?.lesson;

// What buying this is expected to make, as a share of what it costs. NaN when
// nothing had been learned yet at that moment.
export function getExpected(at: number, drop: number[]): number {
	const lesson = getLesson(at);
	if (!lesson) return NaN;

	const rounded = drop.map(Math.fround); // like the ones it learned from
	return lesson.trees.reduce(
		(sum, tree) => sum + follow(tree, rounded),
		lesson.usual,
	);
}

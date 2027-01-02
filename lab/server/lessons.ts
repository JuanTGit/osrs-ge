// Learns from past price drops every 4 weeks. Each lesson only uses flips that had
// ended by then, so that tests never know anything from the future.

import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { forgetLessons, LESSONS } from "../../src/learned.js";
import type { WikiItem } from "../../src/wiki.js";
import { DAYS_BEFORE } from "./history.js";
import { LONGEST } from "./learn.js";
import { addDays, listDays, toSeconds } from "./prices.js";
import { learnInWorkers } from "./worker.js";

const DAY = 24 * 60 * 60;

const FIRST_LESSON = "2026-05-04";
const EVERY = 28; // days
const LEAST_DAYS = 80; // how many days of prices it needs at least

// The first day of every lesson these prices are enough for
export function getLessonDates(days: string[]): string[] {
	const first = days[DAYS_BEFORE];
	const last = days.at(-1);
	if (!first || !last) return [];

	const from = toSeconds(addDays(first, LEAST_DAYS));
	const until = toSeconds(last) + DAY; // the newest one is for today
	const start = toSeconds(FIRST_LESSON);
	const skipped = Math.ceil((from - start) / (EVERY * DAY));
	const dates: string[] = [];
	for (let i = skipped; start + i * EVERY * DAY <= until; i++) {
		dates.push(addDays(FIRST_LESSON, i * EVERY));
	}
	return dates;
}

const getFile = (from: string) => new URL(`${from}.json`, LESSONS);

// Learns what it hasn't yet. Once at a time: everyone waits for the same one.
let learning: Promise<void> | null = null;
let listeners: ((done: number) => void)[] = [];

export function learnMissing(
	items: WikiItem[],
	onProgress: (done: number) => void = () => {},
): Promise<void> {
	listeners.push(onProgress);
	learning ??= learnAll(items, (done) => {
		for (const listener of listeners) listener(done);
	}).finally(() => {
		learning = null;
		listeners = [];
	});
	return learning;
}

async function learnAll(
	items: WikiItem[],
	onProgress: (done: number) => void,
): Promise<void> {
	const days = await listDays();
	const missing = getLessonDates(days).filter((from) => !existsSync(getFile(from)));
	const first = days[DAYS_BEFORE];
	const last = missing.at(-1);
	if (!first || !last) return;

	onProgress(0);
	const parts = missing.map((from) => ({
		from,
		until: toSeconds(from) - LONGEST * DAY,
	}));
	const lessons = await learnInWorkers(
		{
			first,
			last: addDays(last, -LONGEST - 1),
			lastPrices: days.at(-1) ?? last,
			parts,
			items,
		},
		onProgress,
	);
	await mkdir(LESSONS, { recursive: true });
	for (const lesson of lessons) {
		await writeFile(getFile(lesson.from), JSON.stringify(lesson));
	}
	forgetLessons();
}

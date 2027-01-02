// Past prices of every item, hour by hour, exactly as the OSRS Wiki gives them.
// Each day is one file in lab/data/prices, so it's only downloaded once.

import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { fetchWiki, type Step } from "../../src/wiki.js";

export const DATA = new URL("../../../data/", import.meta.url);
const FOLDER = new URL("prices/", DATA);
const FIRST_DOWNLOAD = 120; // how many days to get when there are none yet

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

const zip = promisify(gzip);
const unzip = promisify(gunzip);

// ---------- Dates ----------

// Days are counted in UTC, like the wiki does: "2026-10-03"
export const toDate = (seconds: number) =>
	new Date(seconds * 1000).toISOString().slice(0, 10);

export const toSeconds = (date: string) =>
	Date.parse(`${date}T00:00:00Z`) / 1000;

export const addDays = (date: string, days: number) =>
	toDate(toSeconds(date) + days * DAY);

// ---------- Files ----------

// One hour of an item: the average price buyers paid and sellers got, and how
// many were traded at each. 0 when nobody traded it.
export type Hour = [
	high: number | null,
	low: number | null,
	highVolume: number,
	lowVolume: number,
];
export type Day = Record<string, (Hour | 0)[]>; // 24 hours by item ID

export async function saveDay(date: string, hours: Step[]): Promise<void> {
	const day: Day = {};
	hours.forEach((step, hour) => {
		for (const [id, price] of Object.entries(step)) {
			day[id] ??= Array(24).fill(0);
			day[id][hour] = [
				price.avgHighPrice,
				price.avgLowPrice,
				price.highPriceVolume,
				price.lowPriceVolume,
			];
		}
	});

	// Renamed at the end, so that a download that stops halfway isn't used
	await mkdir(FOLDER, { recursive: true });
	const file = new URL(`${date}.json.gz`, FOLDER);
	const unfinished = new URL(`${date}.part`, FOLDER);
	await writeFile(unfinished, await zip(JSON.stringify(day)));
	await rename(unfinished, file);
}

export async function readDay(date: string): Promise<Day> {
	const file = await readFile(new URL(`${date}.json.gz`, FOLDER));
	return JSON.parse(String(await unzip(file)));
}

// The days that were downloaded, oldest first
export async function listDays(): Promise<string[]> {
	const files = await readdir(FOLDER).catch(() => []);
	return files
		.filter((file) => file.endsWith(".json.gz"))
		.map((file) => file.slice(0, 10))
		.sort();
}

// ---------- Downloading ----------

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function downloadHour(start: number): Promise<Step> {
	for (let attempt = 1; ; attempt++) {
		try {
			const { data } = await fetchWiki<{ data: Step }>(
				`/1h?timestamp=${start}`,
			);
			return data;
		} catch (error) {
			if (attempt === 4) throw error;
			await wait(attempt * 2000);
		}
	}
}

async function downloadDay(date: string): Promise<void> {
	const start = toSeconds(date);
	const hours: Step[] = [];

	// A few at a time, to go easy on the wiki
	for (let hour = 0; hour < 24; hour += 6) {
		const some = [0, 1, 2, 3, 4, 5].map((i) => start + (hour + i) * HOUR);
		hours.push(...(await Promise.all(some.map(downloadHour))));
	}

	// The wiki can need a few minutes to finish the last hour of a day
	if (hours.some((hour) => Object.keys(hour).length === 0)) {
		const isNew = Date.now() / 1000 - start < 2 * DAY;
		if (isNew) throw new Error(`The wiki hasn't finished ${date} yet`);
	}
	await saveDay(date, hours);
}

// Gets every full day since the last one that was saved. `from` can be an
// earlier date, to go further back.
export async function downloadMissing(
	from: string | undefined,
	onProgress: (left: number) => void,
): Promise<void> {
	const saved = new Set(await listDays());
	const today = Math.floor(Date.now() / 1000 / DAY) * DAY;
	const first = from
		? toSeconds(from)
		: saved.size > 0
			? toSeconds([...saved][0] ?? "")
			: today - FIRST_DOWNLOAD * DAY;

	const missing: string[] = [];
	for (let day = first; day < today; day += DAY) {
		if (!saved.has(toDate(day))) missing.push(toDate(day));
	}

	for (const [i, date] of missing.entries()) {
		onProgress(missing.length - i);
		await downloadDay(date);
	}
	onProgress(0);
}

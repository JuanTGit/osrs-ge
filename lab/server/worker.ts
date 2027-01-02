// Runs tests in the background, so that the page keeps working. One worker runs
// the test, and gets several others to look for its flips at the same time.

import { availableParallelism } from "node:os";
import {
	isMainThread,
	parentPort,
	Worker,
	workerData,
} from "node:worker_threads";
import { type Lesson, NUMBERS } from "../../src/learned.js";
import type { WikiItem } from "../../src/wiki.js";
import type { Settings, TestResult } from "../shared/types.js";
import { type FoundAt, findFlips } from "./find.js";
import { DAYS_BEFORE, loadHistory } from "./history.js";
import { gather, LONGEST, type PastFlips, pickFlipsBefore } from "./learn.js";
import { addDays, toSeconds } from "./prices.js";
import { simulate } from "./simulate.js";
import { learn } from "./trees.js";

const DAY = 24 * 60 * 60;
const MOST_HELPERS = 8;

interface TestJob {
	task: "test" | "find";
	settings: Settings;
	items: WikiItem[];
}

// Looks for past flips to learn from, on some days
interface GatherJob {
	task: "gather";
	from: string;
	to: string;
	last: string; // the last day there are prices for
	items: WikiItem[];
}

// Learns from the flips before a moment
interface LearnJob {
	task: "learn";
	from: string;
	until: number;
	flips: PastFlips;
}

type Job = TestJob | GatherJob | LearnJob;

export type Outcome = Pick<TestResult, "summary" | "weeks" | "flips">;

function startWorker<T>(job: Job, onProgress: (done: number) => void): Promise<T> {
	return new Promise((resolve, reject) => {
		const worker = new Worker(new URL(import.meta.url), { workerData: job });
		worker.on("message", (message: { done: number } | { result: T }) => {
			if ("done" in message) onProgress(message.done);
			else resolve(message.result);
		});
		worker.on("error", reject);
		worker.on("exit", () => reject(new Error("The lab stopped halfway.")));
	});
}

export const runTest = (
	settings: Settings,
	items: WikiItem[],
	onProgress: (done: number) => void,
) => startWorker<Outcome>({ task: "test", settings, items }, onProgress);

// Splits some days over a few helpers
async function splitDays<T>(
	first: string,
	last: string,
	createJob: (from: string, to: string) => Job,
	onProgress: (done: number) => void,
): Promise<T[]> {
	const days = (toSeconds(last) - toSeconds(first)) / DAY + 1;
	const helpers = Math.max(1, Math.min(MOST_HELPERS, availableParallelism() - 2, days));

	const progress = Array<number>(helpers).fill(0);
	return Promise.all(
		progress.map((_, i) => {
			const from = Math.floor((days * i) / helpers);
			const to = Math.floor((days * (i + 1)) / helpers) - 1;
			const job = createJob(addDays(first, from), addDays(first, to));
			return startWorker<T>(job, (done) => {
				progress[i] = done;
				onProgress(progress.reduce((a, b) => a + b, 0) / helpers);
			});
		}),
	);
}

async function findWithHelpers(
	{ settings, items }: TestJob,
	onProgress: (done: number) => void,
): Promise<FoundAt> {
	const parts = await splitDays<FoundAt>(
		settings.from,
		settings.to,
		(from, to) => ({ task: "find", settings: { ...settings, from, to }, items }),
		onProgress,
	);
	return new Map(parts.flatMap((part) => [...part]));
}

// ---------- Learning ----------

// Puts them together in memory that every worker can read
function joinFlips(parts: PastFlips[]): PastFlips {
	const count = parts.reduce((sum, { times }) => sum + times.length, 0);
	const all: PastFlips = {
		times: new Float64Array(new SharedArrayBuffer(count * 8)),
		values: new Float32Array(new SharedArrayBuffer(count * NUMBERS * 4)),
		results: new Float32Array(new SharedArrayBuffer(count * 4)),
	};
	let at = 0;
	for (const { times, values, results } of parts) {
		all.times.set(times, at);
		all.values.set(values, at * NUMBERS);
		all.results.set(results, at);
		at += times.length;
	}
	return all;
}

// Gathers flips from `first` to `last`, and learns from those before each moment
export async function learnInWorkers(
	{
		first,
		last,
		lastPrices,
		parts,
		items,
	}: {
		first: string;
		last: string;
		lastPrices: string;
		parts: { from: string; until: number }[];
		items: WikiItem[];
	},
	onProgress: (done: number) => void,
): Promise<Lesson[]> {
	const gathered = await splitDays<PastFlips>(
		first,
		last,
		(from, to) => ({ task: "gather", from, to, last: lastPrices, items }),
		(done) => onProgress(done * 0.3),
	);
	const flips = joinFlips(gathered);

	const lessons: Lesson[] = [];
	const waiting = [...parts];
	const helper = async () => {
		for (let part = waiting.shift(); part; part = waiting.shift()) {
			const job: LearnJob = { task: "learn", ...part, flips };
			lessons.push(await startWorker<Lesson>(job, () => {}));
			onProgress(0.3 + (0.7 * lessons.length) / parts.length);
		}
	};
	const helpers = Math.max(1, Math.min(MOST_HELPERS, availableParallelism() - 2));
	await Promise.all(Array.from({ length: helpers }, helper));
	return lessons;
}

const sooner = (a: string, b: string) => (a < b ? a : b);

async function gatherDays(
	{ from, to, last, items }: GatherJob,
	onProgress: (done: number) => void,
): Promise<PastFlips> {
	const history = await loadHistory(
		items,
		addDays(from, -DAYS_BEFORE),
		sooner(addDays(to, LONGEST), last), // to see how the last ones ended
	);
	return gather(history, toSeconds(from), toSeconds(to) + DAY, onProgress);
}

function learnFrom({ from, until, flips }: LearnJob): Lesson {
	const { values, results } = pickFlipsBefore(flips, until);
	return { from, flips: results.length, ...learn(values, results, NUMBERS) };
}

async function work(
	job: Job,
): Promise<Outcome | FoundAt | PastFlips | Lesson> {
	const report = (done: number) => parentPort?.postMessage({ done });
	if (job.task === "gather") return gatherDays(job, report);
	if (job.task === "learn") return learnFrom(job);

	const { task, settings, items } = job;
	const loading = loadHistory(
		items,
		addDays(settings.from, -DAYS_BEFORE),
		settings.to,
	);

	if (task === "find") return findFlips(await loading, settings, report);

	const [history, found] = await Promise.all([
		loading,
		findWithHelpers(job, (done) => report(done * 0.9)),
	]);
	return simulate(history, found, settings, (done) => report(0.9 + done * 0.1));
}

if (!isMainThread) {
	parentPort?.postMessage({ result: await work(workerData as Job) });
}

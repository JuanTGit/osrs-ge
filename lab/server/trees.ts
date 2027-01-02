// Learns to expect a result from some numbers, with a few hundred small decision
// trees. Each tree corrects a bit of what the ones before it got wrong. This is
// called gradient boosting.

import type { Lesson, Tree } from "../../src/learned.js";

const TREES = 220;
const DEPTH = 6; // questions before an answer
const STEP = 0.05; // how much of its correction each tree makes
const GROUPS = 48; // each number is split into this many, from low to high
const LEAST = 300; // how many examples an answer has to be based on
const DOUBT = 50; // pulls answers with few examples towards nothing
const ROWS_USED = 0.5; // each tree sees half of the examples
const NUMBERS_USED = 0.6; // and each of them part of the numbers

// The same every time, so that learning twice gives the same lesson
function createRandom(): () => number {
	let seed = 11;
	return () => {
		seed = (seed * 48271) % 2147483647;
		return seed / 2147483647;
	};
}

// Where to split a number, so that each group has about as many examples
function getEdges(values: Float32Array, width: number, number: number) {
	const sample: number[] = [];
	const rows = values.length / width;
	const step = Math.max(1, Math.floor(rows / 4000));
	for (let row = 0; row < rows; row += step) {
		const value = values[row * width + number] ?? NaN;
		if (!Number.isNaN(value)) sample.push(value);
	}
	sample.sort((a, b) => a - b);

	const edges = new Set<number>();
	for (let group = 1; group < GROUPS - 1; group++) {
		const edge = sample[Math.floor((group * sample.length) / (GROUPS - 1))];
		if (edge !== undefined) edges.add(edge);
	}
	return [...edges];
}

// Group 0 is for numbers that aren't known
function getGroup(value: number, edges: number[]): number {
	if (Number.isNaN(value)) return 0;
	let low = 0;
	let high = edges.length;
	while (low < high) {
		const middle = (low + high) >> 1;
		if (value >= (edges[middle] ?? 0)) low = middle + 1;
		else high = middle;
	}
	return low + 1;
}

// `values` has `width` numbers for each result
export function learn(
	values: Float32Array,
	results: Float32Array,
	width: number,
): Pick<Lesson, "usual" | "trees"> {
	const rows = results.length;
	const random = createRandom();
	const edges = Array.from({ length: width }, (_, i) => getEdges(values, width, i));
	const groups = new Uint8Array(values.length);
	for (let i = 0; i < values.length; i++) {
		groups[i] = getGroup(values[i] ?? NaN, edges[i % width] ?? []);
	}

	const usual = results.reduce((a, b) => a + b, 0) / rows;
	const expected = new Float32Array(rows).fill(usual);
	const missed = new Float32Array(rows);
	const places = new Uint8Array(rows); // which question each example is at
	const isUsed = new Uint8Array(rows);
	const trees: Tree[] = [];

	for (let count = 0; count < TREES; count++) {
		for (let row = 0; row < rows; row++) {
			missed[row] = (results[row] ?? 0) - (expected[row] ?? 0);
			isUsed[row] = random() < ROWS_USED ? 1 : 0;
		}
		const numbers = [...edges.keys()].filter(() => random() < NUMBERS_USED);
		const tree: Tree = { numbers: [], limits: [], leaves: [] };
		places.fill(0);

		for (let level = 0; level < DEPTH; level++) {
			// Adds up what was missed in each group, for every question on this level
			const questions = 2 ** level;
			const size = width * GROUPS;
			const sums = new Float64Array(questions * size);
			const counts = new Uint32Array(questions * size);
			for (let row = 0; row < rows; row++) {
				if (!isUsed[row]) continue;
				const start = (places[row] ?? 0) * size;
				const amount = missed[row] ?? 0;
				for (const number of numbers) {
					const at = start + number * GROUPS + (groups[row * width + number] ?? 0);
					sums[at]! += amount;
					counts[at]! += 1;
				}
			}

			const splits = Array.from({ length: questions }, (_, question) =>
				findSplit(sums, counts, question * size, numbers),
			);
			for (const { number, group } of splits) {
				tree.numbers.push(number);
				// Group 0 means that anything known goes on to the second answer
				const limit = group === 0 ? -1e300 : (edges[number]?.[group - 1] ?? 0);
				tree.limits.push(number === -1 ? 0 : limit);
			}
			for (let row = 0; row < rows; row++) {
				const place = places[row] ?? 0;
				const { number, group } = splits[place] ?? { number: -1, group: 0 };
				const isMore =
					number !== -1 && (groups[row * width + number] ?? 0) > group;
				places[row] = place * 2 + (isMore ? 1 : 0);
			}
		}

		const sums = new Float64Array(2 ** DEPTH);
		const counts = new Uint32Array(2 ** DEPTH);
		for (let row = 0; row < rows; row++) {
			if (!isUsed[row]) continue;
			sums[places[row] ?? 0]! += missed[row] ?? 0;
			counts[places[row] ?? 0]! += 1;
		}
		tree.leaves = [...sums].map((sum, i) =>
			Number(((STEP * sum) / ((counts[i] ?? 0) + DOUBT)).toPrecision(5)),
		);
		for (let row = 0; row < rows; row++) {
			expected[row]! += tree.leaves[places[row] ?? 0] ?? 0;
		}
		trees.push(tree);
	}
	return { usual, trees };
}

// The question that tells good examples from bad ones best, or -1 if none does
function findSplit(
	sums: Float64Array,
	counts: Uint32Array,
	start: number,
	numbers: number[],
): { number: number; group: number } {
	let best = 1e-9;
	let split = { number: -1, group: 0 };
	const score = (sum: number, count: number) => sum ** 2 / (count + DOUBT);

	for (const number of numbers) {
		const first = start + number * GROUPS;
		let all = 0;
		let total = 0;
		for (let group = 0; group < GROUPS; group++) {
			all += sums[first + group] ?? 0;
			total += counts[first + group] ?? 0;
		}

		let sum = 0;
		let count = 0;
		for (let group = 0; group < GROUPS - 1; group++) {
			sum += sums[first + group] ?? 0;
			count += counts[first + group] ?? 0;
			if (count < LEAST || total - count < LEAST) continue;
			const gain =
				score(sum, count) + score(all - sum, total - count) - score(all, total);
			if (gain > best) {
				best = gain;
				split = { number, group };
			}
		}
	}
	return split;
}

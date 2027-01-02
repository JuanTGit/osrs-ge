// The flip lab's charts: the profit of each week, and an item's price with the
// trades of a flip on it.

import {
	createCrosshair,
	createDot,
	createFrame,
	createSvg,
	createTimeScale,
	drawBottomLabels,
	drawLine,
	formatPointDate,
	getTimeLabels,
	makeReadable,
	TOP,
} from "../../shared/chart.js";
import { formatFull, formatGain, getTone } from "../../shared/format.js";
import type { PriceRow, TestFlip } from "../shared/types.js";

const HOUR = 60 * 60 * 1000;

// ---------- Profit by week ----------

const formatDate = (date: Date) =>
	date.toLocaleDateString(undefined, { month: "short", day: "numeric" });

export function formatWeek(start: number): string {
	const end = new Date(start);
	end.setDate(end.getDate() + 6);
	return `${formatDate(new Date(start))} to ${formatDate(end)}`;
}

// Runs `onPick` with the week that's clicked, or picked with the keyboard.
// Returns a function that makes one week stand out.
export function drawWeeks(
	holder: HTMLElement,
	weeks: { start: number; profit: number }[],
	onPick: (week: number) => void,
): (picked: number | null) => void {
	const profits = [0, ...weeks.map((week) => week.profit)];
	const lowest = Math.min(...profits);
	const highest = Math.max(...profits);
	const space = (highest - lowest) * 0.05 || 10;
	const frame = createFrame(
		holder,
		lowest < 0 ? lowest - space : 0,
		highest + space,
	);
	const { svg, width, bottom, y } = frame;
	const slot = width / weeks.length;
	const thickness = Math.min(40, Math.max(1, slot - 4));

	drawBottomLabels(
		frame,
		weeks.map(({ start }, i) => ({
			x: (i + 0.5) * slot,
			text: formatDate(new Date(start)),
		})),
	);
	const bars = weeks.map(({ profit }, i) =>
		createSvg("rect", {
			class: `bar ${profit < 0 ? "down" : "up"}`,
			x: (i + 0.5) * slot - thickness / 2,
			y: Math.min(y(profit), y(0)),
			width: thickness,
			height: Math.max(1, Math.abs(y(profit) - y(0))),
			rx: Math.min(3, thickness / 2),
		}),
	);
	svg.append(
		...bars,
		createSvg("line", { class: "zero", x1: 0, x2: width, y1: y(0), y2: y(0) }),
	);

	makeReadable(
		holder,
		svg,
		weeks.map(({ start, profit }, i) => ({
			x: (i + 0.5) * slot,
			title: formatWeek(start),
			values: [
				{
					text: `${formatGain(Math.round(profit), formatFull)} gp`,
					tone: getTone(profit),
				},
			],
			highlight: [
				createSvg("rect", {
					class: "band",
					x: i * slot,
					y: TOP,
					width: slot,
					height: bottom - TOP,
				}),
			],
		})),
		onPick,
	);

	return (picked) =>
		bars.forEach((bar, i) =>
			bar.classList.toggle("faded", picked !== null && picked !== i),
		);
}

// ---------- A price, and the trades of a flip ----------

const LINES = [
	{ key: "high", name: "Buyers paid", tone: "buy" },
	{ key: "low", name: "Sellers got", tone: "sell" },
] as const;

// A triangle that points up for a buy, and down for a sale
function createMark(x: number, y: number, isBuy: boolean): SVGElement {
	const d = isBuy ? "l7,12h-14z" : "l7,-12h-14z";
	return createSvg("path", { class: "mark", d: `M${x},${y}${d}` });
}

// `at` is the moment that the rest of the page is about
export function drawPrices(
	holder: HTMLElement,
	rows: PriceRow[],
	at: number,
	flip: TestFlip | null,
): string {
	const points = rows.filter((row) => row.high !== null || row.low !== null);
	const first = rows[0];
	const last = rows.at(-1);
	if (!first || !last || points.length === 0) {
		holder.replaceChildren();
		return "Nobody traded this item around that time.";
	}

	const trades = [
		...(flip?.buys ?? []).map((trade) => ({ ...trade, isBuy: true })),
		...(flip?.sells ?? []).map((trade) => ({ ...trade, isBuy: false })),
	];
	const prices = points
		.flatMap(({ high, low }) => [high, low])
		.filter((price) => price !== null)
		.concat(trades.map(({ price }) => price));
	const lowest = Math.min(...prices);
	const highest = Math.max(...prices);
	const space = (highest - lowest) * 0.08 || Math.max(2, highest * 0.02);
	const frame = createFrame(
		holder,
		Math.max(0, lowest - space),
		highest + space,
	);
	const { svg, width, bottom, y } = frame;
	const series = { start: first.time, end: last.time + HOUR, points: [] };
	const x = createTimeScale(series, width);

	drawBottomLabels(
		frame,
		getTimeLabels(series, "7d").map(({ time, text }) => ({ x: x(time), text })),
	);
	svg.append(
		createSvg("line", {
			class: "moment",
			x1: x(at),
			x2: x(at),
			y1: TOP - 8,
			y2: bottom,
		}),
	);

	// Each price is an hour's average, so it's drawn in the middle of that hour
	const middle = (time: number) => x(time + HOUR / 2);
	for (const { key, tone } of LINES) {
		drawLine(
			svg,
			points.flatMap((point) => {
				const price = point[key];
				return price === null ? [] : [{ x: middle(point.time), y: y(price) }];
			}),
			tone,
		);
	}
	for (const { time, price, isBuy } of trades) {
		svg.append(createMark(middle(time), y(price), isBuy));
	}

	makeReadable(
		holder,
		svg,
		points.map((point) => ({
			x: middle(point.time),
			title: formatPointDate(point.time, "7d"),
			values: [
				...LINES.map(({ key, name, tone }) => {
					const price = point[key];
					return {
						name,
						text: formatFull(price === null ? null : Math.round(price)),
						tone,
					};
				}),
				...trades
					.filter((trade) => trade.time === point.time)
					.map(({ amount, price, isBuy }) => ({
						text: `${isBuy ? "You bought" : "You sold"} ${formatFull(amount)} at ${formatFull(price)}`,
						tone: "",
					})),
			],
			highlight: [
				createCrosshair(middle(point.time), bottom),
				...LINES.flatMap(({ key, tone }) => {
					const price = point[key];
					return price === null
						? []
						: [createDot(middle(point.time), y(price), tone, 5)];
				}),
			],
		})),
	);
	return "";
}

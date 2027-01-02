// The profit of each week of a test. Point at a bar, or use the arrow keys, to
// read it.

import {
	type KeyboardEvent,
	type PointerEvent,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { formatBrief, formatFull, formatGain, getTone } from "../../client/format.js";

// The space around the bars
const LEFT = 46; // for the scale
const TOP = 10;
const BOTTOM = 28; // for the months
const HEIGHT = 250;

const DAY = 24 * 60 * 60 * 1000;
const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const day = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	timeZone: "UTC",
});

// Round numbers from under the worst week to over the best one, and always 0
function getScale(profits: number[]): number[] {
	const min = Math.min(0, ...profits);
	const max = Math.max(0, ...profits);
	const rough = (max - min || 1) / 4;
	const power = 10 ** Math.floor(Math.log10(rough));
	const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? rough;
	const first = Math.floor(min / step);
	const last = Math.ceil(max / step);
	return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}

// A bar with two round corners, at the end that isn't on the zero line
function getBar(x: number, width: number, zero: number, end: number): string {
	const size = Math.min(3, width / 2, Math.abs(zero - end));
	const round = end < zero ? size : -size; // down for a loss
	return [
		`M${x} ${zero}V${end + round}Q${x} ${end} ${x + size} ${end}`,
		`H${x + width - size}Q${x + width} ${end} ${x + width} ${end + round}V${zero}Z`,
	].join("");
}

interface WeekChartProps {
	label: string;
	weeks: number[];
	from: string; // the first and last day, e.g. "2026-10-03"
	to: string;
}

export function WeekChart({ label, weeks, from, to }: WeekChartProps) {
	const [pointed, setPointed] = useState<number | null>(null);
	const [width, setWidth] = useState(0);
	const svg = useRef<SVGSVGElement>(null);

	// It's drawn at the size that it has on the page, so its text isn't stretched
	useLayoutEffect(() => {
		const element = svg.current;
		if (!element) return;
		const measure = () => setWidth(element.getBoundingClientRect().width);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	const scale = getScale(weeks);
	const min = scale[0] ?? 0;
	const max = scale.at(-1) ?? 0;
	const y = (gold: number) =>
		TOP + ((max - gold) / (max - min)) * (HEIGHT - TOP - BOTTOM);
	const step = Math.max(0, width - LEFT) / weeks.length;
	const gap = step > 12 ? 3 : 1.5;

	const getStart = (week: number) => Date.parse(from) + week * 7 * DAY;
	const getMonth = (week: number) => month.format(getStart(week));

	// The first week of each month, as far as they fit
	const months: { week: number; x: number }[] = [];
	for (const week of weeks.keys()) {
		if (week > 0 && getMonth(week) === getMonth(week - 1)) continue;
		const x = LEFT + week * step;
		const last = months.at(-1);
		if ((!last || x - last.x >= 34) && x + 26 <= width) months.push({ week, x });
	}

	function pointAt(week: number): void {
		setPointed(Math.max(0, Math.min(week, weeks.length - 1)));
	}

	function followPointer(event: PointerEvent<SVGSVGElement>): void {
		const { left } = event.currentTarget.getBoundingClientRect();
		pointAt(Math.floor((event.clientX - left - LEFT) / step));
	}

	function handleKey(event: KeyboardEvent): void {
		const next = {
			ArrowLeft: (pointed ?? weeks.length) - 1,
			ArrowRight: (pointed ?? -1) + 1,
			Home: 0,
			End: weeks.length - 1,
		}[event.key];
		if (next === undefined) return;
		event.preventDefault(); // don't scroll the page
		pointAt(next);
	}

	const profit = weeks[pointed ?? -1];
	let reading = null;
	if (pointed !== null && profit !== undefined) {
		const end = Math.min(getStart(pointed + 1) - DAY, Date.parse(to));
		const dates = `${day.format(getStart(pointed))} to ${day.format(end)}`;
		reading = (
			<>
				{dates}:{" "}
				<b className={getTone(profit)}>{formatGain(profit, formatFull)}</b>
			</>
		);
	}

	return (
		<section className="week-chart">
			<div className="week-chart-top">
				<h2>Profit each week, in gp</h2>
				<p aria-live="polite">{reading ?? "Point at a bar to read it"}</p>
			</div>
			<svg
				ref={svg}
				className="chart"
				height={HEIGHT}
				role="img"
				aria-label={`${label} Use the left and right arrow keys to read it.`}
				tabIndex={0}
				onPointerDown={followPointer} // a finger that hasn't moved yet
				onPointerMove={followPointer}
				onPointerLeave={() => setPointed(null)}
				onKeyDown={handleKey}
				onBlur={() => setPointed(null)}
			>
				{scale.map((gold) => (
					<g key={gold}>
						<line
							className={gold === 0 ? "grid zero" : "grid"}
							x1={LEFT}
							x2={width}
							y1={y(gold)}
							y2={y(gold)}
						/>
						<text y={y(gold) + 4}>
							{gold < 0 ? "−" : ""}
							{formatBrief(Math.abs(gold))}
						</text>
					</g>
				))}
				{step > 0 &&
					weeks.map((profit, week) => (
						<path
							key={week}
							className={`${getTone(profit)} ${week === pointed ? "pointed" : ""}`}
							d={getBar(LEFT + week * step + gap / 2, step - gap, y(0), y(profit))}
						/>
					))}
				{months.map(({ week, x }) => (
					<text key={week} x={x} y={HEIGHT - 6}>
						{getMonth(week)}
					</text>
				))}
			</svg>
		</section>
	);
}

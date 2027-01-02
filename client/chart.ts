// Draws the charts on the item page as SVG: price, margin and volume.
// Each one returns a message instead when there's nothing to draw.

import { formatFull, formatGain, formatShort, getTone } from "./format.js";
import { createElement } from "./page.js";

export type Period = "24h" | "7d" | "30d" | "6m" | "1y";

export interface PricePoint {
	time: number; // milliseconds
	high: number | null; // average buy price, null when nobody bought it then
	low: number | null;
	highVolume: number; // how many were traded at about that price
	lowVolume: number;
	margin: number | null; // null without trades on both sides
}

export interface PriceSeries {
	start: number;
	end: number;
	points: PricePoint[];
}

export const TOP = 68; // room for the tooltip above the chart
const BOTTOM = 32; // room for the dates or prices below it

export function createSvg<K extends keyof SVGElementTagNameMap>(
	tag: K,
	attributes: Record<string, string | number> = {},
	text?: string,
): SVGElementTagNameMap[K] {
	const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
	for (const [name, value] of Object.entries(attributes)) {
		element.setAttribute(name, String(value));
	}
	if (text) element.textContent = text;
	return element;
}

// ---------- Scales ----------

// The size of a step between labels: 1, 2 or 5, then zeros
function getStep(range: number, count: number): number {
	const rough = range / count;
	const power = 10 ** Math.floor(Math.log10(rough));
	const nice = [1, 2, 5, 10].find((n) => n * power >= rough) ?? 10;
	return Math.max(1, nice * power); // everything here is a whole number
}

// Makes labels like 1.25M, with just enough decimals to tell steps apart
function createLabeller(step: number, largest: number) {
	const [unit, letter] =
		largest >= 1e9
			? [1e9, "B"]
			: largest >= 1e6
				? [1e6, "M"]
				: largest >= 1e4
					? [1e3, "K"]
					: [1, ""];
	const decimals = Math.max(0, Math.ceil(-Math.log10(step / unit)));

	return (value: number) => {
		if (value === 0) return "0";
		const text = Math.abs(value / unit).toLocaleString("en-US", {
			minimumFractionDigits: decimals,
			maximumFractionDigits: decimals,
		});
		return (value < 0 ? "−" : "") + text + letter;
	};
}

// An empty chart with grid lines, and the scale on the right.
// `current` is the value right now, if it should be marked.
export function createFrame(
	holder: HTMLElement,
	min: number,
	max: number,
	current: { value: number; tone: string } | null = null,
) {
	const height = holder.clientHeight;
	const bottom = height - BOTTOM;
	const step = getStep(max - min, Math.max(3, (bottom - TOP) / 44));
	const label = createLabeller(step, Math.max(Math.abs(min), Math.abs(max)));

	const ticks: number[] = [];
	for (let t = Math.ceil(min / step) * step; t <= max; t += step) {
		ticks.push(t || 0); // turns -0 into 0
	}

	// The current value isn't a round number, so it can need more decimals
	let tag = "";
	if (current) {
		const { value } = current;
		const detailed = (value < 0 ? "−" : "") + formatShort(Math.abs(value));
		tag = detailed.length > label(value).length ? detailed : label(value);
	}

	const longest = Math.max(
		tag.length,
		...ticks.map((tick) => label(tick).length),
	);
	const width = holder.clientWidth - longest * 8 - 20;
	const y = (value: number) =>
		bottom - ((value - min) / (max - min)) * (bottom - TOP);

	const svg = createSvg("svg", {
		width: holder.clientWidth,
		height,
		"aria-hidden": "true",
	});
	for (const tick of ticks) {
		const at = y(tick);
		svg.append(
			createSvg("line", { class: "grid", x1: 0, x2: width, y1: at, y2: at }),
		);
		// Skip a label that the tag would cover
		if (current && Math.abs(at - y(current.value)) < 20) continue;
		svg.append(createSvg("text", { x: width + 12, y: at + 4 }, label(tick)));
	}

	// A dotted line at the current value, with a tag on the scale
	if (current) {
		const at = y(current.value);
		const mark = createSvg("g", { class: `tag ${current.tone}` });
		mark.append(
			createSvg("line", { x1: 0, x2: width, y1: at, y2: at }),
			createSvg("rect", {
				x: width + 4,
				y: at - 11,
				width: tag.length * 8 + 14,
				height: 22,
				rx: 4,
			}),
			createSvg("text", { x: width + 12, y: at + 4 }, tag),
		);
		svg.append(mark);
	}

	return { svg, width, bottom, y };
}

type Frame = ReturnType<typeof createFrame>;

// ---------- Time ----------

const isDaily = (period: Period) => period === "6m" || period === "1y";

// Over long periods each point covers a whole day, counted in UTC,
// so show just the date
export function formatPointDate(time: number, period: Period): string {
	return new Date(time).toLocaleString(
		undefined,
		isDaily(period)
			? { dateStyle: "medium", timeZone: "UTC" }
			: {
					weekday: "short",
					month: "short",
					day: "numeric",
					hour: "numeric",
					minute: "2-digit",
				},
	);
}

// Labels for each hour, day or month in the series
export function getTimeLabels({ start, end }: PriceSeries, period: Period) {
	const labels: { time: number; text: string }[] = [];
	const date = new Date(start);

	// Move to the first full hour, day or month
	if (period === "24h") date.setMinutes(60, 0, 0);
	else if (isDaily(period)) date.setUTCMonth(date.getUTCMonth() + 1, 1);
	else date.setHours(24, 0, 0, 0);

	while (date.getTime() <= end) {
		let text = date.toLocaleDateString(undefined, {
			month: "short",
			day: "numeric",
		});

		if (isDaily(period)) {
			text =
				date.getUTCMonth() === 0
					? String(date.getUTCFullYear())
					: date.toLocaleDateString(undefined, {
							month: "short",
							timeZone: "UTC",
						});
		} else if (period === "24h" && date.getHours() !== 0) {
			text = date.toLocaleTimeString(undefined, { hour: "numeric" });
		}
		labels.push({ time: date.getTime(), text });

		if (period === "24h") date.setTime(date.getTime() + 60 * 60 * 1000);
		else if (isDaily(period)) date.setUTCMonth(date.getUTCMonth() + 1);
		else date.setDate(date.getDate() + 1);
	}

	return labels;
}

// Writes labels below the chart, skipping some when they wouldn't fit
export function drawBottomLabels(
	{ svg, width, bottom }: Frame,
	labels: { x: number; text: string }[],
): void {
	const every = Math.ceil(labels.length / Math.max(1, width / 72));
	labels.forEach(({ x, text }, i) => {
		if (i % every !== 0 || x < 20 || x > width - 8) return;
		svg.append(
			createSvg("text", { x, y: bottom + 24, "text-anchor": "middle" }, text),
		);
	});
}

// ---------- Reading the chart ----------

// Something you can point at: a moment in time, or a bar
interface Mark {
	x: number;
	title: string; // the date, or the range of prices
	values: { name?: string; text: string; tone: string }[];
	highlight: SVGElement[]; // drawn while it's being read
}

// Shows a tooltip for the mark nearest the pointer, or the one picked with
// the arrow keys. A click or Enter runs `onPick` with it.
export function makeReadable(
	holder: HTMLElement,
	svg: SVGSVGElement,
	marks: Mark[],
	onPick?: (mark: number) => void,
): void {
	// It's drawn again while you press, which would stop a click on it
	const highlight = createSvg("g", { "pointer-events": "none" });
	svg.append(highlight);
	const tooltip = createElement("div", "tooltip");
	tooltip.setAttribute("aria-live", "polite");
	let current: number | null = null;

	function show(index: number | null): void {
		current = index;
		const mark = index === null ? undefined : marks[index];
		highlight.replaceChildren(...(mark?.highlight ?? []));
		tooltip.replaceChildren();
		if (!mark) return;

		for (const { name, text, tone } of mark.values) {
			const line = createElement("p");
			if (name) line.append(createElement("span", `key ${tone}`, name), " ");
			line.append(createElement("b", name ? "" : tone, text));
			tooltip.append(line);
		}
		tooltip.append(createElement("p", "soft", mark.title));

		// Centred on the mark, but never past the edge of the chart
		const furthest = holder.clientWidth - tooltip.offsetWidth;
		const left = mark.x - tooltip.offsetWidth / 2;
		tooltip.style.left = `${Math.max(0, Math.min(left, furthest))}px`;
	}

	// The pointer only has to be near a mark, not exactly on it
	function read(event: MouseEvent): void {
		const pointer = event.clientX - svg.getBoundingClientRect().left;
		let nearest = 0;
		let nearestDistance = Infinity;
		marks.forEach((mark, i) => {
			const distance = Math.abs(mark.x - pointer);
			if (distance < nearestDistance) {
				nearest = i;
				nearestDistance = distance;
			}
		});
		show(nearest);
	}
	svg.addEventListener("pointerdown", read); // a finger that hasn't moved yet
	svg.addEventListener("pointermove", read);
	svg.addEventListener("pointerleave", () => show(null));

	const pick = () => {
		if (current !== null) onPick?.(current);
	};
	if (onPick) {
		svg.addEventListener("click", (event) => {
			read(event); // a finger that tapped it has left again by now
			pick();
		});
	}

	// These replace the ones from the last time this chart was drawn
	const last = marks.length - 1;
	holder.onkeydown = (event) => {
		if (event.key === "Enter") pick();
		const next = {
			ArrowLeft: current === null ? last : Math.max(0, current - 1),
			ArrowRight: current === null ? 0 : Math.min(last, current + 1),
			Home: 0,
			End: last,
		}[event.key];
		if (next === undefined) return;
		event.preventDefault(); // don't scroll the page
		show(next);
	};
	holder.onblur = () => show(null);

	holder.replaceChildren(svg, tooltip);
}

export function createCrosshair(x: number, bottom: number): SVGElement {
	return createSvg("line", {
		class: "crosshair",
		x1: x,
		x2: x,
		y1: TOP - 8,
		y2: bottom,
	});
}

export function createDot(x: number, y: number, tone: string, r = 4): SVGElement {
	return createSvg("circle", { class: `dot ${tone}`, cx: x, cy: y, r });
}

// ---------- Lines ----------

interface Position {
	x: number;
	y: number;
}

const toText = ({ x, y }: Position) => `${x.toFixed(1)},${y.toFixed(1)}`;

// Times without a trade are skipped, joining the trades either side. Lines
// with few trades also get dots, to show where they are.
export function drawLine(svg: SVGSVGElement, line: Position[], tone: string): void {
	svg.append(
		createSvg("polyline", {
			class: `line ${tone}`,
			points: line.map(toText).join(" "),
		}),
	);
	if (line.length <= 20) {
		for (const { x, y } of line) svg.append(createDot(x, y, tone));
	}
}

// A shade under the line that fades towards the bottom
function drawArea(frame: Frame, line: Position[], tone: string): void {
	const first = line[0];
	const last = line.at(-1);
	if (!first || !last) return;

	const fade = createSvg("linearGradient", {
		id: "fade",
		class: tone,
		x2: 0,
		y2: 1,
	});
	fade.append(
		createSvg("stop", { class: "from" }),
		createSvg("stop", { class: "to", offset: 1 }),
	);
	frame.svg.append(
		fade,
		createSvg("polygon", {
			fill: "url(#fade)",
			points: [
				`${first.x},${frame.bottom}`,
				...line.map(toText),
				`${last.x},${frame.bottom}`,
			].join(" "),
		}),
	);
}

export function createTimeScale({ start, end }: PriceSeries, width: number) {
	return (time: number) => ((time - start) / (end - start)) * width;
}

// ---------- The three charts ----------

/**
 * The buy price over time, or the buy and sell price with `showSell`.
 * `current` is the price right now.
 */
export function drawPriceChart(
	holder: HTMLElement,
	series: PriceSeries,
	period: Period,
	options: { showSell: boolean; current: number | null; tone: string },
): string {
	const { showSell, current, tone } = options;
	const lines: { key: "high" | "low"; name: string; tone: string }[] = showSell
		? [
				{ key: "high", name: "Buy", tone: "buy" },
				{ key: "low", name: "Sell", tone: "sell" },
			]
		: [{ key: "high", name: "", tone }];

	const points = series.points.filter((point) =>
		lines.some(({ key }) => point[key] !== null),
	);
	if (points.length === 0) {
		holder.replaceChildren();
		return "Nobody bought this item in this period.";
	}

	// Leave a little space above and below, even if the price never changed
	const prices = points
		.flatMap((point) => lines.map(({ key }) => point[key]))
		.concat(current)
		.filter((price) => price !== null);
	const lowest = Math.min(...prices);
	const highest = Math.max(...prices);
	const space = (highest - lowest) * 0.06 || Math.max(2, highest * 0.02);
	const frame = createFrame(
		holder,
		Math.max(0, lowest - space),
		highest + space,
		current === null ? null : { value: current, tone: showSell ? "buy" : tone },
	);
	const { svg, width, bottom, y } = frame;
	const x = createTimeScale(series, width);

	drawBottomLabels(
		frame,
		getTimeLabels(series, period).map(({ time, text }) => ({
			x: x(time),
			text,
		})),
	);

	for (const { key, tone } of lines) {
		const line = points.flatMap((point) => {
			const price = point[key];
			return price === null ? [] : [{ x: x(point.time), y: y(price) }];
		});
		if (!showSell) drawArea(frame, line, tone);
		drawLine(svg, line, tone);

		const last = line.at(-1);
		if (last) {
			svg.append(
				createSvg("circle", {
					class: `ring ${tone}`,
					cx: last.x,
					cy: last.y,
					r: 10,
				}),
				createDot(last.x, last.y, tone),
			);
		}
	}

	makeReadable(
		holder,
		svg,
		points.map((point) => ({
			x: x(point.time),
			title: formatPointDate(point.time, period),
			values: lines.map(({ key, name, tone }) => ({
				name,
				text: formatFull(point[key]),
				tone: showSell ? tone : "",
			})),
			highlight: [
				createCrosshair(x(point.time), bottom),
				...lines.flatMap(({ key, tone }) => {
					const price = point[key];
					return price === null
						? []
						: [createDot(x(point.time), y(price), tone, 5)];
				}),
			],
		})),
	);
	return "";
}

/** The margin after tax over time: green above zero, red below. */
export function drawMarginChart(
	holder: HTMLElement,
	series: PriceSeries,
	period: Period,
	current: number | null,
): string {
	const points = series.points.flatMap(({ time, margin }) =>
		margin === null ? [] : [{ time, margin }],
	);
	if (points.length === 0) {
		holder.replaceChildren();
		return "There's no margin to show for this period.";
	}

	// Zero is always in view
	const margins = points.map(({ margin }) => margin).concat(current ?? 0, 0);
	const lowest = Math.min(...margins);
	const highest = Math.max(...margins);
	const space = (highest - lowest) * 0.06 || 2;
	const frame = createFrame(
		holder,
		lowest - space,
		highest + space,
		current === null ? null : { value: current, tone: getTone(current) },
	);
	const { svg, width, bottom, y } = frame;
	const x = createTimeScale(series, width);

	drawBottomLabels(
		frame,
		getTimeLabels(series, period).map(({ time, text }) => ({
			x: x(time),
			text,
		})),
	);

	// The same line twice: one copy is cut off below zero, the other above
	const line = points.map(({ time, margin }) => ({ x: x(time), y: y(margin) }));
	const zero = y(0);
	const halves = [
		{ tone: "up", y: 0, height: zero },
		{ tone: "down", y: zero, height: bottom - zero },
	];
	for (const { tone, ...area } of halves) {
		const cut = createSvg("clipPath", { id: `cut-${tone}` });
		cut.append(createSvg("rect", { x: 0, width: width + 2, ...area }));
		const half = createSvg("g", { "clip-path": `url(#cut-${tone})` });
		half.append(
			createSvg("polyline", {
				class: `line ${tone}`,
				points: line.map(toText).join(" "),
			}),
		);
		svg.append(cut, half);
	}
	if (line.length <= 20) {
		points.forEach(({ time, margin }) => {
			svg.append(createDot(x(time), y(margin), getTone(margin)));
		});
	}

	makeReadable(
		holder,
		svg,
		points.map(({ time, margin }) => ({
			x: x(time),
			title: formatPointDate(time, period),
			values: [
				{ text: formatGain(margin, formatFull), tone: getTone(margin) },
			],
			highlight: [
				createCrosshair(x(time), bottom),
				createDot(x(time), y(margin), getTone(margin), 5),
			],
		})),
	);
	return "";
}

// A bar with rounded corners at the top
function createBar(
	tone: string,
	x: number,
	width: number,
	top: number,
	bottom: number,
	isRounded: boolean,
): SVGElement {
	const r = isRounded ? Math.min(3, width / 2, bottom - top) : 0;
	return createSvg("path", {
		class: `bar ${tone}`,
		d: `M${x},${bottom}V${top + r}q0,${-r} ${r},${-r}H${x + width - r}q${r},0 ${r},${r}V${bottom}z`,
	});
}

/** How many were traded at each price, with buys and sells stacked. */
export function drawVolumeChart(
	holder: HTMLElement,
	series: PriceSeries,
): string {
	const trades = series.points
		.flatMap((point) => [
			{ side: "buy" as const, price: point.high, volume: point.highVolume },
			{ side: "sell" as const, price: point.low, volume: point.lowVolume },
		])
		.flatMap(({ side, price, volume }) =>
			price === null || volume === 0 ? [] : [{ side, price, volume }],
		)
		.sort((a, b) => a.price - b.price);
	const total = trades.reduce((sum, trade) => sum + trade.volume, 0);
	if (total === 0) {
		holder.replaceChildren();
		return "Nobody traded this item in this period.";
	}

	// A few odd prices would squash every other bar together, so the cheapest
	// and dearest 1% of trades are counted in the first and last bar
	const priceAt = (share: number) => {
		let count = 0;
		const found = trades.find((trade) => {
			count += trade.volume;
			return count >= total * share;
		});
		return found?.price ?? 0;
	};
	const from = priceAt(0.01);
	const to = priceAt(0.99);
	const step = getStep(Math.max(1, to - from), 30);
	const first = Math.floor(from / step);
	const count = Math.floor(to / step) - first + 1;

	const bars = Array.from({ length: count }, (_, i) => ({
		from: (first + i) * step,
		buy: 0,
		sell: 0,
		hasOutside: false, // also counts prices past the end of the chart
	}));
	for (const { side, price, volume } of trades) {
		const at = Math.floor(price / step) - first;
		const bar = bars[Math.max(0, Math.min(at, count - 1))];
		if (!bar) continue;
		bar[side] += volume;
		if (at < 0 || at >= count) bar.hasOutside = true;
	}

	const highest = Math.max(...bars.map((bar) => bar.buy + bar.sell));
	const frame = createFrame(holder, 0, highest * 1.05);
	const { svg, width, bottom, y } = frame;
	const slot = width / count;
	const thickness = Math.min(24, Math.max(1, slot - 2));
	const label = createLabeller(step, to);

	drawBottomLabels(
		frame,
		bars.map((bar, i) => ({ x: (i + 0.5) * slot, text: label(bar.from) })),
	);

	bars.forEach((bar, i) => {
		const left = (i + 0.5) * slot - thickness / 2;
		const middle = y(bar.buy);
		if (bar.buy > 0) {
			svg.append(
				createBar("buy", left, thickness, middle, bottom, bar.sell === 0),
			);
		}
		if (bar.sell > 0) {
			// A small gap keeps the two parts apart
			const gap = bar.buy > 0 ? 2 : 0;
			const top = Math.min(y(bar.buy + bar.sell), middle - gap - 1);
			svg.append(
				createBar("sell", left, thickness, top, middle - gap, true),
			);
		}
	});

	const describe = (bar: (typeof bars)[number], i: number) => {
		const last = bar.from + step - 1;
		if (bar.hasOutside && count > 1) {
			return i === 0
				? `${formatFull(last)} gp or less`
				: `${formatFull(bar.from)} gp or more`;
		}
		return step === 1
			? `${formatFull(bar.from)} gp`
			: `${formatFull(bar.from)} to ${formatFull(last)} gp`;
	};

	makeReadable(
		holder,
		svg,
		bars.map((bar, i) => ({
			x: (i + 0.5) * slot,
			title: describe(bar, i),
			values: [
				{ name: "Buy", text: formatFull(bar.buy), tone: "buy" },
				{ name: "Sell", text: formatFull(bar.sell), tone: "sell" },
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
	);
	return "";
}

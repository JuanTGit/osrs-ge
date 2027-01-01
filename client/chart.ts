// Draws the price chart as SVG: one line for buy prices, one for sell prices.

export interface PricePoint {
	time: number; // milliseconds
	high: number | null; // null when nobody bought it at that time
	low: number | null;
}

export interface PriceSeries {
	start: number;
	end: number;
	points: PricePoint[];
}

export type Period = "24h" | "7d" | "30d" | "6m" | "1y";

const LINES = ["high", "low"] as const;
const HEIGHT = 220;
const MARGIN = { top: 10, right: 12, bottom: 28 };

const AXIS_DATES: Record<Period, Intl.DateTimeFormatOptions> = {
	"24h": { hour: "numeric", minute: "2-digit" },
	"7d": { month: "short", day: "numeric" },
	"30d": { month: "short", day: "numeric" },
	"6m": { month: "short", day: "numeric", timeZone: "UTC" },
	"1y": { month: "short", year: "numeric", timeZone: "UTC" },
};

// Over long periods each point covers a whole day, counted in UTC,
// so show just the date
export function formatPointDate(time: number, period: Period): string {
	const isDaily = period === "6m" || period === "1y";
	return new Date(time).toLocaleString(
		undefined,
		isDaily
			? { dateStyle: "medium", timeZone: "UTC" }
			: { dateStyle: "medium", timeStyle: "short" },
	);
}

function createSvg<K extends keyof SVGElementTagNameMap>(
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

// Round steps (1, 2 or 5, then zeros) so the price axis is easy to read
function getTicks(min: number, max: number): { ticks: number[]; step: number } {
	const rough = (max - min) / 6;
	const power = 10 ** Math.floor(Math.log10(rough));
	const nice = [1, 2, 5, 10].find((n) => n * power >= rough) ?? 10;
	const step = Math.max(1, nice * power); // prices are whole gp

	const ticks: number[] = [];
	for (let t = Math.ceil(min / step) * step; t <= max; t += step) {
		ticks.push(t);
	}
	return { ticks, step };
}

// 1,250,000 -> "1.25M", with just enough decimals to tell the ticks apart
function formatAxisPrice(price: number, step: number, max: number): string {
	const [unit, letter] =
		max >= 1e9
			? [1e9, "B"]
			: max >= 1e6
				? [1e6, "M"]
				: max >= 1e4
					? [1e3, "K"]
					: [1, ""];
	const decimals = Math.max(0, Math.ceil(-Math.log10(step / unit)));
	return (
		(price / unit).toLocaleString(undefined, {
			minimumFractionDigits: decimals,
			maximumFractionDigits: decimals,
		}) + letter
	);
}

/**
 * Draws the chart into `holder` and returns a function that highlights
 * one point (or none, with null).
 */
export function drawChart(
	holder: HTMLElement,
	series: PriceSeries,
	period: Period,
	onHover: (index: number | null) => void,
): (index: number | null) => void {
	const { points, start, end } = series;
	const prices = points
		.flatMap((point) => [point.high, point.low])
		.filter((price) => price !== null);

	// Leave a little space above and below, even if the price never changed
	const lowest = Math.min(...prices);
	const highest = Math.max(...prices);
	const space = (highest - lowest) * 0.06 || Math.max(2, highest * 0.02);
	const min = Math.max(0, lowest - space);
	const max = highest + space;

	const { ticks, step } = getTicks(min, max);
	const labels = ticks.map((tick) => formatAxisPrice(tick, step, max));
	const left = Math.max(...labels.map((label) => label.length)) * 8 + 10;

	const width = holder.clientWidth;
	const right = width - MARGIN.right;
	const bottom = HEIGHT - MARGIN.bottom;
	const x = (time: number) =>
		left + ((time - start) / (end - start)) * (right - left);
	const y = (price: number) =>
		bottom - ((price - min) / (max - min)) * (bottom - MARGIN.top);

	const svg = createSvg("svg", { width, height: HEIGHT, "aria-hidden": "true" });

	// Price axis
	ticks.forEach((tick, i) => {
		const at = y(tick);
		svg.append(
			createSvg("line", { class: "grid", x1: left, x2: right, y1: at, y2: at }),
			createSvg(
				"text",
				{ x: left - 8, y: at + 4, "text-anchor": "end" },
				labels[i],
			),
		);
	});

	// Time axis: start, middle and end
	const dates: [number, string][] = [
		[start, "start"],
		[(start + end) / 2, "middle"],
		[end, "end"],
	];
	for (const [time, anchor] of dates) {
		svg.append(
			createSvg(
				"text",
				{ x: x(time), y: HEIGHT - 6, "text-anchor": anchor },
				new Date(time).toLocaleString(undefined, AXIS_DATES[period]),
			),
		);
	}

	// Price lines. Times without a trade are skipped, joining the trades
	// either side; items with few trades also get dots to show where they are.
	for (const line of LINES) {
		const traded = points.flatMap((point) => {
			const price = point[line];
			return price === null ? [] : [{ x: x(point.time), y: y(price) }];
		});
		const path = traded.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
		svg.append(
			createSvg("polyline", { class: `line ${line}`, points: path.join(" ") }),
		);
		if (traded.length <= 20) {
			for (const p of traded) {
				svg.append(
					createSvg("circle", { class: `dot ${line}`, cx: p.x, cy: p.y, r: 4 }),
				);
			}
		}
	}

	// Highlight for the point being looked at
	const marker = createSvg("g");
	svg.append(marker);

	function highlight(index: number | null): void {
		const point = index === null ? undefined : points[index];
		if (!point) {
			marker.replaceChildren();
			return;
		}
		const at = x(point.time);
		marker.replaceChildren(
			createSvg("line", {
				class: "crosshair",
				x1: at,
				x2: at,
				y1: MARGIN.top,
				y2: bottom,
			}),
			...LINES.flatMap((line) => {
				const price = point[line];
				if (price === null) return [];
				return [
					createSvg("circle", {
						class: `dot ${line}`,
						cx: at,
						cy: y(price),
						r: 5,
					}),
				];
			}),
		);
	}

	// The pointer only has to be near a time, not exactly on a line
	svg.addEventListener("pointermove", (event) => {
		const pointer = event.clientX - svg.getBoundingClientRect().left;
		let nearest = 0;
		let nearestDistance = Infinity;
		points.forEach((point, i) => {
			const distance = Math.abs(x(point.time) - pointer);
			if (distance < nearestDistance) {
				nearest = i;
				nearestDistance = distance;
			}
		});
		onHover(nearest);
	});
	svg.addEventListener("pointerleave", () => onHover(null));

	holder.replaceChildren(svg);
	return highlight;
}

// What buyers paid and sellers got for an item, with your two offers marked. Point
// at it, or use the arrow keys, to read both prices.

import {
	type KeyboardEvent,
	type PointerEvent,
	type ReactNode,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import {
	createTimeScale,
	formatPointDate,
	type Period,
	type PriceSeries,
} from "../../client/chart.js";
import { formatBrief, formatFull } from "../../client/format.js";
import { type Chart, type ItemSeries, PERIODS } from "./useItem.js";

type Side = "high" | "low";

const LINES: { side: Side; name: string; tone: string }[] = [
	{ side: "high", name: "Buyers pay", tone: "buyers" },
	{ side: "low", name: "Sellers get", tone: "sellers" },
];

interface Point {
	time: number;
	high: number | null; // what buyers paid, null when nobody did
	low: number | null; // what sellers got
}

interface Offer {
	buyAt: number;
	sellAt: number;
}

// ---------- The points ----------

const HOUR = 60 * 60 * 1000;

// Every few minutes, or even every hour, prices jump around too much to read. So
// these periods show the average of more time. The other ones have fewer points.
const STEPS: Partial<Record<Period, number>> = { "24h": HOUR, "7d": 4 * HOUR };

// What these cost on average, counting each trade once
function getAverage(trades: [price: number | null, volume: number][]) {
	let gold = 0;
	let traded = 0;
	for (const [price, volume] of trades) {
		if (price === null) continue;
		gold += price * volume;
		traded += volume;
	}
	return traded > 0 ? Math.round(gold / traded) : null;
}

function getPoints({ start, points, period }: ItemSeries): Point[] {
	const step = STEPS[period];
	if (!step) return points;

	const steps = Map.groupBy(
		points,
		({ time }) => start + Math.floor((time - start) / step) * step,
	);
	return [...steps].map(([time, parts]) => ({
		time,
		high: getAverage(parts.map(({ high, highVolume }) => [high, highVolume])),
		low: getAverage(parts.map(({ low, lowVolume }) => [low, lowVolume])),
	}));
}

// ---------- The chart ----------

interface PriceChartProps {
	name: string;
	chart: Chart;
	offer: Offer | null;
	now?: { high: number | null; low: number | null }; // or else the newest ones
	canHide?: boolean; // whether you can leave out a line
	children?: ReactNode; // the buttons next to the names of its lines
}

export function PriceChart({
	name,
	chart,
	offer,
	now,
	canHide = false,
	children,
}: PriceChartProps) {
	const { series, isOld, problem, retry } = chart;
	const [hidden, setHidden] = useState<Side | null>(null);
	const [pointed, setPointed] = useState<number | null>(null);
	const [width, setWidth] = useState(0);
	const [height, setHeight] = useState(0);
	const svg = useRef<SVGSVGElement>(null);

	// It's drawn at the size that it has on the page, so its text isn't stretched
	useLayoutEffect(() => {
		const element = svg.current;
		if (!element) return;
		const measure = () => {
			const box = element.getBoundingClientRect();
			setWidth(box.width);
			setHeight(box.height);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	const lines = LINES.filter(({ side }) => side !== hidden);
	const points = (series ? getPoints(series) : []).filter((point) =>
		lines.some(({ side }) => point[side] !== null),
	);
	const point = points[pointed ?? -1];
	const isEmpty = series !== null && points.length === 0 && !offer;

	function read(side: Side): number | null {
		if (point) return point[side];
		if (now) return now[side];
		return points.findLast((point) => point[side] !== null)?.[side] ?? null;
	}

	function pointAt(index: number): void {
		setPointed(Math.max(0, Math.min(index, points.length - 1)));
	}

	function followPointer(event: PointerEvent<SVGSVGElement>): void {
		if (!series) return;
		const { left } = event.currentTarget.getBoundingClientRect();
		const x = getTimeScale(series, width, offer);
		const distances = points.map(({ time }) =>
			Math.abs(left + x(time) - event.clientX),
		);
		pointAt(distances.indexOf(Math.min(...distances)));
	}

	function handleKey(event: KeyboardEvent): void {
		const next = {
			ArrowLeft: (pointed ?? points.length) - 1,
			ArrowRight: (pointed ?? -1) + 1,
			Home: 0,
			End: points.length - 1,
		}[event.key];
		if (next === undefined) return;
		event.preventDefault(); // don't scroll the page
		pointAt(next);
	}

	function describePoint(): string {
		if (!series || !point) return "";
		const date = formatPointDate(point.time, series.period);
		const prices = lines.map(
			({ side, name }) => `${name} ${formatFull(point[side])}`,
		);
		return `${date}: ${prices.join(", ")}`;
	}

	const about = `What buyers paid and sellers got for ${name}`;
	const time = series ? ` over ${PERIODS[series.period]}` : "";
	const verb = { high: "sold", low: "bought" };
	return (
		<div className="price-chart">
			<div className="chart-top">
				{LINES.map(({ side, name, tone }) => {
					const price = <b>{formatFull(read(side))}</b>;
					return canHide ? (
						<button
							key={side}
							type="button"
							className={`key ${tone}`}
							aria-pressed={side !== hidden}
							title={side === hidden ? "Show this line" : "Hide this line"}
							onClick={() => setHidden(side === hidden ? null : side)}
						>
							{name} {price}
						</button>
					) : (
						<span key={side} className={`key ${tone}`}>
							{name} {price}
						</span>
					);
				})}
				{children}
			</div>
			<p className="unseen" aria-live="polite">
				{describePoint()}
			</p>
			<div className={`chart-box ${series && isOld ? "loading" : ""}`}>
				<svg
					ref={svg}
					role="img"
					aria-label={`${about}${time}. Use the left and right arrow keys to read it.`}
					tabIndex={0}
					onPointerDown={followPointer} // a finger that hasn't moved yet
					onPointerMove={followPointer}
					onPointerLeave={() => setPointed(null)}
					onKeyDown={handleKey}
					onBlur={() => setPointed(null)}
				>
					{series && !isEmpty && width > 0 && (
						<Drawing
							series={series}
							points={points}
							lines={lines}
							offer={offer}
							time={point?.time}
							width={width}
							height={height}
						/>
					)}
				</svg>
				{isEmpty && (
					<p className="chart-note">
						Nobody {hidden ? verb[hidden] : "traded"} this item in this period.
					</p>
				)}
				{problem !== null && !series && (
					<div className="chart-note" role="alert">
						Couldn't load the chart. {problem}
						<button type="button" className="more" onClick={retry}>
							Try again
						</button>
					</div>
				)}
			</div>
		</div>
	);
}

// ---------- The drawing ----------

// The space around the lines
const LEFT = 50; // for the scale
const RIGHT = 76; // for the names of your offers
const TOP = 12;
const BOTTOM = 32; // for the dates

const getRight = (width: number, offer: Offer | null) =>
	offer ? width - RIGHT : width - 1;

function getTimeScale(
	series: PriceSeries,
	width: number,
	offer: Offer | null,
): (time: number) => number {
	const scale = createTimeScale(series, getRight(width, offer) - LEFT);
	return (time) => LEFT + scale(time);
}

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const hour = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	hour: "numeric",
});

// The dates at both ends. Each point of the longest periods is a whole day, in UTC.
function formatEnd(time: number, period: Period): string {
	if (period === "24h") return hour.format(time);
	if (period === "7d" || period === "30d") return day.format(time);
	return formatPointDate(time, period);
}

interface DrawingProps {
	series: ItemSeries;
	points: Point[];
	lines: typeof LINES;
	offer: Offer | null;
	time: number | undefined; // the one you're pointing at
	width: number;
	height: number;
}

function Drawing({
	series,
	points,
	lines,
	offer,
	time,
	width,
	height,
}: DrawingProps) {
	const right = getRight(width, offer);
	const bottom = height - BOTTOM;
	const dates = height - 6;

	const prices = points
		.flatMap((point) => lines.map(({ side }) => point[side]))
		.concat(offer ? [offer.buyAt, offer.sellAt] : [])
		.filter((price) => price !== null);
	const lowest = Math.min(...prices);
	const highest = Math.max(...prices);
	// From top to bottom is at least 2% of the price. With less, one that hardly moved
	// looks wild, and the labels are all the same.
	const missing = highest * 0.02 - (highest - lowest);
	const space = Math.max(0, Math.ceil(missing / 2));
	const min = lowest - space;
	const max = highest + space;

	const x = getTimeScale(series, width, offer);
	const y = (price: number) =>
		TOP + ((max - price) / (max - min)) * (bottom - TOP);

	// Times without a trade are skipped, joining the trades either side
	const trace = (side: Side) =>
		points.flatMap(({ time, [side]: price }) =>
			price === null ? [] : [`${x(time).toFixed(1)},${y(price).toFixed(1)}`],
		);

	const across = (y: number) => ({ x1: LEFT, x2: right, y1: y, y2: y });

	return (
		<>
			{[...new Set([max, Math.round((max + min) / 2), min])].map((price) => (
				<g key={price}>
					<line className="grid" {...across(y(price))} />
					<text y={y(price) + 4}>{formatBrief(price)}</text>
				</g>
			))}
			{lines.length === 2 && (
				<polygon
					className="gap"
					points={[...trace("high"), ...trace("low").toReversed()].join(" ")}
				/>
			)}
			{offer && <line className="offer" {...across(y(offer.sellAt))} />}
			{offer && <line className="offer" {...across(y(offer.buyAt))} />}
			{lines.map(({ side, tone }) => (
				<PriceLine key={side} tone={tone} points={trace(side)} />
			))}
			{offer && (
				<OfferNames
					{...offer}
					x={right + 8}
					sellY={y(offer.sellAt)}
					buyY={y(offer.buyAt)}
				/>
			)}

			{time === undefined ? (
				<>
					<text x={LEFT} y={dates}>
						{formatEnd(series.start, series.period)}
					</text>
					<text x={right} y={dates} textAnchor="end">
						{formatEnd(series.end, series.period)}
					</text>
				</>
			) : (
				<>
					<line
						className="pointer"
						x1={x(time)}
						x2={x(time)}
						y1={TOP - 4}
						y2={bottom + 8}
					/>
					<text
						x={Math.max(66, Math.min(x(time), width - 66))}
						y={dates}
						textAnchor="middle"
					>
						{formatPointDate(time, series.period)}
					</text>
				</>
			)}
		</>
	);
}

interface OfferNamesProps extends Offer {
	x: number;
	sellY: number;
	buyY: number;
}

// Next to their lines, but never over each other when their prices are close
function OfferNames({ sellAt, buyAt, x, sellY, buyY }: OfferNamesProps) {
	const push = Math.max(0, 15 - (buyY - sellY)) / 2;
	return (
		<>
			<text className="offer" x={x} y={sellY + 4 - push}>
				Sell {formatBrief(sellAt)}
			</text>
			<text className="offer" x={x} y={buyY + 4 + push}>
				Buy {formatBrief(buyAt)}
			</text>
		</>
	);
}

// Lines with few trades also get dots, to show where they are
function PriceLine({ tone, points }: { tone: string; points: string[] }) {
	return (
		<g className={tone}>
			<polyline points={points.join(" ")} />
			{points.length <= 20 &&
				points.map((point) => {
					const [x, y] = point.split(",");
					return <circle key={point} cx={x} cy={y} r="4" />;
				})}
		</g>
	);
}

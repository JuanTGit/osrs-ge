// What buyers paid and sellers got for an item over the last 7 days, with your two
// offers marked. Point at it, or use the arrow keys, to read both prices.

import {
	type KeyboardEvent,
	type PointerEvent,
	useEffect,
	useState,
} from "react";
import {
	createTimeScale,
	formatPointDate,
	type PriceSeries,
} from "../../client/chart.js";
import { formatBrief, formatFull } from "../../client/format.js";
import { api, errorText } from "../../client/page.js";

// Where everything goes in the drawing. It's as wide as the panel, so its text
// isn't stretched.
const WIDTH = 332;
const HEIGHT = 200;
const LEFT = 50; // the scale goes before it
const RIGHT = 256; // your offers are named after it
const TOP = 12;
const BOTTOM = 168;

const HOUR = 60 * 60 * 1000;
const STEP = 4 * HOUR;

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

interface Point {
	time: number;
	high: number | null; // what buyers paid, null when nobody did
	low: number | null; // what sellers got
}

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

// Single hours jump around too much to read when an item isn't traded often, so
// this averages every 4 hours
function summarize({ start, points }: PriceSeries): Point[] {
	const steps = Map.groupBy(
		points,
		({ time }) => start + Math.floor((time - start) / STEP) * STEP,
	);
	return [...steps].map(([time, hours]) => ({
		time,
		high: getAverage(hours.map(({ high, highVolume }) => [high, highVolume])),
		low: getAverage(hours.map(({ low, lowVolume }) => [low, lowVolume])),
	}));
}

interface PriceChartProps {
	name: string;
	buyAt: number;
	sellAt: number;
	at: number; // when the prices on the page were fetched
}

export function PriceChart({ name, buyAt, sellAt, at }: PriceChartProps) {
	const [series, setSeries] = useState<PriceSeries | null>(null);
	const [problem, setProblem] = useState("");
	const [tries, setTries] = useState(1);
	const [pointed, setPointed] = useState<number | null>(null);
	const hour = Math.floor(at / HOUR); // there's a new price to draw every hour

	useEffect(() => {
		const controller = new AbortController();
		const { signal } = controller;
		const path = `/items/${encodeURIComponent(name)}/chart?period=7d`;
		api<PriceSeries>(path, { signal })
			.then(setSeries)
			.catch((error) => {
				if (!signal.aborted) setProblem(errorText(error));
			});
		return () => controller.abort();
	}, [name, hour, tries]);

	const points = series ? summarize(series) : [];
	const point = points[pointed ?? -1];

	// The newest price, unless you're pointing at another time
	const read = (side: "high" | "low") =>
		(point ?? points.findLast((point) => point[side] !== null))?.[side] ?? null;

	function pointAt(index: number): void {
		setPointed(Math.max(0, Math.min(index, points.length - 1)));
	}

	function followPointer(event: PointerEvent<SVGSVGElement>): void {
		if (!series) return;
		const { left, width } = event.currentTarget.getBoundingClientRect();
		const pointer = ((event.clientX - left) / width) * WIDTH - LEFT;
		const x = createTimeScale(series, RIGHT - LEFT);
		const distances = points.map(({ time }) => Math.abs(x(time) - pointer));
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

	return (
		<div className="price-chart">
			<p aria-live="polite">
				<span className="buyers">
					Buyers pay <b>{formatFull(read("high"))}</b>
				</span>
				<span className="sellers">
					Sellers get <b>{formatFull(read("low"))}</b>
				</span>
				{point && (
					<span className="unseen">{formatPointDate(point.time, "7d")}</span>
				)}
			</p>
			<svg
				viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
				role="img"
				aria-label={`What buyers paid and sellers got for ${name} over the last 7 days. Use the left and right arrow keys to read it.`}
				tabIndex={0}
				onPointerDown={followPointer} // a finger that hasn't moved yet
				onPointerMove={followPointer}
				onPointerLeave={() => setPointed(null)}
				onKeyDown={handleKey}
				onBlur={() => setPointed(null)}
			>
				{series && (
					<Drawing
						series={series}
						points={points}
						buyAt={buyAt}
						sellAt={sellAt}
						time={point?.time}
					/>
				)}
			</svg>
			{problem && !series && (
				<div className="chart-problem" role="alert">
					Couldn't load the chart. {problem}
					<button
						type="button"
						className="more"
						onClick={() => {
							setProblem("");
							setTries(tries + 1);
						}}
					>
						Try again
					</button>
				</div>
			)}
		</div>
	);
}

interface DrawingProps {
	series: PriceSeries;
	points: Point[];
	buyAt: number;
	sellAt: number;
	time: number | undefined; // the one you're pointing at
}

function Drawing({ series, points, buyAt, sellAt, time }: DrawingProps) {
	const prices = points
		.flatMap(({ high, low }) => [high, low])
		.concat(buyAt, sellAt)
		.filter((price) => price !== null);
	const min = Math.min(...prices);
	const max = Math.max(...prices);

	const scale = createTimeScale(series, RIGHT - LEFT);
	const x = (time: number) => LEFT + scale(time);
	const y = (price: number) =>
		TOP + ((max - price) / (max - min || 1)) * (BOTTOM - TOP);

	// Times without a trade are skipped, joining the trades either side
	const trace = (side: "high" | "low") =>
		points.flatMap(({ time, [side]: price }) =>
			price === null ? [] : [`${x(time).toFixed(1)},${y(price).toFixed(1)}`],
		);
	const high = trace("high");
	const low = trace("low");

	// Keeps the names of your offers apart when their prices are close
	const sellY = y(sellAt);
	const buyY = y(buyAt);
	const push = Math.max(0, 15 - (buyY - sellY)) / 2;

	return (
		<>
			{[max, (max + min) / 2, min].map((price) => (
				<g key={price}>
					<line className="grid" x1={LEFT} x2={RIGHT} y1={y(price)} y2={y(price)} />
					<text y={y(price) + 4}>{formatBrief(price)}</text>
				</g>
			))}
			<polygon className="gap" points={[...high, ...low.toReversed()].join(" ")} />
			<line className="offer" x1={LEFT} x2={RIGHT} y1={sellY} y2={sellY} />
			<line className="offer" x1={LEFT} x2={RIGHT} y1={buyY} y2={buyY} />
			<polyline className="buyers" points={high.join(" ")} />
			<polyline className="sellers" points={low.join(" ")} />
			<text className="offer" x={RIGHT + 8} y={sellY + 4 - push}>
				Sell {formatBrief(sellAt)}
			</text>
			<text className="offer" x={RIGHT + 8} y={buyY + 4 + push}>
				Buy {formatBrief(buyAt)}
			</text>

			{time === undefined ? (
				<>
					<text x={LEFT} y={HEIGHT - 6}>
						{day.format(series.start)}
					</text>
					<text x={RIGHT} y={HEIGHT - 6} textAnchor="end">
						{day.format(series.end)}
					</text>
				</>
			) : (
				<>
					<line className="pointer" x1={x(time)} x2={x(time)} y1={8} y2={176} />
					<text x={Math.max(58, x(time))} y={HEIGHT - 6} textAnchor="middle">
						{formatPointDate(time, "7d")}
					</text>
				</>
			)}
		</>
	);
}

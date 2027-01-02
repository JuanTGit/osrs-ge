// The charts on the item page: its price, what you'd keep, and how many were traded
// at each price.

import {
	type ReactNode,
	useCallback,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import {
	drawMarginChart,
	drawVolumeChart,
	formatPointDate,
	type Period,
	type PricePoint,
} from "../../shared/chart.js";
import {
	formatAgo,
	formatFull,
	formatGain,
	formatPercent,
	formatShort,
} from "../../shared/format.js";
import { type Choice, Choices } from "./Choices.js";
import { PriceChart } from "./PriceChart.js";
import {
	type Chart,
	type ItemDetails,
	type ItemSeries,
	PERIODS,
	useSeries,
} from "./useItem.js";

const PERIOD_CHOICES = Object.entries(PERIODS).map(([value, label]) => ({
	value,
	label,
})) as Choice<Period>[];

// Each chart has its own period. A week says little about an item that's rarely
// traded, so that one starts with 30 days.
function useChart(item: ItemDetails, title: string) {
	const [picked, setPicked] = useState<Period | null>(null);
	const period = picked ?? (item.volume >= 50 ? "7d" : "30d");
	const chart = useSeries(item.name, period);
	const periods = (
		<Choices
			title={title}
			choices={PERIOD_CHOICES}
			picked={period}
			onPick={setPicked}
		/>
	);
	return { chart, periods };
}

// ---------- The price ----------

// How much more buyers pay now than at the start of the period
function getChange(item: ItemDetails, { period, points }: ItemSeries) {
	// The same numbers as in the lists
	if (period === "24h") return { gp: item.change, percent: item.changePercent };

	const before = points.find(({ high }) => high !== null)?.high;
	if (item.high === null || !before) return { gp: null, percent: null };
	const gp = item.high - before;
	return { gp, percent: (gp / before) * 100 };
}

function describeChange(item: ItemDetails, series: ItemSeries): string {
	const { gp, percent } = getChange(item, series);
	const before = `${PERIODS[series.period]} ago`;
	if (gp === null) return "";
	if (gp === 0) return `Buyers pay the same as ${before}.`;
	return `Buyers pay ${formatFull(Math.abs(gp))} gp ${
		gp > 0 ? "more" : "less"
	} than ${before} (${formatPercent(percent)}).`;
}

const describeLastTrade = ({ lastTraded }: ItemDetails) =>
	lastTraded === null
		? "Nobody has traded it recently."
		: `Last traded ${formatAgo(lastTraded)}.`;

interface PastPricesProps {
	item: ItemDetails;
	offer: { buyAt: number; sellAt: number } | null;
}

export function PastPrices({ item, offer }: PastPricesProps) {
	const { chart, periods } = useChart(item, "Chart period");
	const [isTable, setIsTable] = useState(false);
	const { series, isOld, problem } = chart;
	const isEmpty = series ? series.points.length === 0 : problem !== null;

	return (
		<section aria-label="Past prices">
			<PriceChart name={item.name} chart={chart} offer={offer} now={item} canHide>
				{periods}
			</PriceChart>
			<div className="chart-bottom">
				<p>
					{series && describeChange(item, series)} {describeLastTrade(item)}
				</p>
				{!isEmpty && (
					<button
						type="button"
						className="more"
						aria-expanded={isTable}
						onClick={() => setIsTable(!isTable)}
					>
						{isTable ? "Hide the table" : "Show as a table"}
					</button>
				)}
			</div>
			{isTable && series && !isEmpty && (
				<div className={isOld ? "loading" : ""}>
					<PriceTable series={series} />
				</div>
			)}
		</section>
	);
}

// Every point of the chart, with the newest one first
function PriceTable({ series }: { series: ItemSeries }) {
	return (
		<div className="prices" tabIndex={0} role="region" aria-label="Past prices">
			<table>
				<thead>
					<tr>
						<th scope="col">Date</th>
						<th scope="col">Buy price</th>
						<th scope="col">Sell price</th>
						<th scope="col">Margin</th>
						<th scope="col">Volume</th>
					</tr>
				</thead>
				<tbody>
					{series.points
						.toReversed()
						.map(({ time, high, low, margin, highVolume, lowVolume }) => (
							<tr key={time}>
								<th scope="row">{formatPointDate(time, series.period)}</th>
								<td>{formatFull(high)}</td>
								<td>{formatFull(low)}</td>
								<td>{formatGain(margin, formatFull)}</td>
								<td>{formatFull(highVolume + lowVolume)}</td>
							</tr>
						))}
				</tbody>
			</table>
		</div>
	);
}

// ---------- The margin, and the volume by price ----------

interface DrawnChartProps {
	title: string; // for screen readers
	chart: Chart;
	draw: (holder: HTMLElement, series: ItemSeries) => string;
}

// A chart from shared/chart.ts. `draw` puts it in an element, or returns a message
// when there's nothing to draw.
function DrawnChart({ title, chart, draw }: DrawnChartProps) {
	const { series, isOld, problem, retry } = chart;
	const holder = useRef<HTMLDivElement>(null);
	const [note, setNote] = useState("");

	useLayoutEffect(() => {
		const element = holder.current;
		if (!element || !series) return;
		const redraw = () => setNote(draw(element, series));
		redraw();
		const observer = new ResizeObserver(redraw);
		observer.observe(element);
		return () => {
			observer.disconnect();
			element.replaceChildren();
		};
	}, [series, draw]);

	return (
		<div className={`chart-box ${series && isOld ? "loading" : ""}`}>
			<div
				ref={holder}
				className="chart"
				tabIndex={0}
				role="group"
				aria-label={`${title} Use the left and right arrow keys to read it.`}
			/>
			{series && note && <p className="chart-note">{note}</p>}
			{problem !== null && !series && (
				<div className="chart-note" role="alert">
					Couldn't load the chart. {problem}
					<button type="button" className="more" onClick={retry}>
						Try again
					</button>
				</div>
			)}
		</div>
	);
}

interface ChartTopProps {
	title: string;
	children: ReactNode; // its periods
}

const ChartTop = ({ title, children }: ChartTopProps) => (
	<div className="chart-top">
		<h2>{title}</h2>
		{children}
	</div>
);

export function MarginChart({ item }: { item: ItemDetails }) {
	const { chart, periods } = useChart(item, "Margin period");
	const { margin } = item;
	const draw = useCallback(
		(holder: HTMLElement, series: ItemSeries) =>
			drawMarginChart(holder, series, series.period, margin),
		[margin],
	);

	return (
		<section aria-label="Margin">
			<ChartTop title="Margin">{periods}</ChartTop>
			<p className="soft">What you'd keep per item, after tax</p>
			<DrawnChart title="Margin chart." chart={chart} draw={draw} />
		</section>
	);
}

const sumVolume = (points: PricePoint[], side: "highVolume" | "lowVolume") =>
	points.reduce((total, point) => total + point[side], 0);

export function VolumeChart({ item }: { item: ItemDetails }) {
	const { chart, periods } = useChart(item, "Volume period");
	const points = chart.series?.points;

	return (
		<section aria-label="Volume by price">
			<ChartTop title="Volume by price">{periods}</ChartTop>
			<p className="legend soft">
				<span className="key bar buy">
					Buy <b>{formatShort(points ? sumVolume(points, "highVolume") : null)}</b>
				</span>
				<span className="key bar sell">
					Sell <b>{formatShort(points ? sumVolume(points, "lowVolume") : null)}</b>
				</span>
			</p>
			<DrawnChart
				title="Chart of how many were traded at each price."
				chart={chart}
				draw={drawVolumeChart}
			/>
		</section>
	);
}

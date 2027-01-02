// The table of flips. Clicking a title sorts by that column.

import { useState } from "react";
import type { FlipLength } from "../../client/budget.js";
import { formatFull, formatGain, getTone } from "../../client/format.js";
import { getHours, getPerHour, type Row } from "./flips.js";
import { ItemIcon } from "./ItemIcon.js";
import { Mark } from "./Mark.js";
import { findSlot, useSlots } from "./Slots.js";

// ---------- Columns and sorting ----------

interface Column {
	title: string;
	width: string;
	value?: (flip: Row) => number | string; // what it's sorted by
	isLowestBest?: boolean; // instead of the highest
}

const COLUMNS: Column[] = [
	{ title: "Item", width: "26%", value: (flip) => flip.name, isLowestBest: true },
	{ title: "Buy at", width: "9%", value: (flip) => flip.buyAt },
	{ title: "Sell at", width: "9%", value: (flip) => flip.sellAt },
	{ title: "Amount", width: "9%", value: (flip) => flip.amount },
	{ title: "Profit", width: "10%", value: (flip) => flip.profit },
	{ title: "Per hour", width: "10%", value: (flip) => getPerHour(flip) ?? 0 },
	{
		title: "Time to fill",
		width: "16%",
		value: (flip) => getHours(flip) ?? 0,
		isLowestBest: true,
	},
	{ title: "Last 24 hours", width: "11%" },
];

interface Sort {
	column: Column;
	isReversed: boolean; // the best ones last
}

const isAscending = ({ column, isReversed }: Sort) =>
	(column.isLowestBest ?? false) !== isReversed;

// Rows with the same value stay in the usual order
function sortRows(rows: Row[], sort: Sort | null): Row[] {
	const value = sort?.column.value;
	if (!sort || !value) return rows;

	const direction = isAscending(sort) ? 1 : -1;
	return rows.toSorted((a, b) => {
		const [first, second] = [value(a), value(b)];
		return typeof first === "string"
			? first.localeCompare(String(second)) * direction
			: (first - Number(second)) * direction;
	});
}

// ---------- Cells ----------

// "Slot 2", next to a flip that's in one
function SlotNumber({ id }: { id: number }) {
	const slot = findSlot(useSlots().slots, "flips", id);
	return slot > 0 && <span className="slot-number">Slot {slot}</span>;
}

const FULL_BAR = { quick: 16, overnight: 32, long: Infinity }; // hours

function TimeToFill({ flip, length }: { flip: Row; length: FlipLength }) {
	const { hoursToBuy, hoursToSell } = flip;
	if (hoursToBuy === null || hoursToSell === null) return "1 day + 2 weeks";

	const round = (hours: number) => `${Math.max(1, Math.round(hours))}h`;
	const width = (hours: number) => `${(hours / FULL_BAR[length]) * 62}px`;
	return (
		<span className="time">
			{round(hoursToBuy)} + {round(hoursToSell)}
			<span className="time-bar" aria-hidden="true">
				<span style={{ width: width(hoursToBuy) }} />
				<span style={{ width: width(hoursToSell) }} />
			</span>
		</span>
	);
}

// A small line of the price, with a dot at its end. It skips hours without trades.
function Last24Hours({ prices }: { prices: (number | null)[] }) {
	const points = prices.flatMap((price, hour) =>
		price === null ? [] : [{ price, hour }],
	);
	const last = points.at(-1);
	if (!last) return null;

	const lowest = Math.min(...points.map(({ price }) => price));
	const highest = Math.max(...points.map(({ price }) => price));
	const x = (hour: number) => 2 + (hour / (prices.length - 1)) * 91;
	const y = (price: number) =>
		17 - ((price - lowest) / (highest - lowest || 1)) * 14;
	const line = points.map(
		({ price, hour }) => `${x(hour).toFixed(1)} ${y(price).toFixed(1)}`,
	);

	return (
		<svg className="last-24h" viewBox="0 0 96 20" aria-hidden="true">
			<path d={`M${line.join("L")}`} />
			<circle cx={x(last.hour)} cy={y(last.price)} r="2" />
		</svg>
	);
}

// ---------- The table ----------

interface FlipTableProps {
	rows: Row[];
	length: FlipLength;
	isRoomy: boolean;
	pickedId: number | null;
	onPick: (id: number, isKeyboard: boolean) => void;
}

export function FlipTable({
	rows,
	length,
	isRoomy,
	pickedId,
	onPick,
}: FlipTableProps) {
	const [sort, setSort] = useState<Sort | null>(null);

	// Best first, then the other way around, then back to the usual order
	function sortBy(column: Column): void {
		if (sort?.column !== column) setSort({ column, isReversed: false });
		else setSort(sort.isReversed ? null : { column, isReversed: true });
	}

	function describeSort(column: Column) {
		if (!column.value) return undefined; // it can't be sorted
		if (sort?.column !== column) return "none";
		return isAscending(sort) ? "ascending" : "descending";
	}

	return (
		<table className={`flips ${length} ${isRoomy ? "roomy" : ""}`}>
			<thead>
				<tr>
					{COLUMNS.map((column) => (
						<th
							key={column.title}
							scope="col"
							style={{ width: column.width }}
							aria-sort={describeSort(column)}
						>
							{column.value ? (
								<button type="button" onClick={() => sortBy(column)}>
									{column.title}
								</button>
							) : (
								column.title
							)}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{sortRows(rows, sort).map((flip) => (
					// Pressing the name's button also counts as a click on its row. From
					// the keyboard, such a click has no `detail`.
					<tr
						key={flip.id}
						onClick={({ detail }) => onPick(flip.id, detail === 0)}
					>
						<th scope="row">
							<span className="item">
								<span className="marks">
									{flip.risks.map((risk) => (
										<Mark key={risk} risk={risk} isNamed />
									))}
								</span>
								<ItemIcon file={flip.icon} />
								<button type="button" aria-current={flip.id === pickedId}>
									{flip.name}
								</button>
								<SlotNumber id={flip.id} />
							</span>
						</th>
						<td>{formatFull(flip.buyAt)}</td>
						<td>{formatFull(flip.sellAt)}</td>
						<td>{formatFull(flip.amount)}</td>
						<td className={`profit ${getTone(flip.profit)}`}>
							{formatGain(flip.profit, formatFull)}
						</td>
						<td>{formatFull(getPerHour(flip))}</td>
						<td>
							<TimeToFill flip={flip} length={length} />
						</td>
						<td>
							<Last24Hours prices={flip.last24h} />
						</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}

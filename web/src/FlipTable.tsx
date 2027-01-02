// The table of flips. Clicking a title sorts by that column.

import type { FlipLength } from "../../shared/budget.js";
import { formatFull, formatGain, getTone } from "../../shared/format.js";
import { getHours, getPerHour, type Row } from "./flips.js";
import { ItemIcon } from "./ItemIcon.js";
import { Mark } from "./Mark.js";
import { findSlot, useSlots } from "./Slots.js";
import type { Column, Sort } from "./sorting.js";
import { TableHead } from "./TableHead.js";

const COLUMNS: Column<Row>[] = [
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
	sort: Sort<Row> | null; // how they're sorted
	onSort: (sort: Sort<Row> | null) => void;
	length: FlipLength;
	isRoomy: boolean;
	pickedId: number | undefined;
	onPick: (id: number, isKeyboard: boolean) => void;
}

export function FlipTable({
	rows,
	sort,
	onSort,
	length,
	isRoomy,
	pickedId,
	onPick,
}: FlipTableProps) {
	return (
		<table className={`flips ${length} ${isRoomy ? "roomy" : ""}`}>
			<TableHead columns={COLUMNS} sort={sort} onSort={onSort} />
			<tbody>
				{rows.map((flip) => (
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

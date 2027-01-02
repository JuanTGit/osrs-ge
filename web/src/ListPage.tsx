// The highlights of the market, e.g. /list?type=gainers

import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
	formatFull,
	formatGain,
	formatPercent,
	formatShort,
} from "../../client/format.js";
import type { ColumnName, MarketItem } from "../../client/items.js";
import { getNameColumn, type ItemColumn, ItemTable } from "./ItemTable.js";
import { filterByName, type Sort, sortRows } from "./sorting.js";
import { TableControls, useRowHeight } from "./TableControls.js";
import { useHeld, useLive } from "./useLive.js";
import { useKept } from "./useKept.js";

// The same ones as in src/market.ts, so they're there before the server answers
const LISTS = {
	gainers: "Top gainers",
	losers: "Top losers",
	"high-volume": "High volume profit",
	margins: "Largest margins",
	profitable: "Most profitable",
	f2p: "Most profitable F2P",
	"tax-free": "Tax-free profit",
	expensive: "Most expensive",
	alchs: "Profitable alchs",
};

// What getHighlights in src/market.ts sends, without the start of each list
interface Market {
	traded: number; // in gp
	rising: number;
	falling: number;
}

// What getList sends
interface List {
	type: string; // added here
	title: string;
	about: string;
	column: ColumnName; // what it's sorted by
	items: MarketItem[];
}

// ---------- Columns ----------

type ListColumn = Exclude<ColumnName, "fullPrice">;

// Green and red only mean profit and loss, so a price change has neither
const COLUMNS: Record<ListColumn, ItemColumn<MarketItem>> = {
	price: {
		title: "Price",
		width: "10%",
		value: (item) => item.price,
		show: (item) => formatFull(item.price),
	},
	change: {
		title: "Change",
		width: "10%",
		value: (item) => item.change,
		show: (item) => formatGain(item.change, formatFull),
	},
	changePercent: {
		title: "Change %",
		width: "9%",
		value: (item) => item.changePercent,
		show: (item) => formatPercent(item.changePercent),
	},
	margin: {
		title: "Margin",
		width: "10%",
		value: (item) => item.margin,
		show: (item) => formatGain(item.margin, formatFull),
		gain: (item) => item.margin,
	},
	roi: {
		title: "ROI",
		width: "9%",
		value: (item) => item.roi,
		show: (item) => formatPercent(item.roi),
		gain: (item) => item.roi,
	},
	profit: {
		title: "Profit",
		width: "10%",
		value: (item) => item.profit,
		show: (item) => formatGain(item.profit, formatFull),
		gain: (item) => item.profit,
	},
	alchProfit: {
		title: "Per cast",
		width: "10%",
		value: (item) => item.alchProfit,
		show: (item) => formatGain(item.alchProfit, formatFull),
		gain: (item) => item.alchProfit,
	},
	alchPerHour: {
		title: "Per hour",
		width: "10%",
		value: (item) => item.alchPerHour,
		show: (item) => formatGain(item.alchPerHour, formatFull),
		gain: (item) => item.alchPerHour,
	},
	volume: {
		title: "Volume",
		width: "9%",
		value: (item) => item.volume,
		show: (item) => formatFull(item.volume),
	},
	limit: {
		title: "Limit",
		width: "9%",
		value: (item) => item.limit,
		show: (item) => formatFull(item.limit),
	},
};

const NAME = getNameColumn<MarketItem>("24%");

const FLIP_COLUMNS: ListColumn[] = [
	"change",
	"changePercent",
	"margin",
	"roi",
	"profit",
	"volume",
	"limit",
];
const ALCH_COLUMNS: ListColumn[] = [
	"alchPerHour",
	"alchProfit",
	"change",
	"changePercent",
	"volume",
	"limit",
];

// The price and the column it's sorted by come first. Phones only have room for those.
function getColumns(sortedBy: ColumnName): ItemColumn<MarketItem>[] {
	const all = sortedBy === "alchPerHour" ? ALCH_COLUMNS : FLIP_COLUMNS;
	const first = all.filter((name) => name === sortedBy);
	const others = all.filter((name) => name !== sortedBy);
	return ["price" as const, ...first, ...others].map((name) => COLUMNS[name]);
}

// ---------- The page ----------

interface ListSort {
	type: string; // each list starts in its own order
	sort: Sort<MarketItem> | null;
}

export function ListPage() {
	const [address] = useSearchParams();
	const picked = address.get("type") ?? "gainers";

	const { data: market } = useLive<Market>("/market", {});
	const [isReading, setIsReading] = useState(false); // the pointer is over them
	const { data, isOld, problem } = useLive<List>(
		`/market/${encodeURIComponent(picked)}`,
		{ type: picked },
	);
	const list = useHeld(data, isReading, (a, b) => a.type === b.type);

	const [name, setName] = useKept("list-name", "");
	const [kept, setKept] = useKept<ListSort>("list-sort", { type: "", sort: null });
	const sort = kept.type === list?.type ? kept.sort : null;
	const height = useRowHeight();

	const rows = list ? sortRows(filterByName(list.items, name), sort) : [];

	function describeStatus(): string {
		if (problem !== null) {
			return `Couldn't ${list ? "get new prices" : "load this list"}. ${problem}`;
		}
		return list ? "" : "Loading…";
	}

	const title = Object.hasOwn(LISTS, picked)
		? LISTS[picked as keyof typeof LISTS]
		: "Market lists";
	return (
		<main>
			<title>{`${title} – OSRS item tracker`}</title>

			<div className="top">
				<h1>Market lists</h1>
				{market && (
					<p>
						{formatShort(market.traded)} gp traded in the last 24 hours.{" "}
						{formatFull(market.rising)} items are rising, and{" "}
						{formatFull(market.falling)} are falling.
					</p>
				)}
				<p role="status">{describeStatus()}</p>
			</div>

			<div className="controls">
				<nav className="choices" aria-label="Lists">
					{Object.entries(LISTS).map(([type, title]) => (
						<Link
							key={type}
							to={`/list?type=${type}`}
							aria-current={type === picked ? "page" : undefined}
						>
							{title}
						</Link>
					))}
				</nav>
				{list && <p className="about-list">{list.about}</p>}
				<TableControls name={name} onName={setName} {...height} />
			</div>

			{list && (
				<div
					className={`work ${isOld ? "loading" : ""}`}
					onPointerEnter={() => setIsReading(true)}
					onPointerLeave={() => setIsReading(false)}
				>
					<div className="rows">
						<ItemTable
							items={rows}
							nameColumn={NAME}
							columns={getColumns(list.column)}
							sort={sort}
							onSort={(sort) => setKept({ type: list.type, sort })}
							isRoomy={height.rowHeight === "roomy"}
						/>
						{list.items.length === 0 && <p>No items fit this list right now.</p>}
						{list.items.length > 0 && rows.length === 0 && (
							<p>No items match. Clear the name filter, or pick another list.</p>
						)}
					</div>
				</div>
			)}
		</main>
	);
}

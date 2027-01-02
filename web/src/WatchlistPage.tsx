// The items you track, with the newest one first.

import { useEffect, useRef, useState } from "react";
import { formatFull, formatPercent } from "../../client/format.js";
import type { TrackedItem } from "../../client/tracking.js";
import { getNameColumn, type ItemColumn, ItemTable } from "./ItemTable.js";
import { filterByName, type Sort, sortRows } from "./sorting.js";
import { TableControls, useRowHeight } from "./TableControls.js";
import { Heart, useTracking } from "./Tracking.js";
import { useKept } from "./useKept.js";
import { MINUTE, useHeld } from "./useLive.js";

type WatchedItem = TrackedItem & { id: number; name: string };

const NAME = getNameColumn<WatchedItem>("46%");

const COLUMNS: ItemColumn<WatchedItem>[] = [
	{
		title: "Price",
		width: "24%",
		value: (item) => item.price,
		show: (item) => (item.price === null ? "Unknown" : formatFull(item.price)),
	},
	{
		title: "Change %",
		width: "20%",
		value: (item) => item.changePercent,
		show: (item) => formatPercent(item.changePercent),
	},
	{
		title: "Tracked",
		width: "10%",
		show: ({ id, name }) => <Heart id={id} name={name} />,
	},
];

const getIds = (items: TrackedItem[]) =>
	items.map(({ itemId }) => itemId).join();

export function WatchlistPage() {
	const { tracked: latest, problem, load } = useTracking();
	const [isReading, setIsReading] = useState(false); // the pointer is over them
	// An item that you stop tracking goes at once
	const tracked = useHeld(latest, isReading, (a, b) => getIds(a) === getIds(b));

	const [name, setName] = useKept("watchlist-name", "");
	const [sort, setSort] = useKept<Sort<WatchedItem> | null>("watchlist-sort", null);
	const height = useRowHeight();

	// New prices, while the page isn't in the background
	useEffect(() => {
		let askedAt = Date.now();
		const timer = setInterval(() => {
			if (document.hidden || Date.now() - askedAt < MINUTE) return;
			askedAt = Date.now();
			load();
		}, 1000);
		load();
		return () => clearInterval(timer);
	}, []);

	const items = (tracked ?? []).map((item) => ({
		...item,
		id: item.itemId,
		name: item.itemName,
	}));
	const rows = sortRows(filterByName(items, name), sort);

	// When a row goes, the keyboard goes on from the one that took its place
	const table = useRef<HTMLDivElement>(null);
	const pressedRow = useRef<number | null>(null);
	useEffect(() => {
		const index = pressedRow.current;
		pressedRow.current = null;
		if (index === null || document.activeElement !== document.body) return;
		const hearts = table.current?.querySelectorAll<HTMLElement>(".heart");
		hearts?.[Math.min(index, hearts.length - 1)]?.focus();
	}, [items.length]);

	function describeStatus(): string {
		if (problem !== null) {
			const action = tracked ? "get new prices" : "load your tracked items";
			return `Couldn't ${action}. ${problem}`;
		}
		return tracked ? "" : "Loading…";
	}

	return (
		<main>
			<title>Watchlist – OSRS item tracker</title>

			<div className="top">
				<h1>Watchlist</h1>
				{items.length > 0 && (
					<p>
						{items.length} {items.length === 1 ? "item" : "items"}. Changes are
						over the last 24 hours.
					</p>
				)}
				<p role="status">{describeStatus()}</p>
			</div>

			<div className="controls">
				<TableControls name={name} onName={setName} {...height} />
			</div>

			<div
				ref={table}
				className="work watchlist"
				onPointerEnter={() => setIsReading(true)}
				onPointerLeave={() => setIsReading(false)}
				onClickCapture={({ target }) => {
					const row = target instanceof Element && target.closest("tbody tr");
					if (row instanceof HTMLTableRowElement) {
						pressedRow.current = row.sectionRowIndex;
					}
				}}
			>
				<div className="rows">
					{items.length > 0 && (
						<ItemTable
							items={rows}
							nameColumn={NAME}
							columns={COLUMNS}
							sort={sort}
							onSort={setSort}
							isRoomy={height.rowHeight === "roomy"}
						/>
					)}
					{tracked && items.length === 0 && (
						<p>
							Nothing tracked yet. Search for an item and press its heart to keep
							it here.
						</p>
					)}
					{items.length > 0 && rows.length === 0 && (
						<p>No items match. Clear the name filter.</p>
					)}
				</div>
			</div>
		</main>
	);
}

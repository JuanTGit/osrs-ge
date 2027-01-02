// Shows items as table rows and as cards.

import {
	formatFull,
	formatGain,
	formatMove,
	formatPercent,
	formatShort,
	getTone,
} from "./format.js";
import { createElement, createIcon, getItemUrl } from "./page.js";

// An item with its prices, as worked out by src/market.ts
export interface MarketItem {
	id: number;
	name: string;
	icon: string;
	examine: string;
	members: boolean;
	limit: number | null;
	highalch: number | null;
	price: number | null;
	high: number | null;
	low: number | null;
	lastTraded: number | null;
	change: number | null;
	changePercent: number | null;
	volume: number;
	tax: number | null;
	margin: number | null;
	roi: number | null;
	profit: number | null;
	alchProfit: number | null;
	alchPerHour: number | null;
}

// ---------- Tables ----------

export interface Column<T> {
	title: string;
	text: (item: T) => string;
	gain?: (item: T) => number | null; // green above zero, red below
}

const COLUMNS = {
	price: { title: "Price", text: (item) => formatShort(item.price) },
	fullPrice: { title: "Price", text: (item) => formatFull(item.price) },
	change: {
		title: "Change",
		text: (item) => formatGain(item.change),
		gain: (item) => item.change,
	},
	changePercent: {
		title: "Change %",
		text: (item) => formatPercent(item.changePercent),
		gain: (item) => item.changePercent,
	},
	margin: {
		title: "Margin",
		text: (item) => formatGain(item.margin),
		gain: (item) => item.margin,
	},
	roi: {
		title: "ROI",
		text: (item) => formatPercent(item.roi),
		gain: (item) => item.roi,
	},
	profit: {
		title: "Profit",
		text: (item) => formatGain(item.profit),
		gain: (item) => item.profit,
	},
	alchProfit: {
		title: "Per cast",
		text: (item) => formatGain(item.alchProfit),
		gain: (item) => item.alchProfit,
	},
	alchPerHour: {
		title: "Per hour",
		text: (item) => formatGain(item.alchPerHour),
		gain: (item) => item.alchPerHour,
	},
	volume: { title: "Volume", text: (item) => formatShort(item.volume) },
	limit: { title: "Limit", text: (item) => formatFull(item.limit) },
} satisfies Record<string, Column<MarketItem>>;

export type ColumnName = keyof typeof COLUMNS;

export function createItemTable(
	items: MarketItem[],
	columnNames: ColumnName[],
): HTMLTableElement {
	return createTable<MarketItem>(
		items,
		columnNames.map((name) => COLUMNS[name]),
	);
}

// Each item's name, then the columns. Every row opens its item.
export function createTable<T extends { name: string; icon: string }>(
	items: T[],
	columns: Column<T>[],
): HTMLTableElement {
	const table = createElement("table", "items");

	const head = table.createTHead().insertRow();
	for (const title of ["Item", ...columns.map((column) => column.title)]) {
		const cell = createElement("th", "", title);
		cell.scope = "col";
		head.append(cell);
	}

	const body = table.createTBody();
	for (const item of items) {
		const row = body.insertRow();
		const link = createElement("a");
		link.href = getItemUrl(item.name);
		link.title = item.name; // long names are cut short
		link.append(
			createIcon(item.icon),
			createElement("span", "name", item.name),
		);
		row.insertCell().append(link);

		for (const column of columns) {
			const cell = row.insertCell();
			cell.dataset.label = column.title; // for when rows are stacked
			cell.textContent = column.text(item);
			cell.className = getTone(column.gain?.(item) ?? null);
		}

		// The whole row opens the item, not just its name
		row.addEventListener("click", (event) => {
			if (!link.contains(event.target as Node)) link.click();
		});
	}

	return table;
}

// ---------- Cards ----------

interface CardItem {
	name: string;
	icon: string;
	price: number | null;
	changePercent: number | null;
}

export function createItemCard(item: CardItem): HTMLLIElement {
	const card = document.createElement("li");

	const link = createElement("a");
	link.href = getItemUrl(item.name);
	link.append(createIcon(item.icon), createElement("span", "name", item.name));

	const price = createElement(
		"span",
		"price",
		item.price === null ? "Price unknown" : formatFull(item.price),
	);
	const move = createElement(
		"span",
		getTone(item.changePercent),
		formatMove(item.changePercent),
	);

	card.append(link, price, move);
	return card;
}

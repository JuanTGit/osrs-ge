// One list of highlights in full, e.g. /list?type=gainers

import {
	type ColumnName,
	createItemTable,
	type MarketItem,
} from "./items.js";
import { api, createElement, errorText, getElement } from "./page.js";
import "./search.js";
import { createSymbol, isSymbol } from "./symbols.js";

interface List {
	lists: { type: string; title: string }[]; // every list there is
	title: string;
	about: string;
	column: ColumnName;
	items: MarketItem[];
}

const FLIP_COLUMNS: ColumnName[] = [
	"change",
	"changePercent",
	"margin",
	"roi",
	"profit",
	"volume",
	"limit",
];
const ALCH_COLUMNS: ColumnName[] = [
	"alchPerHour",
	"alchProfit",
	"change",
	"changePercent",
	"volume",
	"limit",
];

// The price and the column it's sorted by come first. Phones only show those.
function getColumns(sortedBy: ColumnName): ColumnName[] {
	if (sortedBy === "price") return ["fullPrice", ...FLIP_COLUMNS];

	const others = sortedBy === "alchPerHour" ? ALCH_COLUMNS : FLIP_COLUMNS;
	return ["price", sortedBy, ...others.filter((name) => name !== sortedBy)];
}

const type = new URLSearchParams(location.search).get("type") ?? "gainers";
const note = getElement("#note", HTMLParagraphElement);

async function loadList(): Promise<void> {
	try {
		const list = await api<List>(`/market/${encodeURIComponent(type)}`);

		document.title = `${list.title} – OSRS item tracker`;
		const title = getElement("#title", HTMLHeadingElement);
		title.textContent = list.title;
		if (isSymbol(type)) title.prepend(createSymbol(type));
		getElement("#about", HTMLParagraphElement).textContent = list.about;

		const links = getElement("#lists", HTMLElement);
		links.replaceChildren(
			...list.lists.map((other) => {
				const link = createElement("a", "", other.title);
				link.href = `/list?type=${other.type}`;
				if (other.type === type) link.setAttribute("aria-current", "page");
				return link;
			}),
		);
		links
			.querySelector("[aria-current]")
			?.scrollIntoView({ block: "nearest", inline: "center" });

		const table = createItemTable(list.items, getColumns(list.column));
		table.classList.add("wide");
		table.classList.toggle("by-price", list.column === "price");
		getElement("#table", HTMLDivElement).replaceChildren(table);
		note.textContent =
			list.items.length > 0 ? "" : "No items fit this list right now.";
	} catch (error) {
		note.textContent = `Couldn't load this list. ${errorText(error)}`;
	}
}

loadList();

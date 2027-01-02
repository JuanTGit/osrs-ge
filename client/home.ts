// The home page: your tracked items, then the highlights of the market.

import { getFirstBudget } from "./budget.js";
import { formatShort } from "./format.js";
import {
	type ColumnName,
	createItemCard,
	createItemTable,
	type MarketItem,
} from "./items.js";
import { api, createElement, errorText, getElement } from "./page.js";
import "./search.js";
import { createSymbol, isSymbol } from "./symbols.js";
import {
	createHeart,
	getTracked,
	loadTracked,
	onTrackedChange,
} from "./tracking.js";

interface Highlights {
	traded: number;
	rising: number;
	falling: number;
	lists: {
		type: string;
		title: string;
		column: ColumnName;
		items: MarketItem[];
	}[];
}

// ---------- Tracked items ----------

const trackedList = getElement("#tracked", HTMLUListElement);
const trackedNote = getElement("#tracked-note", HTMLParagraphElement);

onTrackedChange(() => {
	const tracked = getTracked();
	trackedNote.textContent =
		tracked.length === 0
			? "Nothing tracked yet. Search for an item and press its heart to keep it here."
			: "";

	trackedList.replaceChildren(
		...tracked.map((row) => {
			const card = createItemCard({ ...row, name: row.itemName });
			card.append(createHeart(row.itemId, row.itemName));
			return card;
		}),
	);
});

loadTracked().catch((error: unknown) => {
	trackedNote.textContent = `Couldn't load your tracked items. ${errorText(error)}`;
});

// ---------- Highlights ----------

function createListCard(list: Highlights["lists"][number]): HTMLElement {
	const card = createElement("section", "list-card");

	const title = createElement("h3", "", list.title);
	if (isSymbol(list.type)) title.prepend(createSymbol(list.type));

	const link = createElement("a", "view-all", "View all");
	link.href = `/list?type=${list.type}`;
	link.setAttribute("aria-label", `View all: ${list.title}`);
	link.append(createSymbol("next"));

	const top = createElement("div", "list-top");
	top.append(title, link);

	// The most expensive items have room for the whole price
	const columns: ColumnName[] =
		list.column === "price" ? ["fullPrice"] : ["price", list.column];
	card.append(top);
	card.append(
		list.items.length > 0
			? createItemTable(list.items, columns)
			: createElement("p", "soft", "No items fit this list right now."),
	);
	return card;
}

async function loadHighlights(): Promise<void> {
	const note = getElement("#market-note", HTMLParagraphElement);

	try {
		const market = await api<Highlights>("/market");

		getElement("#traded", HTMLElement).textContent =
			`${formatShort(market.traded)} gp`;
		getElement("#rising", HTMLElement).textContent = formatShort(market.rising);
		getElement("#falling", HTMLElement).textContent = formatShort(
			market.falling,
		);
		getElement("#summary", HTMLParagraphElement).hidden = false;

		getElement("#lists", HTMLDivElement).replaceChildren(
			...market.lists.map(createListCard),
		);
		note.hidden = true;
	} catch (error) {
		note.textContent = `Couldn't load the market. ${errorText(error)}`;
	}
}

getElement("#budget", HTMLInputElement).value = getFirstBudget();
loadHighlights();

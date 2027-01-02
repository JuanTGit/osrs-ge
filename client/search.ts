// The search box at the top of every page.

import {
	api,
	createElement,
	createIcon,
	errorText,
	getElement,
	getItemUrl,
} from "./page.js";
import { createHeart } from "./tracking.js";

interface Item {
	id: number;
	name: string;
	icon: string;
}

const form = getElement("#search-form", HTMLFormElement);
const input = getElement("#search", HTMLInputElement);
const list = getElement("#results", HTMLUListElement);

function showNote(text: string): void {
	const row = document.createElement("li");
	row.append(createElement("p", "soft", text));
	list.replaceChildren(row);
}

function showItems(items: Item[]): void {
	list.replaceChildren(
		...items.map((item) => {
			const row = document.createElement("li");
			const link = createElement("a");
			link.href = getItemUrl(item.name);
			link.append(
				createIcon(item.icon),
				createElement("span", "name", item.name),
			);
			row.append(link, createHeart(item.id, item.name));
			return row;
		}),
	);
}

let latestSearch = 0;

async function search(): Promise<void> {
	const thisSearch = ++latestSearch;
	const text = input.value.trim();

	if (!text) {
		list.hidden = true;
		list.replaceChildren(); // so Enter can't open an old result
		return;
	}

	try {
		const items = await api<Item[]>(
			`/items/search?q=${encodeURIComponent(text)}`,
		);
		if (thisSearch !== latestSearch) return; // a newer search has started
		if (items.length > 0) showItems(items);
		else showNote("No items match that name.");
	} catch (error) {
		if (thisSearch !== latestSearch) return;
		showNote(`Couldn't search. ${errorText(error)}`);
	}
	list.hidden = false;
}

// Wait for a short pause in typing before searching
let typingTimer: number | undefined;
input.addEventListener("input", () => {
	clearTimeout(typingTimer);
	typingTimer = window.setTimeout(search, 200);
});

// Enter opens the first result
form.addEventListener("submit", async (event) => {
	event.preventDefault();
	clearTimeout(typingTimer);
	await search();
	list.querySelector("a")?.click();
});

// The up and down arrows move through the results, and Escape closes them
form.addEventListener("keydown", (event) => {
	if (event.key === "Escape") {
		input.focus();
		list.hidden = true; // last, because focusing the box opens them
		return;
	}

	const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
	if (!step || list.hidden) return;
	event.preventDefault();
	const stops = [input, ...list.querySelectorAll("a")];
	const row = (event.target as Element).closest("li");
	const current = row ? stops.indexOf(row.querySelector("a") ?? input) : 0;
	stops.at((current + step) % stops.length)?.focus();
});

// Clicking or tabbing anywhere else closes the results; coming back opens them
function closeOutside(event: Event): void {
	if (!form.contains(event.target as Node)) list.hidden = true;
}
document.addEventListener("pointerdown", closeOutside);
document.addEventListener("focusin", closeOutside);
input.addEventListener("focus", () => {
	list.hidden = !input.value.trim() || list.childElementCount === 0;
});

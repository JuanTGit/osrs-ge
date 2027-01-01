import {
	drawChart,
	formatPointDate,
	type Period,
	type PriceSeries,
} from "./chart.js";

// An item from the search results
interface Item {
	id: number;
	name: string;
	icon: string;
}

// A row from the TrackedItem table
interface TrackedItem {
	id: number;
	itemId: number;
	itemName: string;
	icon: string;
}

// null means nobody has traded the item recently
interface Price {
	high: number | null;
	low: number | null;
}

// A row from the PriceHistory table
interface SavedPrice {
	high: number;
	low: number;
	createdAt: string;
}

// Finds an element in index.html, or says clearly which one is missing
function getElement<T extends HTMLElement>(
	selector: string,
	type: new () => T,
): T {
	const element = document.querySelector(selector);
	if (!(element instanceof type)) {
		throw new Error(`${selector} is missing from index.html`);
	}
	return element;
}

const searchInput = getElement("#search", HTMLInputElement);
const resultsList = getElement("#results", HTMLUListElement);
const trackedList = getElement("#tracked", HTMLUListElement);
const countLabel = getElement("#count", HTMLSpanElement);
const emptyNote = getElement("#empty", HTMLParagraphElement);
const message = getElement("#message", HTMLParagraphElement);

const detail = getElement("#detail", HTMLDialogElement);
const detailIcon = getElement("#detail-icon", HTMLSpanElement);
const detailName = getElement("#detail-name", HTMLHeadingElement);
const detailClose = getElement("#detail-close", HTMLButtonElement);
const detailHigh = getElement("#detail-high", HTMLElement);
const detailLow = getElement("#detail-low", HTMLElement);
const detailMessage = getElement("#detail-message", HTMLParagraphElement);
const detailTable = getElement("#detail-table", HTMLTableElement);
const detailHistory = getElement("#detail-history", HTMLTableSectionElement);
const detailNote = getElement("#detail-note", HTMLParagraphElement);

const periodButtons =
	document.querySelectorAll<HTMLButtonElement>("[data-period]");
const chartBody = getElement("#chart-body", HTMLDivElement);
const chart = getElement("#chart", HTMLDivElement);
const chartDate = getElement("#chart-date", HTMLSpanElement);
const chartHigh = getElement("#chart-high", HTMLElement);
const chartLow = getElement("#chart-low", HTMLElement);
const chartRows = getElement("#chart-rows", HTMLTableSectionElement);
const chartNote = getElement("#chart-note", HTMLParagraphElement);

let tracked: TrackedItem[] = []; // rows from the database
let results: Item[] = []; // items from the latest search

// ---------- Talking to the server ----------

// T is the type of data the caller expects back
async function api<T>(path: string, options?: RequestInit): Promise<T> {
	const response = await fetch(path, options);

	if (!response.ok) {
		const body = await response.json().catch(() => ({}));
		throw new Error(body.error ?? "Something went wrong on the server.");
	}

	// 204 means success with nothing to send back, so T is void here
	if (response.status === 204) return undefined as T;

	return response.json();
}

function errorText(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function showMessage(text: string, isError = false): void {
	message.textContent = text;
	message.classList.toggle("error", isError);
}

// ---------- Building the page ----------

// textContent (not innerHTML) is used so names are always shown as plain text
function createElement<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	className?: string,
	text?: string,
): HTMLElementTagNameMap[K] {
	const element = document.createElement(tag);
	if (className) element.className = className;
	if (text) element.textContent = text;
	return element;
}

function createIcon(fileName: string): HTMLSpanElement {
	const holder = createElement("span", "icon");
	const image = document.createElement("img");
	const wikiName = encodeURIComponent(fileName.replaceAll(" ", "_"));
	image.src = `https://oldschool.runescape.wiki/images/${wikiName}`;
	image.alt = ""; // the name is always next to it
	image.addEventListener("error", () => image.remove());
	holder.append(image);
	return holder;
}

function createButton(
	text: string,
	label: string,
	onClick: () => void,
): HTMLButtonElement {
	const button = createElement("button", "", text);
	button.type = "button";
	button.setAttribute("aria-label", label);
	button.addEventListener("click", () => {
		button.disabled = true; // stops double clicks
		onClick();
	});
	return button;
}

function renderResults(): void {
	const searching = searchInput.value.trim() !== "";
	resultsList.hidden = !searching;

	if (results.length === 0) {
		const row = document.createElement("li");
		row.append(createElement("span", "note", "No items match that name."));
		resultsList.replaceChildren(row);
		return;
	}

	resultsList.replaceChildren(
		...results.map((item) => {
			const row = document.createElement("li");
			const isTracked = tracked.some((row) => row.itemId === item.id);
			const button = createButton(
				isTracked ? "Tracked" : "Track",
				isTracked ? `${item.name} is tracked` : `Track ${item.name}`,
				() => trackItem(item),
			);
			button.disabled = isTracked;
			row.append(
				createIcon(item.icon),
				createElement("span", "name", item.name),
				button,
			);
			return row;
		}),
	);
}

function renderTracked(): void {
	countLabel.textContent = tracked.length > 0 ? `(${tracked.length})` : "";
	emptyNote.hidden = tracked.length > 0;

	trackedList.replaceChildren(
		...tracked.map((item) => {
			const tile = document.createElement("li");
			const open = createElement("button", "open");
			open.type = "button";
			open.setAttribute("aria-label", `View prices for ${item.itemName}`);
			open.append(
				createIcon(item.icon),
				createElement("span", "name", item.itemName),
			);
			open.addEventListener("click", () => openDetail(item));

			tile.append(
				open,
				createButton("Remove", `Stop tracking ${item.itemName}`, () =>
					untrackItem(item),
				),
			);
			return tile;
		}),
	);
}

function renderAll(): void {
	renderTracked();
	if (!resultsList.hidden) renderResults();
}

// ---------- Actions ----------

let latestSearch = 0;

async function search(): Promise<void> {
	const thisSearch = ++latestSearch;
	const text = searchInput.value.trim();

	if (!text) {
		results = [];
		resultsList.hidden = true;
		return;
	}

	try {
		const found = await api<Item[]>(
			`/items/search?q=${encodeURIComponent(text)}`,
		);
		if (thisSearch !== latestSearch) return; // a newer search has started
		results = found;
		showMessage("");
		renderResults();
	} catch (error) {
		if (thisSearch !== latestSearch) return;
		resultsList.hidden = true;
		showMessage(`Couldn't search. ${errorText(error)}`, true);
	}
}

async function trackItem(item: Item): Promise<void> {
	try {
		const row = await api<TrackedItem>("/tracked", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ itemId: item.id }),
		});
		tracked = [row, ...tracked.filter((old) => old.itemId !== row.itemId)];
		showMessage(`Now tracking ${row.itemName}.`);
	} catch (error) {
		showMessage(`Couldn't track ${item.name}. ${errorText(error)}`, true);
	}
	renderAll();
}

async function untrackItem(item: TrackedItem): Promise<void> {
	try {
		await api<void>(`/tracked/${item.itemId}`, { method: "DELETE" });
		tracked = tracked.filter((old) => old.itemId !== item.itemId);
		showMessage(`Stopped tracking ${item.itemName}.`);
	} catch (error) {
		showMessage(`Couldn't remove ${item.itemName}. ${errorText(error)}`, true);
	}
	renderAll();
}

// ---------- Item detail ----------

function formatPrice(price: number | null): string {
	return price === null ? "No recent price" : `${price.toLocaleString()} gp`;
}

// One table row: date, buy price, sell price
function createPriceRow(
	date: string,
	high: number | null,
	low: number | null,
): HTMLTableRowElement {
	const row = document.createElement("tr");
	row.append(
		createElement("td", "", date),
		createElement("td", "", high?.toLocaleString() ?? "–"),
		createElement("td", "", low?.toLocaleString() ?? "–"),
	);
	return row;
}

function renderHistory(history: SavedPrice[]): void {
	detailTable.hidden = history.length === 0;
	detailNote.textContent =
		history.length === 0
			? "No prices saved yet."
			: "A price is saved when you open an item and it has changed.";

	detailHistory.replaceChildren(
		...history.map((saved) => {
			const date = new Date(saved.createdAt).toLocaleString(undefined, {
				dateStyle: "medium",
				timeStyle: "short",
			});
			return createPriceRow(date, saved.high, saved.low);
		}),
	);
}

// ---------- Price chart ----------

let period: Period = "30d";
let chartItem = ""; // name of the item in the chart
let series: PriceSeries | null = null;
let selected: number | null = null; // point being looked at, null for the latest
let highlight: (index: number | null) => void = () => {};

function selectPoint(index: number | null): void {
	selected = index;
	highlight(index);

	const point = series?.points.at(index ?? -1);
	if (!point) return;
	const price = (value: number | null) =>
		value === null ? "no trades" : formatPrice(value);
	chartDate.textContent = formatPointDate(point.time, period);
	chartHigh.textContent = price(point.high);
	chartLow.textContent = price(point.low);
}

function renderChart(): void {
	// clientWidth is 0 while the panel is closed
	if (!series || chart.clientWidth === 0) return;
	highlight = drawChart(chart, series, period, selectPoint);
	selectPoint(selected);
}

let latestChart = 0;

async function loadChart(): Promise<void> {
	const thisChart = ++latestChart;

	for (const button of periodButtons) {
		const isCurrent = button.dataset.period === period;
		button.setAttribute("aria-pressed", String(isCurrent));
	}
	chartBody.classList.add("loading"); // keeps the old chart, faded
	if (!series) chartNote.textContent = "Loading…";

	try {
		const loaded = await api<PriceSeries>(
			`/items/${encodeURIComponent(chartItem)}/chart?period=${period}`,
		);
		if (thisChart !== latestChart) return; // another item or period was picked

		const hasTrades = loaded.points.length > 0;
		series = hasTrades ? loaded : null;
		selected = null;
		chartBody.hidden = !hasTrades;
		chartNote.textContent = hasTrades
			? "Average prices from the OSRS Wiki."
			: "Nobody traded this item in this period.";
		chartRows.replaceChildren(
			...loaded.points
				.toReversed()
				.map((point) =>
					createPriceRow(
						formatPointDate(point.time, period),
						point.high,
						point.low,
					),
				),
		);
		renderChart();
	} catch (error) {
		if (thisChart !== latestChart) return;
		series = null;
		chartBody.hidden = true;
		chartNote.textContent = `Couldn't load the chart. ${errorText(error)}`;
	}
	chartBody.classList.remove("loading");
}

for (const button of periodButtons) {
	button.addEventListener("click", () => {
		period = button.dataset.period as Period;
		loadChart();
	});
}

chart.addEventListener("keydown", (event) => {
	if (!series) return;
	const last = series.points.length - 1;
	const current = selected ?? last;
	const next = {
		ArrowLeft: Math.max(0, current - 1),
		ArrowRight: Math.min(last, current + 1),
		Home: 0,
		End: last,
	}[event.key];
	if (next === undefined) return;
	event.preventDefault(); // don't scroll the panel
	selectPoint(next);
});
chart.addEventListener("blur", () => selectPoint(null));

// Redraw when the panel opens or the window changes size
new ResizeObserver(renderChart).observe(chart);

// ---------- Opening an item ----------

let latestDetail = 0;

async function openDetail(item: TrackedItem): Promise<void> {
	const thisDetail = ++latestDetail;
	const path = `/items/${encodeURIComponent(item.itemName)}`;

	detailIcon.replaceChildren(createIcon(item.icon));
	detailName.textContent = item.itemName;
	detailHigh.textContent = "…";
	detailLow.textContent = "…";
	detailMessage.textContent = "";
	detailTable.hidden = true;
	detailNote.textContent = "Loading…";
	chartItem = item.itemName;
	series = null;
	chartBody.hidden = true;
	detail.showModal();
	loadChart(); // runs alongside the requests below

	// The price comes first because asking for it can add a row to the history
	try {
		const price = await api<Price>(`${path}/price`);
		if (thisDetail !== latestDetail) return; // another item was opened
		detailHigh.textContent = formatPrice(price.high);
		detailLow.textContent = formatPrice(price.low);
	} catch (error) {
		if (thisDetail !== latestDetail) return;
		detailHigh.textContent = "–";
		detailLow.textContent = "–";
		detailMessage.textContent = `Couldn't get the price. ${errorText(error)}`;
	}

	try {
		const history = await api<SavedPrice[]>(`${path}/history`);
		if (thisDetail !== latestDetail) return;
		renderHistory(history);
	} catch (error) {
		if (thisDetail !== latestDetail) return;
		detailNote.textContent = `Couldn't load the history. ${errorText(error)}`;
	}
}

detailClose.addEventListener("click", () => detail.close());

// ---------- Start ----------

// Wait for a short pause in typing before searching
let typingTimer: number | undefined;
searchInput.addEventListener("input", () => {
	clearTimeout(typingTimer);
	typingTimer = window.setTimeout(search, 200);
});

async function loadTracked(): Promise<void> {
	try {
		tracked = await api<TrackedItem[]>("/tracked");
		renderAll();
	} catch (error) {
		showMessage(`Couldn't load your tracked items. ${errorText(error)}`, true);
	}
}

loadTracked();

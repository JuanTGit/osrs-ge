// The items you track. Every page shows them with the same heart button.

import { api, createElement, errorText, showMessage } from "./page.js";
import { createSymbol } from "./symbols.js";

// A row from the TrackedItem table, with today's price
export interface TrackedItem {
	itemId: number;
	itemName: string;
	icon: string;
	price: number | null;
	changePercent: number | null;
}

let tracked: TrackedItem[] = [];
const listeners: (() => void)[] = [];

export function getTracked(): TrackedItem[] {
	return tracked;
}

export function isTracked(itemId: number): boolean {
	return tracked.some((item) => item.itemId === itemId);
}

// Runs `listener` each time the tracked items have been loaded
export function onTrackedChange(listener: () => void): void {
	listeners.push(listener);
}

export async function loadTracked(): Promise<void> {
	tracked = await api<TrackedItem[]>("/tracked");
	updateHearts();
	for (const listener of listeners) listener();
}

// ---------- Hearts ----------

function updateHeart(heart: HTMLButtonElement): void {
	const pressed = isTracked(Number(heart.dataset.itemId));
	heart.setAttribute("aria-pressed", String(pressed));
	heart.title = pressed ? "Stop tracking" : "Track this item";
}

// The same item can have a heart in the search results and on the page
function updateHearts(): void {
	document
		.querySelectorAll<HTMLButtonElement>(".heart")
		.forEach(updateHeart);
}

async function toggleTracked(id: number, name: string): Promise<void> {
	const stop = isTracked(id);

	try {
		if (stop) {
			await api<void>(`/tracked/${id}`, { method: "DELETE" });
		} else {
			await api("/tracked", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ itemId: id }),
			});
		}
		await loadTracked();
		showMessage(stop ? `Stopped tracking ${name}.` : `Now tracking ${name}.`);
	} catch (error) {
		const action = stop ? "stop tracking" : "track";
		showMessage(`Couldn't ${action} ${name}. ${errorText(error)}`, true);
	}
}

// A button that's filled in while the item is tracked
export function createHeart(id: number, name: string): HTMLButtonElement {
	const heart = createElement("button", "heart");
	heart.type = "button";
	heart.dataset.itemId = String(id);
	heart.setAttribute("aria-label", `Track ${name}`);
	heart.append(createSymbol("heart"));
	updateHeart(heart);

	// Ignores double clicks. Disabling the button would lose the keyboard's place.
	let isBusy = false;
	heart.addEventListener("click", async () => {
		if (isBusy) return;
		isBusy = true;
		await toggleTracked(id, name);
		isBusy = false;
	});
	return heart;
}

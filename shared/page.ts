// Small helpers for the pages of the website and the flip lab.

// Finds an element in the HTML, or says clearly which one is missing
export function getElement<T extends HTMLElement>(
	selector: string,
	type: new () => T,
): T {
	const element = document.querySelector(selector);
	if (!(element instanceof type)) {
		throw new Error(`${selector} is missing from ${location.pathname}`);
	}
	return element;
}

// textContent (not innerHTML) is used so names are always shown as plain text
export function createElement<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	className?: string,
	text?: string,
): HTMLElementTagNameMap[K] {
	const element = document.createElement(tag);
	if (className) element.className = className;
	if (text) element.textContent = text;
	return element;
}

// ---------- Talking to the server ----------

// T is the type of data the caller expects back
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
	const response = await fetch(path, options);

	if (!response.ok) {
		const body = await response.json().catch(() => ({}));
		throw new Error(body.error ?? "Something went wrong on the server.");
	}

	// 204 means success with nothing to send back, so T is void here
	if (response.status === 204) return undefined as T;

	return response.json();
}

export function errorText(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

// ---------- Messages ----------

let messageTimer: number | undefined;

// Shows a short message at the bottom of the page for a few seconds
export function showMessage(text: string, isError = false): void {
	const message = getElement("#message", HTMLParagraphElement);
	message.textContent = text;
	message.classList.toggle("error", isError);

	clearTimeout(messageTimer);
	messageTimer = window.setTimeout(() => {
		message.textContent = "";
	}, 5000);
}

// ---------- Item pictures and links ----------

export function getImageUrl(fileName: string): string {
	const wikiName = encodeURIComponent(fileName.replaceAll(" ", "_"));
	return `https://oldschool.runescape.wiki/images/${wikiName}`;
}

export function createIcon(fileName: string): HTMLSpanElement {
	const holder = createElement("span", "icon");
	const image = document.createElement("img");
	image.src = getImageUrl(fileName);
	image.alt = ""; // the name is always next to it
	image.addEventListener("error", () => image.remove());
	holder.append(image);
	return holder;
}

export function getItemUrl(name: string): string {
	return `/item?name=${encodeURIComponent(name)}`;
}

// The page about where everything comes from. It shows which past prices were
// saved, and can get the newest ones.

import { formatFull } from "../../client/format.js";
import { api, errorText, getElement } from "../../client/page.js";
import type { Status } from "../shared/types.js";
import { formatDay } from "./shared.js";

const saved = getElement("#saved", HTMLParagraphElement);
const note = getElement("#saved-note", HTMLParagraphElement);
const button = getElement("#update", HTMLButtonElement);

// Shows what there is, and keeps looking while more is on its way
async function show(): Promise<void> {
	try {
		const { days, first, last, daysLeft, learning, problem } =
			await api<Status>("/api/status");
		saved.textContent =
			first && last
				? `You have ${formatFull(days)} days: ${formatDay(first)} to ${formatDay(last)}.`
				: "You don't have any yet.";
		note.className = problem ? "down" : "soft";
		note.textContent =
			problem ??
			(daysLeft > 0
				? `${daysLeft} days to go…`
				: learning !== null
					? `Learning from past price drops: ${Math.round(learning * 100)}%`
					: "");
		const isBusy = daysLeft > 0 || learning !== null;
		button.disabled = isBusy;
		if (isBusy) setTimeout(show, 1000);
	} catch (error) {
		note.className = "down";
		note.textContent = errorText(error);
	}
}

button.addEventListener("click", async () => {
	try {
		await fetch("/api/prices", { method: "POST" });
		await show();
		if (!note.textContent) note.textContent = "Those are all there are so far.";
	} catch (error) {
		note.className = "down";
		note.textContent = errorText(error);
	}
});

void show();

// Your budget and your 8 offer slots, which every page shows at the bottom.

import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useState,
} from "react";
import { type FlipLength, parseBudget } from "../../client/budget.js";
import { load, save } from "./saved.js";

const COUNT = 8; // how many offers the game lets you have at once

// An offer in one of your slots. Its numbers don't change when prices do, because
// you've already made it in the game.
export interface Offer {
	id: number; // the item's
	name: string;
	page: string; // where it came from, e.g. "flips"
	row: number | string; // which row there, e.g. the ID of an item or a set
	length: FlipLength | null; // null when it isn't a flip
	amount: number;
	buyAt: number;
	sellAt: number | null; // null when it isn't for selling
	cost: number;
	profit: number;
	label: string; // what to show in place of the profit, or empty
}

type Slot = Offer | null; // null while it's empty

interface Slots {
	budget: number;
	setBudget: (budget: number) => void;
	slots: Slot[];
	add: (offer: Offer) => void; // to the first empty slot
	empty: (index: number) => void;
}

const SlotsContext = createContext<Slots | null>(null);

export function useSlots(): Slots {
	const value = useContext(SlotsContext);
	if (!value) throw new Error("SlotsProvider is missing around this page");
	return value;
}

// The number of the slot that has this row, or 0
export const findSlot = (slots: Slot[], page: string, row: Offer["row"]) =>
	slots.findIndex((offer) => offer?.page === page && offer.row === row) + 1;

// ---------- Remembering them ----------

// What's in the address goes before what was saved
function readBudget(): number {
	const inAddress = new URLSearchParams(location.search).get("budget");
	return (
		parseBudget(inAddress ?? "") ??
		parseBudget(load("flip-budget") ?? "") ??
		10_000_000
	);
}

// Another project on localhost can have saved something else under the same name, so
// whatever isn't an offer is an empty slot
function readSlots(text: string | null): Slot[] {
	let saved: Slot[] | null = null;
	try {
		saved = JSON.parse(text ?? "null");
	} catch {
		// Nothing in it can be read
	}
	return Array.from({ length: COUNT }, (_, i) => {
		const offer = saved?.[i];
		return offer?.name ? offer : null;
	});
}

export function SlotsProvider({ children }: { children: ReactNode }) {
	const [budget, setBudget] = useState(readBudget);
	const [slots, setSlots] = useState(() => readSlots(load("slots")));

	useEffect(() => save("flip-budget", String(budget)), [budget]);
	useEffect(() => save("slots", JSON.stringify(slots)), [slots]);

	// Keeps up with other tabs, so that saving here doesn't undo what you did there
	useEffect(() => {
		function update({ key, newValue }: StorageEvent): void {
			if (key === "slots") setSlots(readSlots(newValue));
		}
		window.addEventListener("storage", update);
		return () => window.removeEventListener("storage", update);
	}, []);

	function add(offer: Offer): void {
		setSlots((slots) => {
			const index = slots.indexOf(null);
			return index < 0 ? slots : slots.with(index, offer);
		});
	}

	function empty(index: number): void {
		setSlots((slots) => slots.with(index, null));
	}

	return (
		<SlotsContext value={{ budget, setBudget, slots, add, empty }}>
			{children}
		</SlotsContext>
	);
}

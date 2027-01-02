// What you picked on the Flips page. The item page goes through the same flips,
// and everything is still picked when you come back.

import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useState,
} from "react";
import type { FlipLength } from "../../shared/budget.js";
import { LENGTHS, type View } from "./flips.js";
import { load, save } from "./saved.js";

interface Picks extends View {
	length: FlipLength;
	pickedId: number | null; // the item in the panel
	tourStep: number; // from 1 to 4, or 0 when you're not taking the tour
}

interface Finder extends Picks {
	pick: (changes: Partial<Picks>) => void;
}

const FinderContext = createContext<Finder | null>(null);

export function useFinder(): Finder {
	const value = useContext(FinderContext);
	if (!value) throw new Error("FinderProvider is missing around this page");
	return value;
}

// What's in the address goes before what was saved
function readLength(): FlipLength {
	const inAddress = new URLSearchParams(location.search).get("length");
	const text = inAddress ?? load("flip-length");
	return LENGTHS.find(({ value }) => value === text)?.value ?? "overnight";
}

export function FinderProvider({ children }: { children: ReactNode }) {
	const [picks, setPicks] = useState<Picks>(() => ({
		length: readLength(),
		list: "all",
		name: "",
		sort: null,
		pickedId: null,
		tourStep: 0,
	}));
	const { length } = picks;
	useEffect(() => save("flip-length", length), [length]);

	function pick(changes: Partial<Picks>): void {
		setPicks((picks) => ({ ...picks, ...changes }));
	}

	return <FinderContext value={{ ...picks, pick }}>{children}</FinderContext>;
}

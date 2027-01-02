// What every table has at the end of its controls: a filter, and how high rows are.

import { useState } from "react";
import { type Choice, Choices } from "./Choices.js";
import { load, save } from "./saved.js";

type RowHeight = "tight" | "roomy";

const ROW_HEIGHTS: Choice<RowHeight>[] = [
	{ value: "tight", label: "Tight" },
	{ value: "roomy", label: "Roomy" },
];

// The same for every table, and remembered for your next visit
export function useRowHeight() {
	const [rowHeight, setRowHeight] = useState<RowHeight>(() =>
		load("flip-rows") === "roomy" ? "roomy" : "tight",
	);

	function pickRowHeight(height: RowHeight): void {
		setRowHeight(height);
		save("flip-rows", height);
	}

	return { rowHeight, pickRowHeight };
}

interface TableControlsProps extends ReturnType<typeof useRowHeight> {
	name: string; // what's in the filter
	onName: (name: string) => void;
}

export function TableControls({
	name,
	onName,
	rowHeight,
	pickRowHeight,
}: TableControlsProps) {
	return (
		<>
			<input
				className="filter"
				type="search"
				placeholder="Filter by name"
				aria-label="Filter by name"
				autoComplete="off"
				spellCheck={false}
				value={name}
				onChange={(event) => onName(event.target.value)}
			/>
			<Choices
				title="Row height"
				choices={ROW_HEIGHTS}
				picked={rowHeight}
				onPick={pickRowHeight}
			/>
		</>
	);
}

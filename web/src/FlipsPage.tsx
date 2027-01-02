// What to flip right now, e.g. /?budget=10000000&length=quick

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import type { FlipLength } from "../../client/budget.js";
import { formatFull } from "../../client/format.js";
import { BudgetBox } from "./BudgetBox.js";
import { type Choice, Choices } from "./Choices.js";
import { FlipPanel } from "./FlipPanel.js";
import { FlipTable } from "./FlipTable.js";
import { getRows, type List, RISK_NAMES, type Risk, type Row } from "./flips.js";
import { LeftOut } from "./LeftOut.js";
import { Mark } from "./Mark.js";
import { load, save } from "./saved.js";
import { useSlots } from "./Slots.js";
import { useFlips } from "./useFlips.js";

const LENGTHS: Choice<FlipLength>[] = [
	{ value: "quick", label: "Quick" },
	{ value: "overnight", label: "Overnight" },
	{ value: "long", label: "Long term" },
];

const readLength = (text: string | null): FlipLength =>
	LENGTHS.find(({ value }) => value === text)?.value ?? "overnight";

const ROW_HEIGHTS: Choice<"tight" | "roomy">[] = [
	{ value: "tight", label: "Tight" },
	{ value: "roomy", label: "Roomy" },
];

// Jan 1, 4:00 PM
const time = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	hour: "numeric",
	minute: "2-digit",
});

export function FlipsPage() {
	// What's in the address goes before what was saved
	const [address, setAddress] = useSearchParams();
	const { budget, setBudget } = useSlots();
	const [length, setLength] = useState(() =>
		readLength(address.get("length") ?? load("flip-length")),
	);
	const [rowHeight, setRowHeight] = useState(() =>
		load("flip-rows") === "roomy" ? "roomy" : "tight",
	);

	const [pickedList, setPickedList] = useState<List>("all");
	const [name, setName] = useState("");
	const [pickedId, setPickedId] = useState<number | null>(null);
	const [isReading, setIsReading] = useState(false); // the pointer is over them

	const { flips, isOld, problem } = useFlips(budget, length, isReading);

	// Keeps the address up to date, so the page can be bookmarked
	useEffect(() => {
		save("flip-length", length);
		const query = `budget=${budget}&length=${length}`;
		if (address.toString() !== query) setAddress(query, { replace: true });
	}, [budget, length, address, setAddress]);

	// Only long-term flips have a learned list
	const isLong = (flips?.length ?? length) === "long";
	const list = pickedList === "learned" && !isLong ? "all" : pickedList;
	const risks: Risk[] = ["safe", "risky"];
	if (isLong) risks.push("learned");

	const allRows = flips ? getRows(flips, "all") : [];
	const listRows = flips ? getRows(flips, list) : [];
	const rows = listRows.filter((row) =>
		row.name.toLowerCase().includes(name.trim().toLowerCase()),
	);

	// An item can have other numbers on another list, so this list goes first. The
	// first row is picked at the start, and when the picked one is gone.
	const findPicked = (rows: Row[]) => rows.find(({ id }) => id === pickedId);
	const picked = findPicked(listRows) ?? findPicked(allRows);
	const [first] = rows;
	if (first && !picked) setPickedId(first.id);

	const work = useRef<HTMLDivElement>(null);
	const panel = useRef<HTMLElement>(null);

	// From the keyboard, the panel is next, and Escape goes back to the row. On a
	// small screen the panel is below the table, so this shows it.
	function pick(id: number, isKeyboard: boolean): void {
		setPickedId(id);
		if (isKeyboard) panel.current?.focus();
		else panel.current?.scrollIntoView({ block: "nearest" });
	}

	function goBackToRow(): void {
		const button = '.flips [aria-current="true"]';
		work.current?.querySelector<HTMLButtonElement>(button)?.focus();
	}

	// "Safe 15", or only "Safe" before there are any flips
	const count = (which: List) => flips && ` ${getRows(flips, which).length}`;
	const lists: Choice<List>[] = [
		{ value: "all", label: <>All{count("all")}</> },
		...risks.map((risk) => ({
			value: risk,
			label: (
				<>
					<Mark risk={risk} />
					{RISK_NAMES[risk]}
					{count(risk)}
				</>
			),
		})),
	];

	function describeStatus(): string {
		if (problem !== null) {
			const action = flips ? "get new prices" : "find any flips";
			return `Couldn't ${action}. ${problem}`;
		}
		return flips ? "" : "Finding flips…";
	}

	return (
		<main>
			<title>Flips – OSRS item tracker</title>

			<div className="top">
				<h1>What to flip right now</h1>
				{flips && (
					<div>
						{rows.length} {rows.length === 1 ? "flip" : "flips"} for{" "}
						{formatFull(flips.budget)} gp. Prices from {time.format(flips.at)}.{" "}
						<LeftOut items={flips.leftOut} />
					</div>
				)}
				<p role="status">{describeStatus()}</p>
			</div>

			<div className="controls">
				<BudgetBox first={budget} onChange={setBudget} />
				<Choices
					title="How long a flip may take"
					choices={LENGTHS}
					picked={length}
					onPick={setLength}
				/>
				<Choices
					title="Risk"
					choices={lists}
					picked={list}
					onPick={setPickedList}
				/>
				<input
					className="filter"
					type="search"
					placeholder="Filter by name"
					aria-label="Filter by name"
					autoComplete="off"
					spellCheck={false}
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
				<Choices
					title="Row height"
					choices={ROW_HEIGHTS}
					picked={rowHeight}
					onPick={(height) => {
						setRowHeight(height);
						save("flip-rows", height);
					}}
				/>
			</div>

			<div
				ref={work}
				className={`work ${isOld ? "loading" : ""}`}
				onPointerEnter={() => setIsReading(true)}
				onPointerLeave={() => setIsReading(false)}
			>
				<div className="rows">
					{flips && (
						<FlipTable
							rows={rows}
							length={flips.length}
							isRoomy={rowHeight === "roomy"}
							pickedId={pickedId}
							onPick={pick}
						/>
					)}
					{flips && allRows.length === 0 && (
						<p>No flips fit this budget right now.</p>
					)}
					{allRows.length > 0 && rows.length === 0 && (
						<p>
							No flips match. Clear the name filter, or pick another risk or
							length.
						</p>
					)}
				</div>
				{flips && picked && (
					<FlipPanel
						ref={panel}
						flip={picked}
						length={flips.length}
						budget={flips.budget}
						at={flips.at}
						onEscape={goBackToRow}
					/>
				)}
			</div>
		</main>
	);
}

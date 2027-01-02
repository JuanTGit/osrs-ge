// What to flip right now, e.g. /?budget=10000000&length=quick

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { formatFull } from "../../client/format.js";
import { BudgetBox } from "./BudgetBox.js";
import { type Choice, Choices } from "./Choices.js";
import { useFinder } from "./Finder.js";
import { FlipPanel } from "./FlipPanel.js";
import { FlipTable } from "./FlipTable.js";
import {
	getList,
	getRows,
	getTableRows,
	LENGTHS,
	type List,
	RISK_NAMES,
	type Risk,
	type Row,
} from "./flips.js";
import { LeftOut } from "./LeftOut.js";
import { Mark } from "./Mark.js";
import { useSlots } from "./Slots.js";
import { TableControls, useRowHeight } from "./TableControls.js";
import { TourCard } from "./Tour.js";
import { useFlips } from "./useFlips.js";

// Jan 1, 4:00 PM
const time = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	hour: "numeric",
	minute: "2-digit",
});

export function FlipsPage() {
	const [address, setAddress] = useSearchParams();
	const { budget, setBudget } = useSlots();
	const finder = useFinder();
	const { length, name, sort, pickedId, pick } = finder;
	const height = useRowHeight();
	const [isReading, setIsReading] = useState(false); // the pointer is over them

	const { flips, isOld, problem } = useFlips(budget, length, isReading);

	// Keeps the address up to date, so the page can be bookmarked
	useEffect(() => {
		const query = `budget=${budget}&length=${length}`;
		if (address.toString() !== query) setAddress(query, { replace: true });
	}, [budget, length, address, setAddress]);

	const shownLength = flips?.length ?? length;
	const list = getList(finder.list, shownLength);
	const risks: Risk[] = ["safe", "risky"];
	if (shownLength === "long") risks.push("learned");

	const allRows = flips ? getRows(flips, "all") : [];
	const listRows = flips ? getRows(flips, list) : [];
	const rows = flips ? getTableRows(flips, finder) : [];

	// An item can have other numbers on another list, so this list goes first. The
	// first row is picked at the start, and when the picked one is gone. The tour
	// starts with a safe one.
	const findPicked = (rows: Row[]) => rows.find(({ id }) => id === pickedId);
	const safest = finder.tourStep > 0 && rows.find(({ risk }) => risk === "safe");
	const first = safest || rows[0];
	const picked = findPicked(listRows) ?? findPicked(allRows) ?? first;

	// It stays picked when new prices change the order
	const shownId = picked?.id ?? null;
	useEffect(() => {
		if (shownId !== null) pick({ pickedId: shownId });
	}, [shownId]);

	const work = useRef<HTMLDivElement>(null);
	const panel = useRef<HTMLElement>(null);

	// From the keyboard, the panel is next, and Escape goes back to the row. On a
	// small screen the panel is below the table, so this shows it.
	function pickRow(id: number, isKeyboard: boolean): void {
		pick({ pickedId: id });
		if (isKeyboard) panel.current?.focus();
		else panel.current?.scrollIntoView({ block: "nearest" });
	}

	function goBackToRow(): void {
		const button = '.flips [aria-current="true"]';
		work.current?.querySelector<HTMLButtonElement>(button)?.focus();
	}

	// So does coming back from another page
	useEffect(() => {
		if (pickedId !== null) goBackToRow();
	}, []);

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
					onPick={(length) => pick({ length })}
				/>
				<Choices
					title="Risk"
					choices={lists}
					picked={list}
					onPick={(list) => pick({ list })}
				/>
				<TableControls
					name={name}
					onName={(name) => pick({ name })}
					{...height}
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
							sort={sort}
							onSort={(sort) => pick({ sort })}
							length={flips.length}
							isRoomy={height.rowHeight === "roomy"}
							pickedId={picked?.id}
							onPick={pickRow}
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
						onEscape={goBackToRow}
					/>
				)}
			</div>
			{(flips || problem !== null) && <TourCard flip={picked} />}
		</main>
	);
}

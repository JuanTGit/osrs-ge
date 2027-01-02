// What a page is made of before it's built. Its titles, buttons and labels are
// the real ones, and a dashed box says what goes in each part that's still
// missing.

import { type ReactNode, useState } from "react";
import { Choices } from "./Choices.js";

const TODAYS_SITE = "http://localhost:3000"; // src/main.ts

interface OutlineTopProps {
	title: string;
	step: number; // the one in docs/redesign that builds the page
	today?: string; // the page's address on today's site, if it has one
	children: ReactNode; // what the page is for
}

export function OutlineTop({ title, step, today, children }: OutlineTopProps) {
	return (
		<div className="top">
			<h1>{title}</h1>
			<p>{children}</p>
			<p className="outline-step">
				Outline only. Step {step} builds it.{" "}
				{today && (
					<a className="more" href={TODAYS_SITE + today}>
						See today's page
					</a>
				)}
			</p>
		</div>
	);
}

interface OutlineProps {
	title: string;
	height?: number; // about what the part needs once it's built
	children: ReactNode; // what goes there
}

export function Outline({ title, height, children }: OutlineProps) {
	return (
		<section className="outline" style={{ minHeight: height }}>
			<h2>{title}</h2>
			<p>{children}</p>
		</section>
	);
}

interface OutlineChoicesProps {
	title: string; // for screen readers
	names: string[];
	first?: string; // the one that's picked at the start, if it isn't the first
}

// You can press these, but there's nothing for them to change yet
export function OutlineChoices({ title, names, first }: OutlineChoicesProps) {
	const [picked, setPicked] = useState(first ?? names[0] ?? "");
	return (
		<Choices
			title={title}
			choices={names.map((name) => ({ value: name, label: name }))}
			picked={picked}
			onPick={setPicked}
		/>
	);
}

// What every table has at the end of its controls
export function OutlineTableControls() {
	return (
		<>
			<input
				className="filter"
				type="search"
				placeholder="Filter by name"
				aria-label="Filter by name"
				autoComplete="off"
				spellCheck={false}
			/>
			<OutlineChoices title="Row height" names={["Tight", "Roomy"]} />
		</>
	);
}

interface OutlineTableProps {
	columns: Record<string, number>; // the width of each, in percent
	children: ReactNode; // what each row is, and which ones go first
}

export function OutlineTable({ columns, children }: OutlineTableProps) {
	return (
		<>
			<div className="outline-columns">
				<table className="flips">
					<thead>
						<tr>
							{Object.entries(columns).map(([title, width]) => (
								<th key={title} scope="col" style={{ width: `${width}%` }}>
									{title}
								</th>
							))}
						</tr>
					</thead>
				</table>
			</div>
			<Outline title="Rows">{children}</Outline>
		</>
	);
}

interface OutlineReceiptProps {
	lines: string[];
	each?: string; // the line that adds up the ones above it
	total?: string; // the large one at the end
}

// Labels without their numbers
export function OutlineReceipt({ lines, each, total }: OutlineReceiptProps) {
	const all = [
		...lines.map((label) => ({ label, kind: "" })),
		{ label: each, kind: "each" },
		{ label: total, kind: "total" },
	];
	return (
		<dl className="receipt">
			{all.map(
				({ label, kind }) =>
					label && (
						<div key={label} className={kind}>
							<dt>{label}</dt>
							<dd>–</dd>
						</div>
					),
			)}
		</dl>
	);
}

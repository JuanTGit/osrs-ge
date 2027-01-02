// How past flips did in the lab's tests, and how the flip finder works.

import { type ReactNode, useState } from "react";
import type { SavedTest } from "../../lab/shared/types.js";
import type { FlipLength } from "../../client/budget.js";
import { formatFull, formatGain } from "../../client/format.js";
import { Choices } from "./Choices.js";
import { useFinder } from "./Finder.js";
import { LENGTHS, RISK_NAMES, type Risk } from "./flips.js";
import { HowItWorks } from "./HowItWorks.js";
import { Mark } from "./Mark.js";
import { describeList, getTests, isBig } from "./results.js";
import { useSlots } from "./Slots.js";
import { WeekChart } from "./WeekChart.js";

type Budget = "small" | "big";

const BUDGETS: { value: Budget; label: string }[] = [
	{ value: "small", label: "Under 100M" },
	{ value: "big", label: "100M or more" },
];

// ---------- Dates ----------

const toDate = (day: string) => new Date(`${day}T00:00Z`);

const long = new Intl.DateTimeFormat("en-US", {
	dateStyle: "long",
	timeZone: "UTC",
});
const short = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	timeZone: "UTC",
});

// "February 13 – December 31, 2026"
const formatDates = ({ from, to }: SavedTest) =>
	long.formatRange(toDate(from), toDate(to));

// ---------- Numbers ----------

const percent = (part: number, whole: number) =>
	`${Math.round((part / whole) * 100)}%`;

// Gold is only in the way when a test used all of it. Offers are for whole items,
// so a little can be left.
const isUsedUp = ({ mostInUse, budget }: SavedTest) => mostInUse > budget * 0.99;

const FACTS: { name: string; show: (test: SavedTest) => ReactNode }[] = [
	{
		name: "Dates",
		show: ({ from, to }) => `${short.format(toDate(from))} – ${short.format(toDate(to))}`,
	},
	{ name: "Budget", show: ({ budget }) => formatFull(budget) },
	{ name: "Flips made", show: ({ flips }) => formatFull(flips) },
	{ name: "Flips that made money", show: ({ flipsWon }) => formatFull(flipsWon) },
	{ name: "Profit shown", show: ({ shown }) => formatFull(shown) },
	{ name: "Profit earned", show: ({ profit }) => formatFull(profit) },
	{ name: "Worst week", show: ({ worstWeek }) => formatGain(worstWeek, formatFull) },
	{ name: "Most gold in use at once", show: ({ mostInUse }) => formatFull(mostInUse) },
];

function describeEarned({ list, profit, shown }: SavedTest): string {
	if (list !== "learned") {
		return "of the profit shown was earned, since some offers fill late or not at all";
	}
	const order = profit > shown ? "more" : "less";
	return `of the profit shown was earned. That's what flips like these made before, and these made ${order}.`;
}

function Assumptions({ test }: { test: SavedTest }) {
	const { checkHours, hoursAwake, share, budget } = test;
	const often = checkHours === 1 ? "hour" : `${checkHours} hours`;
	return (
		<section>
			<h2>What the test assumes</h2>
			<ul>
				<li>
					You check your offers every {often}, {hoursAwake} hours a day.
				</li>
				<li>One in {Math.round(1 / share)} trades at your price is yours.</li>
				<li>
					{isUsedUp(test)
						? `The budget was ${formatFull(budget)} gp, and at times all of it was in use.`
						: `Gold never runs out. The budget was ${formatFull(budget)} gp.`}
				</li>
			</ul>
		</section>
	);
}

// ---------- The page ----------

export function ResultsPage() {
	const finder = useFinder();
	const slots = useSlots();

	// It opens with what you're looking at on the Flips page
	const [length, setLength] = useState<FlipLength>(finder.length);
	const [budget, setBudget] = useState<Budget>(
		isBig(slots.budget) ? "big" : "small",
	);
	const [pickedRisk, setPickedRisk] = useState<Risk>(
		finder.list === "all" ? "safe" : finder.list,
	);

	// Only long-term flips have a learned list, and tests for two budgets
	const tests = getTests(length, budget === "big" ? Infinity : 0);
	const test = tests.find(({ list }) => list === pickedRisk) ?? tests[0];
	if (!test) return null;

	const { id, list, weeks, flips, flipsWon, weeksWon, profit, shown } = test;
	const flipsName = `${describeList(list, length)} flips`;
	return (
		<main className="sheet">
			<title>Test results – OSRS item tracker</title>

			<div className="results-top">
				<div>
					<h1 aria-live="polite">
						{percent(flipsWon, flips)} of {list} flips made money
					</h1>
					<p>
						We ran the flip finder on {weeks.length} weeks of past prices, from{" "}
						{formatDates(test).replace(" – ", " to ")}, and followed the{" "}
						{flipsName} it showed, with up to 8 offers at once.
					</p>
				</div>
				<div className="results-choices">
					<Choices
						title="How long a flip may take"
						choices={LENGTHS}
						picked={length}
						onPick={setLength}
					/>
					{length === "long" && (
						<Choices
							title="Budget"
							choices={BUDGETS}
							picked={budget}
							onPick={setBudget}
						/>
					)}
					<Choices
						title="Which flips"
						choices={tests.map(({ list }) => ({
							value: list,
							label: (
								<>
									<Mark risk={list} />
									{RISK_NAMES[list]}
								</>
							),
						}))}
						picked={list}
						onPick={setPickedRisk}
					/>
				</div>
			</div>

			<dl className="figures">
				<div>
					<dt>weeks ended with a profit</dt>
					<dd>
						{weeksWon} of {weeks.length}
					</dd>
				</div>
				<div>
					<dt>of {formatFull(flips)} flips made money</dt>
					<dd>{formatFull(flipsWon)}</dd>
				</div>
				<div>
					<dt>{describeEarned(test)}</dt>
					<dd>{percent(profit, shown)}</dd>
				</div>
			</dl>

			<WeekChart
				key={id}
				label={`Profit of ${flipsName} each week. ${weeksWon} of ${weeks.length} weeks made a profit.`}
				weeks={weeks}
				from={test.from}
				to={test.to}
			/>

			<div className="results-more">
				<table>
					<thead>
						<tr>
							<th scope="col">
								{LENGTHS.find(({ value }) => value === length)?.label} flips
							</th>
							{tests.map(({ id, list }) => (
								<th key={id} scope="col">
									{RISK_NAMES[list]}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{FACTS.map(({ name, show }) => (
							<tr key={name}>
								<th scope="row">{name}</th>
								{tests.map((test) => (
									<td key={test.id}>{show(test)}</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
				<Assumptions test={test} />
			</div>

			<HowItWorks />
		</main>
	);
}

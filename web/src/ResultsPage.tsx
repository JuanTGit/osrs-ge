// How past flips did in the lab's tests. It's only an outline: step 6 in
// docs/redesign/README.md builds it, from web/src/test-results.json. The lab
// can't write that file yet.

import { useState } from "react";
import type { FlipLength } from "../../client/budget.js";
import { Choices } from "./Choices.js";
import { LENGTHS, RISK_NAMES, type Risk } from "./flips.js";
import { Mark } from "./Mark.js";
import { Outline, OutlineTop } from "./Outline.js";

const FIGURES = [
	"weeks ended with a profit",
	"flips made money",
	"of the profit shown was earned, since some offers fill late or not at all",
];

const FACTS = [
	"Flips made",
	"Flips that made money",
	"Profit shown",
	"Profit earned",
	"Worst week",
	"Most gold in use at once",
];

export function ResultsPage() {
	const [length, setLength] = useState<FlipLength>("quick");
	const [pickedRisk, setPickedRisk] = useState<Risk>("safe");

	// Only long-term flips have a learned list
	const isLong = length === "long";
	const risks: Risk[] = ["safe", "risky"];
	if (isLong) risks.push("learned");
	const risk = risks.includes(pickedRisk) ? pickedRisk : "safe";

	return (
		<main className="sheet">
			<title>Test results – OSRS item tracker</title>

			<div className="results-top">
				<OutlineTop title={`–% of ${risk} flips made money`} step={6}>
					We ran the flip finder on past prices, and followed every{" "}
					{isLong ? "long-term" : length} flip it showed.
				</OutlineTop>
				<Choices
					title="How long a flip may take"
					choices={LENGTHS}
					picked={length}
					onPick={setLength}
				/>
				<Choices
					title="Which flips"
					choices={risks.map((risk) => ({
						value: risk,
						label: (
							<>
								<Mark risk={risk} />
								{RISK_NAMES[risk]} flips
							</>
						),
					}))}
					picked={risk}
					onPick={setPickedRisk}
				/>
			</div>

			<dl className="figures">
				{FIGURES.map((label) => (
					<div key={label}>
						<dt>{label}</dt>
						<dd>–</dd>
					</div>
				))}
			</dl>

			<Outline title="Profit each week, in gp" height={280}>
				A chart with a bar for each week. Pointing at one shows its profit.
			</Outline>

			<div className="results-more">
				<table>
					<thead>
						<tr>
							<th scope="col">
								{LENGTHS.find(({ value }) => value === length)?.label} flips
							</th>
							{risks.map((risk) => (
								<th key={risk} scope="col">
									{RISK_NAMES[risk]}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{FACTS.map((fact) => (
							<tr key={fact}>
								<th scope="row">{fact}</th>
								{risks.map((risk) => (
									<td key={risk}>–</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
				<Outline title="What the test assumes">
					How often you check your offers, how many trades are yours, and the
					budget. Each test has its own dates and budget.
				</Outline>
			</div>
		</main>
	);
}

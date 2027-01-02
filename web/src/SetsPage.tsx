// Armour sets that are worth more together, or in parts. It's only an outline:
// step 9 in docs/redesign/tools.md builds it, from recipes.json there and GET
// /tools/sets, which the server doesn't have yet.

import { BudgetBox } from "./BudgetBox.js";
import {
	Outline,
	OutlineChoices,
	OutlineReceipt,
	OutlineTable,
	OutlineTableControls,
	OutlineTop,
} from "./Outline.js";
import { useSlots } from "./Slots.js";

export function SetsPage() {
	const { budget, setBudget } = useSlots();

	return (
		<main>
			<title>Item sets – OSRS item tracker</title>
			<OutlineTop title="Item sets" step={9}>
				Buy the parts, have a clerk make the set for free, and sell it for more.
				Splitting a set can pay too. Prices from –.
			</OutlineTop>

			<div className="controls">
				<BudgetBox first={budget} onChange={setBudget} />
				<OutlineChoices
					title="Build or split"
					names={["All", "Build", "Split"]}
				/>
				<OutlineChoices
					title="Return"
					names={["Any return", "5% or more", "10% or more"]}
				/>
				<OutlineTableControls />
			</div>

			<div className="work">
				<div className="rows">
					<OutlineTable
						columns={{
							Set: 25,
							"Do this": 8,
							"You pay": 11,
							"You get": 11,
							"Keep, each": 10,
							Return: 8,
							"Traded in 24h": 10,
							"Sets a day": 9,
							"In a day": 9,
						}}
					>
						Each set, built or split, whichever earns more. The most in a day
						goes first. An "i" next to "Sets a day" names the slowest step, and
						the note below says how many sets are left out and why.
					</OutlineTable>
					<p className="note">"You get" is after the 2% tax.</p>
				</div>

				<aside className="panel" aria-label="Selected set">
					<Outline title="Set name">
						How far its price can drop before you lose out.
					</Outline>
					<Outline title="Chart" height={178}>
						What the set sold for and what its parts cost over 7 days, with
						dashed lines at what you pay and what you get.
					</Outline>
					<OutlineReceipt
						lines={["Set sells at", "2% tax", "You pay for the parts"]}
						each="You keep, each"
						total="In a day"
					/>
					<Outline title="Plan">
						The gold you need, and how many sets you could do with more.
					</Outline>
					<button type="button" className="add" aria-disabled="true">
						Add parts to slots
					</button>
					<ol className="steps">
						<li>On the Grand Exchange, buy one of each part.</li>
						<li>Ask a clerk there to make the set for free.</li>
						<li>Sell the set.</li>
					</ol>
				</aside>
			</div>
		</main>
	);
}

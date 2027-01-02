// Potions that are worth more in another size. It's only an outline: step 10 in
// docs/redesign/tools.md builds it, from recipes.json there and GET
// /tools/decanting, which the server doesn't have yet.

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

export function DecantingPage() {
	const { budget, setBudget } = useSlots();

	return (
		<main>
			<title>Decanting – OSRS item tracker</title>
			<OutlineTop title="Decanting" step={10}>
				Buy a potion where each dose is cheap, have Bob Barter change its size,
				and sell it where each dose costs more. Prices from –.
			</OutlineTop>

			<div className="controls">
				<BudgetBox first={budget} onChange={setBudget} />
				<OutlineChoices
					title="Bigger or smaller"
					names={["All", "Make bigger", "Make smaller"]}
				/>
				<OutlineChoices
					title="Profit in 4 hours"
					names={["Any profit", "50K or more", "100K or more"]}
				/>
				<OutlineTableControls />
			</div>

			<div className="work">
				<div className="rows">
					<OutlineTable
						columns={{
							Potion: 24,
							Buy: 8,
							"Sell as": 8,
							"Dose costs": 11,
							"Dose sells": 11,
							"Keep, a dose": 11,
							Return: 8,
							"Buys in 4h": 10,
							"In 4 hours": 10,
						}}
					>
						Each potion, with the two sizes that earn the most. The most in 4
						hours goes first. An "i" next to "Buys in 4h" explains what limits
						it.
					</OutlineTable>
					<p className="note">
						"Dose sells" is after the 2% tax. Bob Barter stands at the Grand
						Exchange. He works for free, and charges 5 gp for each vial you're
						short.
					</p>
				</div>

				<aside className="panel" aria-label="Selected potion">
					<Outline title="Potion name">
						How far its price can drop before you lose out.
					</Outline>
					<Outline title="Price of one dose" height={138}>
						A line with a dot for each size, from 1 to 4 doses. The two you use
						are gold.
					</Outline>
					<OutlineReceipt
						lines={["You sell", "2% tax", "You buy"]}
						each="You keep, each dose"
						total="In 4 hours"
					/>
					<Outline title="Plan">
						The gold you need, and whether a dose costs less in another size.
					</Outline>
					<button type="button" className="add" aria-disabled="true">
						Add to slots
					</button>
					<ol className="steps">
						<li>Buy the potions.</li>
						<li>Ask Bob Barter to change their size. He takes noted potions.</li>
						<li>Sell the potions you get.</li>
					</ol>
				</aside>
			</div>
		</main>
	);
}

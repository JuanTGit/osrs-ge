// What to cast High Alchemy on. It's only an outline: step 8 in
// docs/redesign/tools.md builds it, from GET /tools/alching, which the server
// doesn't have yet.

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

export function AlchingPage() {
	const { budget, setBudget } = useSlots();

	return (
		<main>
			<title>Alching – OSRS item tracker</title>
			<OutlineTop title="Alching" step={8}>
				Buy an item and turn it into gold with High Alchemy. There's no buyer to
				find and no tax. Prices from –.
			</OutlineTop>

			<div className="controls">
				<BudgetBox first={budget} onChange={setBudget} />
				<OutlineChoices
					title="Members or free"
					names={["All", "Free-to-play"]}
				/>
				<OutlineChoices
					title="Profit in an hour"
					names={["Any profit", "50K or more", "100K or more"]}
				/>
				<OutlineTableControls />
			</div>

			<div className="work">
				<div className="rows">
					<OutlineTable
						columns={{
							Item: 28,
							"You pay": 10,
							"Alch pays": 10,
							"Keep, a cast": 11,
							Return: 9,
							"Buys in 4h": 10,
							"Casts an hour": 12,
							"In an hour": 10,
						}}
					>
						The 100 items that earn the most in an hour, best first. An "i" next
						to "Casts an hour" explains what limits it.
					</OutlineTable>
					<p className="note">
						"Keep" is after one nature rune. It assumes you hold a fire staff,
						so fire runes are free. You need 55 Magic.
					</p>
				</div>

				<aside className="panel" aria-label="Selected item">
					<Outline title="Item name">
						The most you can pay before it isn't worth it.
					</Outline>
					<Outline title="Chart" height={178}>
						What buyers paid and sellers got over 7 days, with dashed lines at
						what you pay and the most you can pay.
					</Outline>
					<OutlineReceipt
						lines={["Alch pays", "You pay", "Nature rune"]}
						each="You keep, each cast"
						total="In an hour"
					/>
					<Outline title="Plan">
						The gold you need, how long buying takes, and the Magic XP you get.
					</Outline>
					<button type="button" className="add" aria-disabled="true">
						Add both to slots
					</button>
					<ol className="steps">
						<li>Buy the item, and a nature rune for each cast.</li>
						<li>Take them out as notes, to carry them all.</li>
						<li>Hold a fire staff and cast High Alchemy.</li>
					</ol>
				</aside>
			</div>
		</main>
	);
}

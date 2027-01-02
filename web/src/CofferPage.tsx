// Cheap items that pay for your deaths. It's only an outline: step 11 in
// docs/redesign/tools.md builds it, from GET /tools/coffer and guide prices.
// The server doesn't have those two yet.

import {
	Outline,
	OutlineChoices,
	OutlineReceipt,
	OutlineTable,
	OutlineTableControls,
	OutlineTop,
} from "./Outline.js";

export function CofferPage() {
	return (
		<main>
			<title>Death's Coffer – OSRS item tracker</title>
			<OutlineTop title="Death's Coffer" step={11}>
				Hand Death an item and he puts 105% of its guide price toward your death
				fees. Guide prices are from –, and can change every 3 hours.
			</OutlineTop>

			<div className="controls">
				{/* It takes the place of the budget here */}
				<div className="budget">
					<label htmlFor="coffer-needs">Coffer needs</label>
					<input
						id="coffer-needs"
						type="text"
						autoComplete="off"
						spellCheck={false}
						defaultValue="500,000"
					/>
				</div>
				<OutlineChoices
					title="What to buy"
					names={["All", "Sets", "Single items"]}
				/>
				<OutlineChoices
					title="Return"
					names={["Any return", "25% or more", "50% or more"]}
					first="25% or more"
				/>
				<OutlineTableControls />
			</div>

			<div className="work">
				<div className="rows">
					<OutlineTable
						columns={{
							Item: 27,
							"You pay": 10,
							"Guide price": 10,
							"Coffer adds": 11,
							"Extra, each": 11,
							Return: 9,
							"Traded in 24h": 12,
							"Buys in 4h": 10,
						}}
					>
						Each item or set that adds more to the coffer than it costs. The
						highest return goes first. An "i" next to "Buys in 4h" explains what
						limits it, and the note below says how many items are left out and
						why.
					</OutlineTable>
					<p className="note">
						For sets, the trade count is for the part that trades least. One
						update can move a guide price by up to 20%.
					</p>
				</div>

				<aside className="panel" aria-label="Selected item">
					<Outline title="Item name">
						How far its guide price can drop before you lose out.
					</Outline>
					<Outline title="Chart" height={178}>
						What buyers paid and sellers got over 7 days, with dashed lines at
						what you pay and what the coffer adds.
					</Outline>
					<OutlineReceipt
						lines={["Coffer adds", "You pay"]}
						each="Extra, each"
						total="Extra on all"
					/>
					<Outline title="Plan">
						How many cover the fees, what they cost, and how long buying takes.
					</Outline>
					<button type="button" className="add" aria-disabled="true">
						Add to slots
					</button>
					<ol className="steps">
						<li>On the Grand Exchange, buy it or its parts.</li>
						<li>For a set, ask a clerk there to make it for free.</li>
						<li>
							Sacrifice it at Death's Office. You can't get it back, and it only
							pays death fees and boss rooms.
						</li>
					</ol>
				</aside>
			</div>
		</main>
	);
}

// What a PvP or raid kit costs, and what a death with it costs. It's only an
// outline: step 12 in docs/redesign/tools.md builds it, from GET /tools/kit and
// guide prices. The server doesn't have those two yet. Your kits will be saved
// in the browser.

import { useState } from "react";
import { BudgetBox } from "./BudgetBox.js";
import { type Choice, Choices } from "./Choices.js";
import {
	Outline,
	OutlineChoices,
	OutlineReceipt,
	OutlineTable,
	OutlineTop,
} from "./Outline.js";
import { useSlots } from "./Slots.js";

type Kind = "pvp" | "raid";

const KINDS: Choice<Kind>[] = [
	{ value: "pvp", label: "PvP kit" },
	{ value: "raid", label: "Raid kit" },
];

export function KitsPage() {
	const { budget, setBudget } = useSlots();
	const [kind, setKind] = useState<Kind>("pvp");
	const isPvp = kind === "pvp";

	return (
		<main>
			<title>Kit costs – OSRS item tracker</title>
			<OutlineTop title="Kit costs" step={12}>
				What your kit costs to buy, and what you lose if you die with it.
			</OutlineTop>

			<div className="controls">
				<BudgetBox first={budget} onChange={setBudget} />
				<Choices title="Kit" choices={KINDS} picked={kind} onPick={setKind} />
				{isPvp ? (
					<OutlineChoices
						key="skull"
						title="Skull"
						names={["Skulled", "Not skulled"]}
					/>
				) : (
					<OutlineChoices
						key="clears"
						title="Raids cleared"
						names={["Under 5 clears", "5 or more"]}
					/>
				)}
				<OutlineChoices title="Protect Item" names={["Protect Item on", "Off"]} />
				<input
					className="filter"
					type="search"
					placeholder="Add an item"
					aria-label="Add an item"
					autoComplete="off"
					spellCheck={false}
				/>
				<OutlineChoices title="Row height" names={["Tight", "Roomy"]} />
			</div>

			<div className="work">
				<div className="rows">
					<OutlineTable
						columns={{
							Item: 34,
							Amount: 9,
							"Buy now": 11,
							"If you wait": 11,
							"7 days": 9,
							Total: 13,
							[isPvp ? "If you die" : "Fee if you wipe"]: 13,
						}}
					>
						Each item in the kit, with a box to tick and an amount you can
						change.
					</OutlineTable>
					<p className="note">
						Tick what you already have. Set an amount to 0 to take an item out.{" "}
						{isPvp && "You keep the items with the highest guide price. "}
						Items you can't trade aren't counted, and some cost gp to repair.
					</p>
				</div>

				<aside className="panel" aria-label="This kit">
					<Outline title="Kit name">
						{isPvp
							? "The items you keep when you die. Your killer gets the rest."
							: "The items you keep. If the whole team dies, you pay to get the rest back."}
					</Outline>
					{isPvp && (
						<Outline title="Bar">How much of the kit you keep and lose.</Outline>
					)}
					{isPvp ? (
						<OutlineReceipt
							lines={["Kit is worth", "You keep"]}
							total="You lose if you die"
						/>
					) : (
						<OutlineReceipt
							lines={["Gear is worth"]}
							each="Supplies, each raid"
							total="Fee if your team wipes"
						/>
					)}
					<Outline title="Plan">
						{isPvp
							? "How many deaths like this your budget covers."
							: "How many raids your budget buys supplies for, and when the fee is lower."}
					</Outline>
					<h2>Still to buy</h2>
					<OutlineReceipt
						lines={["Buy it all now", "Wait for lower offers"]}
						each="Waiting saves"
					/>
					<button type="button" className="add" aria-disabled="true">
						Add to slots
					</button>
				</aside>
			</div>
		</main>
	);
}

// Everything about one item, e.g. /item?name=Abyssal%20whip. It's only an
// outline: step 4 in docs/redesign/README.md builds it. The server already
// sends all of it, from GET /items/:name and its /chart, /flip and /history.

import { Link, useSearchParams } from "react-router";
import { getItemUrl } from "../../client/page.js";
import { BudgetBox } from "./BudgetBox.js";
import {
	Outline,
	OutlineChoices,
	OutlineReceipt,
	OutlineTop,
} from "./Outline.js";
import { useSlots } from "./Slots.js";

export function ItemPage() {
	const [address] = useSearchParams();
	const name = address.get("name") || "Item page";
	const { budget, setBudget } = useSlots();

	return (
		<main className="sheet">
			<title>{`${name} – OSRS item tracker`}</title>

			<div className="item-nav">
				<Link className="button" to="/">
					Back to all flips
				</Link>
				<div>
					<span>Flip – of –</span>
					<button type="button" className="button" aria-disabled="true">
						Previous
					</button>
					<button type="button" className="button" aria-disabled="true">
						Next flip
					</button>
				</div>
			</div>

			<div className="item-main">
				<div>
					<OutlineTop title={name} step={4} today={getItemUrl(name)}>
						One item in full.
					</OutlineTop>
					<Outline title="Heart and risk">
						A heart next to the name to track it, then which list of flips it's
						on and why.
					</Outline>
					<OutlineChoices
						title="Chart period"
						names={["24 hours", "7 days", "30 days", "6 months", "1 year"]}
						first="7 days"
					/>
					<Outline title="Chart" height={440}>
						What buyers paid and sellers got, with dashed lines at your two
						offers.
					</Outline>
				</div>

				<div>
					<BudgetBox first={budget} onChange={setBudget} />
					<OutlineChoices
						title="How long a flip may take"
						names={["Quick", "Overnight", "Long term"]}
						first="Overnight"
					/>
					<h2>What to offer</h2>
					<OutlineReceipt
						lines={["Sell at", "Buy at", "2% tax"]}
						each="You keep, each"
						total="On all of them"
					/>
					<Outline title="Plan">
						How long it takes, how often flips like it made money in tests, the
						gold you need, and how many were traded. Or why it isn't a good
						flip.
					</Outline>
					<button type="button" className="add" aria-disabled="true">
						Add to slot
					</button>
				</div>
			</div>

			<div className="item-more">
				<section>
					<h2>Key info</h2>
					<OutlineReceipt
						lines={[
							"Buy price",
							"Sell price",
							"Traded in 24 hours",
							"Buy limit (4 hours)",
							"Tax",
							"Margin",
							"ROI",
							"Potential profit (full limit)",
						]}
					/>
				</section>
				<section>
					<h2>High Alchemy</h2>
					<OutlineReceipt
						lines={[
							"You get",
							"Nature rune price",
							"Profit per cast",
							"Profit per hour",
						]}
					/>
				</section>
				<Outline title="Margin" height={240}>
					A chart of what you'd keep per item after tax, for the same five
					periods.
				</Outline>
				<Outline title="Volume by price" height={240}>
					A chart of how many were traded at each price, for the same five
					periods.
				</Outline>
				<Outline title="Similar prices">
					The 6 items closest in price, with their price and its change.
				</Outline>
				<Outline title="Your saved prices">
					A table of the prices saved when you opened this page, if you track
					it.
				</Outline>
				<Outline title="Prices as a table">
					The date, buy price, sell price, margin and volume of each point on
					the chart.
				</Outline>
				<Outline title="No place in the design yet">
					Today's page also shows a large picture of the item, what it is, if
					it's for members, how much its price changed, and when it was last
					traded. Its chart can show only the buy price.
				</Outline>
			</div>
		</main>
	);
}

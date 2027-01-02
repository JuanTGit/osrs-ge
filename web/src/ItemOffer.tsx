// What to offer for an item, with your budget and the time you picked.

import { LENGTHS as ABOUT_LENGTHS } from "../../shared/budget.js";
import { formatFull } from "../../shared/format.js";
import { BudgetBox } from "./BudgetBox.js";
import { Choices } from "./Choices.js";
import { useFinder } from "./Finder.js";
import { AddButton, describeTime, Receipt } from "./FlipDetails.js";
import { LENGTHS } from "./flips.js";
import { describeResults } from "./results.js";
import { useSlots } from "./Slots.js";
import type { Advice, ItemDetails, useAdvice } from "./useItem.js";

interface ItemOfferProps {
	item: ItemDetails;
	found: ReturnType<typeof useAdvice>;
}

export function ItemOffer({ item, found }: ItemOfferProps) {
	const { budget, setBudget } = useSlots();
	const { length, pick } = useFinder();
	const { advice, isOld, problem } = found;

	return (
		<section className="item-offer" aria-label="What to offer">
			<BudgetBox first={budget} onChange={setBudget} />
			<Choices
				title="How long a flip may take"
				choices={LENGTHS}
				picked={length}
				onPick={(length) => pick({ length })}
			/>
			<p className="soft">{ABOUT_LENGTHS[length]}</p>
			<div className={`plan ${advice && isOld ? "loading" : ""}`}>
				{advice && <Plan item={item} advice={advice} />}
				{problem !== null && !advice && (
					<p role="alert">Couldn't work out what to offer. {problem}</p>
				)}
			</div>
		</section>
	);
}

interface PlanProps {
	item: ItemDetails;
	advice: Advice;
}

function Plan({ item, advice }: PlanProps) {
	const { flip, risk, reason, length, budget } = advice;
	if (!flip || !risk) {
		return (
			<>
				<h2 aria-live="polite">Not recommended</h2>
				<p>{reason}</p>
			</>
		);
	}

	const { id, name, volume } = item;
	const { amount, cost } = flip;
	const receipt = <Receipt flip={{ ...flip, id, name, risk }} />;
	const note = (
		<p className="soft">
			Your offers wait for other players, so you buy near the sell price and sell
			near the buy price. Times are estimates.
		</p>
	);

	if (amount === 0) {
		const most = length === "long" ? "a tenth" : "a quarter";
		return (
			<>
				<h2 aria-live="polite">Too expensive for this budget</h2>
				<p>
					One costs more than {most} of your budget, which is the most to put in
					one item.
				</p>
				{receipt}
				{note}
			</>
		);
	}

	return (
		<>
			<h2 aria-live="polite">
				Buy {formatFull(amount)}, then sell {amount === 1 ? "it" : "them"}
			</h2>
			{receipt}
			<p>{describeTime(flip)}</p>
			<p>{describeResults(risk, length, budget)}</p>
			<p>
				You need {formatFull(cost)} gp for this. {formatFull(volume)} were traded
				in the last 24 hours.
			</p>
			<AddButton flip={{ ...flip, id, name, risk }} length={length} />
			{note}
		</>
	);
}

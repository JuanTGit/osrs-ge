// What the panel and the item page both show of a flip.

import {
	type Flip,
	type FlipLength,
	getBuyTime,
	getSellTime,
} from "../../client/budget.js";
import { formatFull, formatGain, getTone } from "../../client/format.js";
import { type ItemFlip, RISK_NAMES, type Risk } from "./flips.js";
import { Mark } from "./Mark.js";
import { findSlot, useSlots } from "./Slots.js";

const ABOUT: Record<Risk, string> = {
	safe: "steady price, plenty of trades",
	risky: "bigger margin, but the price moves more",
	learned: "similar price drops made money before",
};

// Long-term flips get on those lists for other reasons
const ABOUT_LONG: Record<Risk, string> = {
	...ABOUT,
	safe: "cheaper than usual, steady price",
	risky: "much cheaper than usual, may not recover",
};

interface ReasonsProps {
	risks: Risk[]; // every list it's on
	length: FlipLength;
}

export function Reasons({ risks, length }: ReasonsProps) {
	const about = length === "long" ? ABOUT_LONG : ABOUT;
	return (
		<ul className="reasons">
			{risks.map((risk) => (
				<li key={risk}>
					<Mark risk={risk} />
					{RISK_NAMES[risk]}: {about[risk]}
				</li>
			))}
		</ul>
	);
}

// What you get, minus what you pay
export function Receipt({ flip }: { flip: ItemFlip }) {
	const { buyAt, sellAt, margin, amount, profit, risk } = flip;
	const tax = sellAt - buyAt - margin;

	// A learned flip can lose money at today's prices. Its profit is what flips like it
	// made once the price went back up.
	let total = `On all ${formatFull(amount)}`;
	if (amount === 1) total = "On 1";
	if (risk === "learned") total = "Flips like this made";

	return (
		<dl className="receipt">
			<div>
				<dt>Sell at</dt>
				<dd>{formatFull(sellAt)}</dd>
			</div>
			<div>
				<dt>Buy at</dt>
				<dd>−{formatFull(buyAt)}</dd>
			</div>
			<div>
				<dt>{tax === 0 ? "No tax" : "2% tax"}</dt>
				<dd>{tax === 0 ? 0 : `−${formatFull(tax)}`}</dd>
			</div>
			<div className="each">
				<dt>You keep, each</dt>
				<dd>{margin < 0 ? formatGain(margin, formatFull) : formatFull(margin)}</dd>
			</div>
			{amount > 0 && (
				<div className={`total ${getTone(profit)}`}>
					<dt>{total}</dt>
					<dd>{formatGain(profit, formatFull)}</dd>
				</div>
			)}
		</dl>
	);
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const describeTime = (flip: Flip) =>
	`${capitalize(getBuyTime(flip))} to buy, then ${getSellTime(flip)} to sell.`;

interface AddButtonProps {
	flip: ItemFlip;
	length: FlipLength;
}

export function AddButton({ flip, length }: AddButtonProps) {
	const { slots, add } = useSlots();
	const { id, name, amount, buyAt, sellAt, cost, profit } = flip;
	const slot = findSlot(slots, "flips", id);
	const free = slots.indexOf(null) + 1;
	const canAdd = slot === 0 && free > 0;

	let text = `Add to slot ${free}`;
	if (free === 0) text = "All 8 slots are full";
	if (slot > 0) text = `In slot ${slot}`;

	function press(): void {
		if (!canAdd) return;
		const offer = { id, name, length, amount, buyAt, sellAt, cost, profit };
		add({ ...offer, page: "flips", row: id, label: "" });
	}

	// Disabling the button would lose the keyboard's place
	return (
		<button
			type="button"
			className="add"
			aria-disabled={!canAdd}
			onClick={press}
		>
			{text}
		</button>
	);
}

// Everything about the picked flip: its price over the last 7 days, what you'd earn,
// how long it takes, and how often flips like it made money.

import type { Ref } from "react";
import {
	type FlipLength,
	getBuyTime,
	getSellTime,
} from "../../client/budget.js";
import { formatFull, formatGain, getTone } from "../../client/format.js";
import { getItemUrl } from "../../client/page.js";
import { RISK_NAMES, type Risk, type Row } from "./flips.js";
import { Mark } from "./Mark.js";
import { PriceChart } from "./PriceChart.js";
import { describeResults } from "./results.js";
import { findSlot, useSlots } from "./Slots.js";
import { Heart } from "./Tracking.js";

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

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// What you get, minus what you pay
function Receipt({ flip }: { flip: Row }) {
	const { buyAt, sellAt, margin, amount, profit, risk } = flip;
	const tax = sellAt - buyAt - margin;

	// A learned flip's profit is what ones like it made, not the margin on them all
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
				<dd>{formatFull(margin)}</dd>
			</div>
			<div className={`total ${getTone(profit)}`}>
				<dt>{total}</dt>
				<dd>{formatGain(profit, formatFull)}</dd>
			</div>
		</dl>
	);
}

function AddButton({ flip, length }: { flip: Row; length: FlipLength }) {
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

interface FlipPanelProps {
	ref: Ref<HTMLElement>;
	flip: Row;
	length: FlipLength;
	budget: number;
	at: number; // when its prices were fetched
	onEscape: () => void;
}

export function FlipPanel({
	ref,
	flip,
	length,
	budget,
	at,
	onEscape,
}: FlipPanelProps) {
	const { id, name, buyAt, sellAt, risk, risks } = flip;
	const about = length === "long" ? ABOUT_LONG : ABOUT;

	return (
		<aside
			ref={ref}
			className="panel"
			aria-labelledby="picked-name"
			tabIndex={-1}
			onKeyDown={(event) => {
				if (event.key === "Escape") onEscape();
			}}
		>
			<div className="panel-top">
				<h2 id="picked-name">{name}</h2>
				<Heart id={id} name={name} />
			</div>
			<ul>
				{risks.map((risk) => (
					<li key={risk}>
						<Mark risk={risk} />
						{RISK_NAMES[risk]}: {about[risk]}
					</li>
				))}
			</ul>

			<PriceChart key={id} name={name} buyAt={buyAt} sellAt={sellAt} at={at} />
			<Receipt flip={flip} />
			<p>
				{capitalize(getBuyTime(flip))} to buy, then {getSellTime(flip)} to sell.
			</p>
			<p>{describeResults(risk, length, budget)}</p>

			<div className="panel-buttons">
				<AddButton flip={flip} length={length} />
				<a href={getItemUrl(name)}>Full page</a>
			</div>
		</aside>
	);
}

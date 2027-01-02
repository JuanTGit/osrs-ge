// The strip at the bottom of every page: your 8 offer slots, and what they add up to.

import {
	formatBrief,
	formatFull,
	formatGain,
	getTone,
} from "../../client/format.js";
import { type Offer, useSlots } from "./Slots.js";

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

// There's no room for all of this in a slot, so it shows when you point at one
function describeOffer({ name, amount, buyAt, sellAt }: Offer): string {
	const buy = `${name}: buy ${formatFull(amount)} at ${formatFull(buyAt)}`;
	return sellAt === null ? buy : `${buy}, then sell at ${formatFull(sellAt)}`;
}

interface FilledSlotProps {
	offer: Offer;
	number: number;
	onEmpty: () => void;
}

function FilledSlot({ offer, number, onEmpty }: FilledSlotProps) {
	const { name, amount, buyAt, sellAt, profit, label } = offer;
	return (
		<li title={describeOffer(offer)}>
			<p>{name}</p>
			<p className="slot-offer">
				{formatFull(amount)} at {formatFull(buyAt)}
				{sellAt !== null && <span> → {formatFull(sellAt)}</span>}
			</p>
			<div>
				<span className={label ? "" : getTone(profit)}>
					{label || formatGain(profit, formatFull)}
				</span>
				<button
					type="button"
					aria-label={`Empty slot ${number}`}
					title="Empty this slot"
					onClick={onEmpty}
				>
					<svg viewBox="0 0 9 9" aria-hidden="true">
						<path d="M1 1l7 7M8 1L1 8" />
					</svg>
				</button>
			</div>
		</li>
	);
}

export function SlotStrip() {
	const { budget, slots, empty } = useSlots();
	const offers = slots.filter((offer) => offer !== null);
	const used = sum(offers.map(({ cost }) => cost));
	const profit = sum(offers.map(({ profit }) => profit));
	const left = budget - used;

	return (
		<section className="slots" aria-label="Your 8 offer slots">
			<div role="status">
				<p>
					{offers.length} of {slots.length} slots, {formatBrief(used)} gp used
				</p>
				<p className={`slots-profit ${getTone(profit)}`}>
					{formatGain(profit, formatFull)} gp
				</p>
				<p>
					{formatBrief(Math.abs(left))} gp {left < 0 ? "over budget" : "left"}
				</p>
			</div>
			<ol>
				{slots.map((offer, i) =>
					offer ? (
						<FilledSlot
							key={i}
							offer={offer}
							number={i + 1}
							onEmpty={() => empty(i)}
						/>
					) : (
						<li key={i} className="empty">
							Slot {i + 1}
						</li>
					),
				)}
			</ol>
		</section>
	);
}

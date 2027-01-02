// What's below the offer on the item page: its prices now, High Alchemy, what it is,
// and items that cost about the same.

import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import {
	formatFull,
	formatGain,
	formatMove,
	formatPercent,
	getTone,
} from "../../shared/format.js";
import type { MarketItem } from "../../shared/items.js";
import { getImageUrl, getItemUrl } from "../../shared/page.js";
import { ItemIcon } from "./ItemIcon.js";
import type { ItemDetails } from "./useItem.js";

interface FactProps {
	label: ReactNode;
	children: string;
	tone?: string;
}

const Fact = ({ label, children, tone = "" }: FactProps) => (
	<div>
		<dt>{label}</dt>
		<dd className={tone}>{children}</dd>
	</div>
);

// An amount that you earn, or lose
const Gain = ({ label, value }: { label: string; value: number | null }) => (
	<Fact label={label} tone={getTone(value)}>
		{formatGain(value, formatFull)}
	</Fact>
);

export function KeyInfo({ item }: { item: ItemDetails }) {
	const { high, low, volume, limit, tax, margin, roi, profit } = item;
	return (
		<section aria-label="Key info">
			<h2>Key info</h2>
			<dl className="facts">
				<Fact label="Buy price">{formatFull(high)}</Fact>
				<Fact label="Sell price">{formatFull(low)}</Fact>
				<Fact label="Traded in 24 hours">{formatFull(volume)}</Fact>
				<Fact label="Buy limit (4 hours)">{formatFull(limit)}</Fact>
				<Fact label="Tax">{formatFull(tax)}</Fact>
				<Gain label="Margin" value={margin} />
				<Fact label="ROI" tone={getTone(roi)}>
					{formatPercent(roi)}
				</Fact>
				<Gain label="Potential profit (full limit)" value={profit} />
			</dl>
		</section>
	);
}

const NATURE_RUNE = "Nature rune";

export function Alchemy({ item }: { item: ItemDetails }) {
	const { highalch, natureRune, alchProfit, alchPerHour } = item;
	if (highalch === null) return null; // it can't be alched

	const rune = (
		<Link className="more" to={getItemUrl(NATURE_RUNE)}>
			{NATURE_RUNE} price
		</Link>
	);
	return (
		<section aria-label="High Alchemy">
			<h2>High Alchemy</h2>
			<dl className="facts">
				<Fact label="You get">{formatFull(highalch)}</Fact>
				<Fact label={rune}>{formatFull(natureRune)}</Fact>
				<Gain label="Profit per cast" value={alchProfit} />
				<Gain label="Profit per hour" value={alchPerHour} />
			</dl>
		</section>
	);
}

// ---------- What it is ----------

// The wiki has a large picture of most items. The other ones show their small icon.
function Picture({ item }: { item: ItemDetails }) {
	const [hasLarge, setHasLarge] = useState(true);
	return (
		<img
			className={hasLarge ? "" : "small"}
			src={getImageUrl(hasLarge ? `${item.name} detail.png` : item.icon)}
			alt="" // the name is at the top
			onError={() => setHasLarge(false)}
		/>
	);
}

export function AboutItem({ item }: { item: ItemDetails }) {
	const { id, examine, members } = item;
	return (
		<section aria-label="About this item">
			<h2>About this item</h2>
			<div className="about">
				<Picture key={id} item={item} />
				<p>
					{examine} {members ? "Members only." : "Free to play."}
				</p>
			</div>
		</section>
	);
}

export function SimilarItems({ items }: { items: MarketItem[] }) {
	if (items.length === 0) return null;
	return (
		<section aria-label="Similar prices">
			<h2>Similar prices</h2>
			<ul className="similar">
				{items.map(({ id, name, icon, price, changePercent }) => (
					<li key={id}>
						<Link to={getItemUrl(name)}>
							<ItemIcon file={icon} />
							{name}
						</Link>
						<span>{price === null ? "Price unknown" : formatFull(price)}</span>
						<span>{formatMove(changePercent)}</span>
					</li>
				))}
			</ul>
		</section>
	);
}

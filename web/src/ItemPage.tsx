// Everything about one item, e.g. /item?name=Abyssal%20whip

import { type ReactNode, useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import { getItemUrl } from "../../shared/page.js";
import { useFinder } from "./Finder.js";
import { Reasons } from "./FlipDetails.js";
import { type FoundFlips, getTableRows, type Risk, type Row } from "./flips.js";
import { MarginChart, PastPrices, VolumeChart } from "./ItemCharts.js";
import { AboutItem, Alchemy, KeyInfo, SimilarItems } from "./ItemFacts.js";
import { ItemOffer } from "./ItemOffer.js";
import { SavedPrices } from "./SavedPrices.js";
import { useSlots } from "./Slots.js";
import { Heart } from "./Tracking.js";
import { useFlips } from "./useFlips.js";
import { type ItemDetails, useAdvice, useItem } from "./useItem.js";

export function ItemPage() {
	const [address] = useSearchParams();
	const name = address.get("name");
	if (name) return <Item name={name} />;

	return (
		<main className="sheet">
			<title>Items – OSRS item tracker</title>
			<div className="top">
				<h1>No item picked</h1>
				<p>Search for an item to see its prices.</p>
			</div>
		</main>
	);
}

function Item({ name }: { name: string }) {
	const { budget } = useSlots();
	const { flips } = useFlips(budget, useFinder().length);
	const { data: item, isOld, problem } = useItem(name);

	function describeStatus(): string {
		if (problem !== null) {
			return `Couldn't ${item ? "get new prices" : "open this item"}. ${problem}`;
		}
		return item ? "" : "Loading…";
	}

	return (
		<main className="sheet">
			<title>{`${item?.name ?? name} – OSRS item tracker`}</title>
			<ItemNav
				name={item && !isOld ? item.name : name}
				flips={flips}
				status={describeStatus()}
			/>
			{item ? (
				<div className={isOld ? "loading" : ""}>
					<Details item={item} flips={flips} />
				</div>
			) : (
				<div className="item-name">
					<h1>{name}</h1>
				</div>
			)}
		</main>
	);
}

// ---------- Going through the flips ----------

interface FlipLinkProps {
	flip: Row | undefined; // nothing when there aren't any
	children: ReactNode;
}

function FlipLink({ flip, children }: FlipLinkProps) {
	return flip ? (
		<Link className="button" to={getItemUrl(flip.name)}>
			{children}
		</Link>
	) : (
		<span className="button" aria-disabled="true">
			{children}
		</span>
	);
}

interface ItemNavProps {
	name: string; // of the item on this page
	flips: FoundFlips | null;
	status: string;
}

// They're in the order of the table, with its filters. After the last one comes the
// first one again.
function ItemNav({ name, flips, status }: ItemNavProps) {
	const finder = useFinder();
	const rows = flips ? getTableRows(flips, finder) : [];
	const index = rows.findIndex((row) => row.name === name);
	const id = rows[index]?.id;

	// It's also the one that's picked when you go back to the table
	useEffect(() => {
		if (id !== undefined) finder.pick({ pickedId: id });
	}, [id]);

	return (
		<div className="item-nav">
			<Link className="button" to="/">
				Back to all flips
			</Link>
			<p role="status">{status}</p>
			<div>
				{id !== undefined && (
					<span>
						Flip {index + 1} of {rows.length}
					</span>
				)}
				<FlipLink flip={rows.at(Math.max(index, 0) - 1)}>Previous</FlipLink>
				<FlipLink flip={rows[(index + 1) % rows.length]}>Next flip</FlipLink>
			</div>
		</div>
	);
}

// ---------- The item ----------

interface DetailsProps {
	item: ItemDetails;
	flips: FoundFlips | null;
}

function Details({ item, flips }: DetailsProps) {
	const { id, name } = item;
	const { budget } = useSlots();
	const { length } = useFinder();
	const found = useAdvice(name, budget, length);
	const { advice } = found;

	// The offer is for the first list it's on. It can be on the learned one too.
	const risks = new Set<Risk>(advice?.risk ? [advice.risk] : []);
	const isLearned = flips?.learned.some((flip) => flip.id === id);
	if (advice?.risk && flips?.length === advice.length && isLearned) {
		risks.add("learned");
	}

	return (
		<>
			<div className="item-main">
				<div>
					<div className="item-name">
						<h1>{name}</h1>
						<Heart id={id} name={name} />
					</div>
					<Reasons risks={[...risks]} length={advice?.length ?? length} />
					<PastPrices item={item} offer={advice?.flip ?? null} />
				</div>
				<ItemOffer item={item} found={found} />
			</div>

			<div className="item-more">
				<KeyInfo item={item} />
				<div>
					<Alchemy item={item} />
					<AboutItem item={item} />
				</div>
				<MarginChart item={item} />
				<VolumeChart item={item} />
				<SimilarItems items={item.similar} />
				<SavedPrices key={id} id={id} name={name} />
			</div>
		</>
	);
}

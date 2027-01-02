// The prices that were saved when you opened the page of an item you track.

import { useEffect, useState } from "react";
import { formatFull } from "../../client/format.js";
import { api, errorText } from "../../client/page.js";
import { useIsTracked } from "./Tracking.js";

// A row from the PriceHistory table
interface SavedPrice {
	high: number;
	low: number;
	createdAt: string;
}

const date = new Intl.DateTimeFormat("en-US", {
	dateStyle: "medium",
	timeStyle: "short",
});

interface SavedPricesProps {
	id: number;
	name: string;
}

export function SavedPrices({ id, name }: SavedPricesProps) {
	const isTracked = useIsTracked(id);
	const [saved, setSaved] = useState<SavedPrice[]>([]);
	const [note, setNote] = useState("");

	useEffect(() => {
		if (isTracked === null) return; // not known yet
		let isLatest = true;

		async function load(): Promise<void> {
			const path = `/items/${encodeURIComponent(name)}`;
			try {
				// Asking for the price saves it, if it has changed since last time
				if (isTracked) await api(`${path}/price`);
				const saved = await api<SavedPrice[]>(`${path}/history`);
				if (!isLatest) return;
				setSaved(saved);
				setNote(
					isTracked
						? "A price is saved when you open this page and it has changed."
						: "Track this item to save its price each time you open this page.",
				);
			} catch (error) {
				if (!isLatest) return;
				setNote(`Couldn't load your saved prices. ${errorText(error)}`);
			}
		}

		// While developing, React starts every effect twice. Waiting for that keeps the
		// same price from being saved twice.
		const timer = setTimeout(load, 0);
		return () => {
			isLatest = false;
			clearTimeout(timer);
		};
	}, [name, isTracked]);

	return (
		<section aria-label="Your saved prices">
			<h2>Your saved prices</h2>
			<p className="soft">{note}</p>
			{saved.length > 0 && (
				<div
					className="prices"
					tabIndex={0}
					role="region"
					aria-label="Saved prices"
				>
					<table>
						<thead>
							<tr>
								<th scope="col">Saved</th>
								<th scope="col">Buy price</th>
								<th scope="col">Sell price</th>
							</tr>
						</thead>
						<tbody>
							{saved.map(({ createdAt, high, low }) => (
								<tr key={createdAt}>
									<th scope="row">{date.format(new Date(createdAt))}</th>
									<td>{formatFull(high)}</td>
									<td>{formatFull(low)}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</section>
	);
}

// Everything about the picked flip: its price over the last 7 days, what you'd earn,
// how long it takes, and how often flips like it made money.

import type { Ref } from "react";
import { Link } from "react-router";
import type { FlipLength } from "../../shared/budget.js";
import { getItemUrl } from "../../shared/page.js";
import { AddButton, describeTime, Reasons, Receipt } from "./FlipDetails.js";
import type { Row } from "./flips.js";
import { PriceChart } from "./PriceChart.js";
import { describeResults } from "./results.js";
import { Heart } from "./Tracking.js";
import { useSeries } from "./useItem.js";

interface FlipPanelProps {
	ref: Ref<HTMLElement>;
	flip: Row;
	length: FlipLength;
	budget: number;
	onEscape: () => void;
}

export function FlipPanel({
	ref,
	flip,
	length,
	budget,
	onEscape,
}: FlipPanelProps) {
	const { id, name, risk, risks } = flip;
	const chart = useSeries(name, "7d");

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
			<Reasons risks={risks} length={length} />

			<PriceChart key={id} name={name} chart={chart} offer={flip} />
			<Receipt flip={flip} />
			<p>{describeTime(flip)}</p>
			<p>{describeResults(risk, length, budget)}</p>

			<div className="panel-buttons">
				<AddButton flip={flip} length={length} />
				<Link to={getItemUrl(name)}>Full page</Link>
			</div>
		</aside>
	);
}

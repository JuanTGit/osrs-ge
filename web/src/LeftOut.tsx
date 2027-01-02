// "45 more left out" opens the list of those items, with the reason for each.

import { Link } from "react-router";
import { formatFull } from "../../client/format.js";
import { getItemUrl } from "../../client/page.js";
import type { Flips } from "./flips.js";

export function LeftOut({ items }: { items: Flips["leftOut"] }) {
	if (items.length === 0) return null;

	return (
		<>
			<button type="button" className="more" popoverTarget="left-out">
				{formatFull(items.length)} more left out
			</button>{" "}
			because someone may be manipulating {items.length === 1 ? "it" : "them"}.
			<div id="left-out" popover="auto">
				<div className="left-out-top">
					<h2>Left out</h2>
					<button
						type="button"
						popoverTarget="left-out"
						popoverTargetAction="hide"
					>
						Close
					</button>
				</div>
				<ul>
					{items.map(({ id, name, reason }) => (
						<li key={id}>
							<Link to={getItemUrl(name)}>{name}</Link>
							<span>{reason}</span>
						</li>
					))}
				</ul>
			</div>
		</>
	);
}

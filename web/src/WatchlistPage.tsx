// The items you track. It's only an outline: step 5 in docs/redesign/README.md
// builds it, from GET /tracked. It has no picture, so this layout is only a
// suggestion.

import { OutlineTable, OutlineTableControls, OutlineTop } from "./Outline.js";

export function WatchlistPage() {
	return (
		<main>
			<title>Watchlist – OSRS item tracker</title>
			<OutlineTop title="Watchlist" step={5} today="/">
				The items you gave a heart.
			</OutlineTop>

			<div className="controls">
				<OutlineTableControls />
			</div>

			<div className="work">
				<div className="rows">
					<OutlineTable columns={{ Item: 50, Price: 25, "Change %": 25 }}>
						Each item you track, the newest first, with its heart to stop
						tracking it. Clicking one opens its page. Without any, this says how
						to add one.
					</OutlineTable>
				</div>
			</div>
		</main>
	);
}

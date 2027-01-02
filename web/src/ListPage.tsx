// The highlights of the market, e.g. /list?type=gainers. It's only an outline:
// step 5 in docs/redesign/README.md builds it. The server already sends all of
// it, from GET /market and GET /market/:type. It has no picture, so this layout
// is only a suggestion.

import { Link, useSearchParams } from "react-router";
import { OutlineTable, OutlineTableControls, OutlineTop } from "./Outline.js";

// The server sends these too
const LISTS = {
	gainers: "Top gainers",
	losers: "Top losers",
	"high-volume": "High volume profit",
	margins: "Largest margins",
	profitable: "Most profitable",
	f2p: "Most profitable F2P",
	"tax-free": "Tax-free profit",
	expensive: "Most expensive",
	alchs: "Profitable alchs",
};

export function ListPage() {
	const [address] = useSearchParams();
	const picked = address.get("type") ?? "gainers";

	return (
		<main>
			<title>Market lists – OSRS item tracker</title>
			<OutlineTop title="Market lists" step={5} today={`/list?type=${picked}`}>
				– gp traded in the last 24 hours. – items are rising, and – are falling.
			</OutlineTop>

			<div className="controls">
				<nav className="choices" aria-label="Lists">
					{Object.entries(LISTS).map(([type, title]) => (
						<Link
							key={type}
							to={`/list?type=${type}`}
							aria-current={type === picked ? "page" : undefined}
						>
							{title}
						</Link>
					))}
				</nav>
				<OutlineTableControls />
			</div>

			<div className="work">
				<div className="rows">
					<OutlineTable
						columns={{
							Item: 24,
							Price: 10,
							Change: 10,
							"Change %": 9,
							Margin: 10,
							ROI: 9,
							Profit: 10,
							Volume: 9,
							Limit: 9,
						}}
					>
						The first 100 items on the list, and what the list is about.
						Clicking one opens its page. The alching list has the profit per
						cast and per hour in place of the margin, ROI and profit.
					</OutlineTable>
				</div>
			</div>
		</main>
	);
}

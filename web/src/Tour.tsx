// Shows you around the Flips page in 4 steps. Each one is a card next to the part it's
// about, with the numbers of the flip in the panel. That's the best safe one, unless
// you pick another. `data-tour` in App.tsx and style.css mark that part.

import { type ReactNode, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { formatFull } from "../../client/format.js";
import { useFinder } from "./Finder.js";
import type { Row } from "./flips.js";

const BUTTON = "take-tour";

export function TourButton() {
	const { list, tourStep, pick } = useFinder();
	const { pathname } = useLocation();
	const navigate = useNavigate();

	// Starts with a table that has safe flips in it, and the best ones at the top
	function start(): void {
		if (pathname !== "/") navigate("/");
		pick({
			tourStep: 1,
			list: list === "safe" ? "safe" : "all",
			name: "",
			sort: null,
			pickedId: null,
		});
	}

	// Another page ends it
	const before = useRef(pathname);
	useEffect(() => {
		const hasLeft = before.current === "/" && pathname !== "/";
		before.current = pathname;
		if (hasLeft && tourStep > 0) pick({ tourStep: 0 });
	}, [pathname]);

	return (
		<button id={BUTTON} type="button" className="button" onClick={start}>
			Take the tour
		</button>
	);
}

// ---------- The steps ----------

interface Step {
	title: string;
	part: string; // what it's about
	text: (flip: Row) => ReactNode;
}

const STEPS: Step[] = [
	{
		title: "Start with a row",
		part: ".flips tr:has([aria-current='true'])",
		text: ({ amount, buyAt, sellAt }) => (
			<>
				Each row is an item to buy low and sell high in the game's market. This one
				says: buy {formatFull(amount)} at {formatFull(buyAt)} coins
				{amount === 1 ? ", then sell it" : " each, then sell them"} at{" "}
				{formatFull(sellAt)}.
			</>
		),
	},
	{
		title: "See the gap",
		part: ".panel .price-chart",
		text: () =>
			"Blue is what buyers pay. Pink is what sellers get. The dashed lines are your two offers, and the profit comes from the gap between them.",
	},
	{
		title: "Count the profit",
		part: ".panel .receipt",
		text: describeProfit,
	},
	{
		title: "Fill a slot",
		part: ".slots",
		text: () =>
			"You can have up to 8 offers open at once. Add this flip to a slot, and the strip adds up the gold you use and the profit you expect.",
	},
];

function describeProfit(flip: Row): string {
	const { buyAt, sellAt, margin, amount, profit, risk } = flip;
	const tax =
		sellAt - buyAt === margin
			? "The game doesn't tax this item, so"
			: "The game takes 2% of each sale. After that";

	// Its profit isn't what it would make at these prices: see Receipt
	if (risk === "learned") {
		return `Most items have a 2% tax on each sale. Flips like this one made ${formatFull(profit)} coins on average, after tax.`;
	}
	if (amount === 1) return `${tax} you keep ${formatFull(margin)} coins.`;
	return `${tax} you keep ${formatFull(margin)} coins on each item, or ${formatFull(profit)} on all of them.`;
}

// ---------- The card ----------

interface TourCardProps {
	flip: Row | undefined; // the one in the panel
}

export function TourCard({ flip }: TourCardProps) {
	const { tourStep, pick } = useFinder();
	const next = useRef<HTMLButtonElement>(null);
	const step = STEPS[tourStep - 1];
	const hasFlip = flip !== undefined;

	// On a small screen the card is at the bottom, so its part goes to the top
	useEffect(() => {
		const isSmall = matchMedia("(width < 900px)").matches;
		const part = step && document.querySelector(step.part);
		part?.scrollIntoView({ block: isSmall ? "start" : "nearest" });
		next.current?.focus({ preventScroll: true });
	}, [step, hasFlip]);

	if (!step) return null;

	function close(): void {
		pick({ tourStep: 0 });
		document.getElementById(BUTTON)?.focus({ preventScroll: true });
	}

	const isLast = tourStep === STEPS.length;
	return (
		<div
			className={`tour ${flip ? "" : "empty"}`}
			role="dialog"
			aria-labelledby="tour-title"
			onKeyDown={(event) => {
				if (event.key === "Escape") close();
			}}
		>
			{flip ? (
				<>
					<p className="tour-step">
						{tourStep} of {STEPS.length}
					</p>
					<h2 id="tour-title">{step.title}</h2>
					<p id="tour-text">{step.text(flip)}</p>
				</>
			) : (
				<>
					<h2 id="tour-title">There's nothing to show yet</h2>
					<p id="tour-text">
						The tour needs a flip. Try another budget or length, or come back when
						the prices are there.
					</p>
				</>
			)}
			<div>
				{flip && (
					// Another one for each step, so that screen readers read the new text
					<button
						key={tourStep}
						ref={next}
						type="button"
						className="tour-next"
						aria-describedby="tour-title tour-text"
						onClick={() => (isLast ? close() : pick({ tourStep: tourStep + 1 }))}
					>
						{isLast ? "Done" : "Next"}
					</button>
				)}
				<button type="button" ref={flip ? null : next} onClick={close}>
					Close
				</button>
			</div>
		</div>
	);
}

// Shows you around the Flips page. It's only an outline: step 6 in
// docs/redesign/README.md builds it. Then it goes through these one at a time,
// next to the part each is about, with the numbers of the best safe flip.

const STEPS = [
	{ title: "Start with a row", about: "What to buy, and what to sell it for." },
	{
		title: "See the gap",
		about: "What buyers pay, what sellers get, and your two offers on the chart.",
	},
	{
		title: "Count the profit",
		about: "What you keep after the 2% tax, on one and on all of them.",
	},
	{
		title: "Fill a slot",
		about: "The gold you use and the profit you expect, in the strip below.",
	},
];

export function Tour() {
	return (
		<>
			<button type="button" className="button" popoverTarget="tour">
				Take the tour
			</button>
			<div id="tour" popover="auto">
				<p>Outline only. Step 6 builds it.</p>
				<h2>The tour's 4 steps</h2>
				<ol className="steps">
					{STEPS.map(({ title, about }) => (
						<li key={title}>
							<b>{title}</b>
							<br />
							{about}
						</li>
					))}
				</ol>
				<button type="button" popoverTarget="tour" popoverTargetAction="hide">
					Close
				</button>
			</div>
		</>
	);
}

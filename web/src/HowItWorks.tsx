// What to know about the flips, and how the flip finder picks them.

export function HowItWorks() {
	return (
		<section className="how">
			<h2>How it works</h2>
			<ul>
				<li>
					Your offers wait for other players, so you buy near the sell price and
					sell near the buy price. The prices here are a little better than what
					others usually offer, so that yours are filled first.
				</li>
				<li>
					Amounts are small enough to sell again in time, and never take more than
					a quarter of your budget, or a tenth for long-term flips. That's why a
					bigger budget often doesn't change them.
				</li>
				<li>
					Long-term items can wait in your bank until their price is close to what
					you want, so they don't take up an offer slot.
				</li>
				<li>
					Items over 1M are rarely listed, except under learned flips. The 2% tax
					is usually more than the gap between their prices.
				</li>
				<li>
					Learned flips are price drops like ones that made money before, going by
					almost a year of past prices. The profit is what those made on average,
					whether the price recovered or not.
				</li>
				<li>
					They come from a new lesson every 4 weeks, which the flip lab makes when
					you open it. An item can be on that list and another one.
				</li>
				<li>
					Each row stands on its own, so pick the ones you like. The first ones
					earn the most for the money and the offer slot they take up.
				</li>
				<li>
					Times are estimates. In tests, about 2 in 3 flips were done within the
					time shown.
				</li>
				<li>
					Looking more often earns more. In tests, overnight flips made about half
					as much again with a look every 4 hours instead of every 12.
				</li>
			</ul>
		</section>
	);
}

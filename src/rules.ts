// Every number the flip finder goes by, in one place. They're the ones that did
// best when tried out on past trades. The flip lab (see /lab) uses them too, and
// can try out other ones without changing the site.

// What a number has to be: at least `min`, and less than `max`
export interface Range {
	min?: number;
	max?: number;
}

// What it has to be to get on each list. Without `risky` or `learned`, it's the
// same as for the one before it. Only long-term flips have a learned list.
const needs = (safe: Range, risky: Range = safe, learned: Range = risky) => ({
	safe,
	risky,
	learned,
});

export type Needs = ReturnType<typeof needs>;

// Signs that someone may be manipulating an item, from comparing its last day
// with the week before: 1 is the same as usual, and 2 is twice as much
const ODD = {
	weekTraded: needs({ min: 0.5 }), // the part of that week in which it was traded
	usualPrice: needs({ max: 1.3 }),
	usualTrades: needs({ max: 3 }),
	busiestHour: needs({ max: 0.5 }), // its share of the day's trades
	usualGap: needs({ max: 3 }), // the gap between the buy and sell price
};

// Quick and overnight flips
const DAY = {
	trades: needs({ min: 100 }), // in the last 24 hours
	hoursTraded: needs({ min: 20 }, { min: 12 }), // both ways, of those 24
	hoursAgo: needs({ max: 1 }), // since it was last traded both ways
	margin: needs({ min: 0.02 }, { min: 0.05 }), // as a share of what you pay
	fall: needs({ max: 1 }), // in the last 6 hours, in margins
	losingHours: needs({ max: 0.01 }, { max: 0.334 }), // the share without a profit
	movement: needs({ max: 0.6 }, { max: 2 }), // how much its price moves, in margins
	amount: needs({ min: 1 }), // how many you can expect to buy and sell again
	...ODD,

	// Safe flips have to be close to their usual week
	usualPrice: needs({ min: 0.85, max: 1.15 }, { max: 1.3 }),
	usualTrades: needs({ max: 2 }, { max: 3 }),
	busiestHour: needs({ max: 0.2 }, { max: 0.5 }),
	usualGap: needs({ max: 2 }, { max: 3 }),
};

// Long-term flips. The learned list leaves most of this to what was learned from
// past price drops, and only keeps what guards against rare or odd items.
const ANY: Range = {};
const LONG = {
	daysTraded: needs({ min: 15 }), // of the 20 before yesterday
	tradesPerDay: needs({ min: 25 }), // bought or sold, whichever is less
	goldPerDay: needs({ min: 2_000_000 }), // what those are worth
	hoursAgo: needs({ max: 6 }),
	price: needs(
		{ min: 10_000, max: 1_000_000 },
		{ min: 10_000, max: 1_000_000 },
		{ min: 1_000 },
	),
	// Below its usual price
	dip: needs({ min: 0.04, max: 0.2 }, { min: 0.06, max: 0.3 }, { min: 0.01 }),
	swing: needs({ max: 0.3 }, { max: 0.5 }, ANY), // from its lowest to its highest price
	trend: needs({ max: 0.1 }, ANY), // how much it rose or fell over those days
	gap: needs({ min: 0.02 }, { min: 0.01 }, ANY), // what you'd keep if it never recovers
	margin: needs({ min: 0.01 }, { min: 0.01 }, ANY),
	expected: needs(ANY, ANY, { min: 0.04 }), // what flips like this made before
	amount: needs({ min: 1 }),
	...ODD,
};

export const RULES = {
	slots: 8, // how many offers you can have at once
	yourTrades: 1 / 8, // how many of the trades at your price are yours

	// budgetShare: the most of your budget to put in one item
	// tradeHours: buys only what's traded in this many hours, so that it can be
	// sold again in time
	// giveUp: how much of the gap between its prices to offer on each side, so
	// that yours is filled first
	quick: { budgetShare: 1 / 4, tradeHours: 1, giveUp: 0.1, checks: DAY },
	overnight: { budgetShare: 1 / 4, tradeHours: 2, giveUp: 0.1, checks: DAY },

	long: {
		// Some of these don't work out, so they're spread over more items. And the
		// more gold waits in one item, the less it earns.
		budgetShare: 1 / 10,
		goldPerItem: 10_000_000,
		sellAt: 0.98, // of its usual price
		days: 14, // how long to wait for that
		checks: LONG,
	},
};

export type Rules = typeof RULES;
export type FlipLength = "quick" | "overnight" | "long";
export type CheckName = keyof typeof DAY | keyof typeof LONG;

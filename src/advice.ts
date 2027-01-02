// Works out what to offer when flipping an item, and whether it's worth it. You
// buy near the price sellers get, then sell near the price buyers pay.

import { describeDrop, getExpected } from "./learned.js";
import {
	type CheckName,
	type FlipLength,
	type Needs,
	type Range,
	RULES,
	type Rules,
} from "./rules.js";
import { getMargin, getTax } from "./tax.js";
import {
	average,
	compareWithWeek,
	getAllVolume,
	getAverage,
	getMiddle,
	getMiddles,
	getNewestPrice,
	getSide,
	getVolume,
	median,
	type Trades,
} from "./trades.js";

// The prices to offer for one item
export interface Offer {
	buyAt: number;
	sellAt: number;
	margin: number; // what you keep per item, after tax
	most: number; // the most you can expect to buy and sell again
	// How many you can expect to buy and sell every hour. Null for long-term
	// flips, which wait for the price to rise.
	buysPerHour: number | null;
	sellsPerHour: number | null;
}

// Something the item was judged on
export interface Check {
	name: CheckName;
	value: number; // NaN when it isn't known
	reason: string; // why the item isn't recommended, if this is what fails
	isOdd: boolean; // failing it means that someone may be manipulating the item
}

export interface Advice {
	offer: Offer | null; // null when there's no price to go by
	risk: "safe" | "risky" | null; // null when it isn't recommended
	reason: string | null; // why it isn't
	isOdd: boolean; // it only isn't because someone may be manipulating it
	// What flips like this made before, as a share of what they cost. Null when it
	// isn't on the learned list. It can be on that one and another.
	expected: number | null;
	checks: Check[];
}

type Opinion = Pick<Advice, "offer" | "checks">;

// ---------- Which prices to offer ----------

// What an item costs right now, and what it cost on average in the last 24 hours
export function describeDay({ latest, hours }: Trades) {
	const latestHigh = latest?.high ?? NaN;
	const latestLow = latest?.low ?? NaN;
	const averageHigh = getAverage(getSide(hours, "high"));
	const averageLow = getAverage(getSide(hours, "low"));

	return {
		latestHigh,
		latestLow,
		averageHigh,
		averageLow,
		// Whichever is safer, so that one odd trade can't make a flip look good
		safeHigh: Math.min(latestHigh, averageHigh),
		safeLow: Math.max(latestLow, averageLow),
	};
}

// Quick and overnight: offers a little better than the safer prices, so that
// yours is filled first
export function createDayOffer(
	trades: Trades,
	length: "quick" | "overnight",
	rules: Rules,
): Offer {
	const { item, hours } = trades;
	const { tradeHours, giveUp } = rules[length];
	const { safeHigh: high, safeLow: low } = describeDay(trades);
	const buyAt = Math.round(low + (high - low) * giveUp) + 1;
	const sellAt = Math.round(high - (high - low) * giveUp) - 1;

	// Only hours in which those offers could have been filled count
	const bought = getSide(hours, "low").filter(
		({ price }) => Math.round(price) <= buyAt,
	);
	const sold = getSide(hours, "high").filter(
		({ price }) => Math.round(price) >= sellAt,
	);
	const boughtPerHour = getVolume(bought) / hours.length;
	const soldPerHour = getVolume(sold) / hours.length;

	return {
		buyAt,
		sellAt,
		margin: sellAt - buyAt - getTax(item.id, sellAt),
		most: Math.floor(
			Math.min(
				item.limit ?? 0,
				boughtPerHour * tradeHours,
				soldPerHour * tradeHours,
			),
		),
		buysPerHour: boughtPerHour * rules.yourTrades,
		sellsPerHour: soldPerHour * rules.yourTrades,
	};
}

// What an item cost in the 3 weeks before today, and how many were traded.
// Yesterday is left out, since it may already be part of a dip.
export function describeUsual({ days }: Trades) {
	const before = days.slice(0, -1);
	const prices = getMiddles(before).map(({ middle }) => middle);
	const price = median(prices);

	return {
		price,
		daysTraded: prices.length,
		tradesPerDay:
			Math.min(
				getVolume(getSide(before, "high")),
				getVolume(getSide(before, "low")),
			) / before.length,
		swing: (Math.max(...prices) - Math.min(...prices)) / price,
		// The first week against the last one
		trend: Math.abs(
			median(prices.slice(0, 7)) / median(prices.slice(-7)) - 1,
		),
	};
}

// Long term: buys something that's cheaper than usual, and sells it once it's
// nearly back at its usual price
export function createLongOffer(
	{ item, hours }: Trades,
	usual: ReturnType<typeof describeUsual>,
	rules: Rules,
): Offer {
	const { sellAt: target, goldPerItem } = rules.long;
	const buyAt = Math.round(getNewestPrice(getSide(hours, "low"))) + 1;
	const sellAt = Math.max(
		Math.round(usual.price * target),
		Math.round(getNewestPrice(getSide(hours, "high"))) - 1,
	);

	return {
		buyAt,
		sellAt,
		margin: sellAt - buyAt - getTax(item.id, sellAt),
		// What you can expect to buy in a day, which is 6 buy limits at most
		most: Math.floor(
			Math.min(
				usual.tradesPerDay * rules.yourTrades,
				(item.limit ?? 0) * 6,
				goldPerItem / buyAt,
			),
		),
		buysPerHour: null,
		sellsPerHour: null,
	};
}

// ---------- Is it worth it? ----------

const short = new Intl.NumberFormat("en-US", { notation: "compact" });
const percent = (share = 0) => `${Math.round(share * 100)}%`;
const times = (number: number) =>
	number > 10 ? "over 10 times" : `${Math.round(number)} times`;

const check = (name: CheckName, value: number, reason: string): Check => ({
	name,
	value,
	reason,
	isOdd: false,
});

const TOO_RARE = "It isn't traded often enough.";

function checkHoursAgo({ at, latest }: Trades, { safe }: Needs): Check {
	const last = Math.min(latest?.highTime ?? 0, latest?.lowTime ?? 0);
	const time = safe.max === 1 ? "hour" : `${safe.max} hours`;
	return check(
		"hoursAgo",
		(at - last) / 60 / 60,
		`It hasn't been both bought and sold in the last ${time}.`,
	);
}

// Groups sometimes push a price up and sell to everyone who follows, and then
// it crashes. These are the signs of that.
function checkOdd(trades: Trades): Check[] {
	const { weekTraded, price, volume, busiestHour, gap } =
		compareWithWeek(trades);
	const more = percent(price - 1);

	return [
		check(
			"weekTraded",
			weekTraded,
			"It's too rarely traded to know what it usually costs.",
		),
		check(
			"usualPrice",
			price,
			`It costs ${more} more than usual, so someone may be pushing its price up.`,
		),
		check(
			"usualTrades",
			volume,
			`It's being traded ${times(volume)} as much as usual, so someone may be manipulating it.`,
		),
		check(
			"busiestHour",
			busiestHour,
			"Most of today's trades were in a single hour, so someone may be manipulating it.",
		),
		check(
			"usualGap",
			gap,
			`The gap between its prices is ${times(gap)} as wide as usual, so someone may be manipulating it.`,
		),
	].map((check) => ({ ...check, isOdd: true }));
}

// A number that isn't known never fits, unless anything does
const isIn = (value: number, { min, max }: Range) =>
	(min === undefined || value >= min) && (max === undefined || value < max);

const LISTS = ["safe", "risky"] as const;

export function passes(
	{ name, value }: Check,
	list: keyof Needs,
	length: FlipLength,
	rules: Rules,
): boolean {
	const needs: Partial<Record<CheckName, Needs>> = rules[length].checks;
	return isIn(value, needs[name]?.[list] ?? {});
}

const isLearned = (checks: Check[], rules: Rules) =>
	checks.every((check) => passes(check, "learned", "long", rules));

function judge(
	checks: Check[],
	length: FlipLength,
	rules: Rules,
): Pick<Advice, "risk" | "reason" | "isOdd"> {
	const fails = (list: "safe" | "risky") => (check: Check) =>
		!passes(check, list, length, rules);

	const warning = checks.find((check) => check.isOdd && fails("risky")(check));
	if (warning) {
		const others = checks.filter((check) => !check.isOdd);
		return {
			risk: null,
			reason: warning.reason,
			isOdd: LISTS.some((list) => !others.some(fails(list))),
		};
	}

	const risk = LISTS.find((list) => !checks.some(fails(list))) ?? null;

	// The first thing that keeps it off both lists, or else off the risky one
	const failed =
		checks.find((check) => LISTS.every((list) => fails(list)(check))) ??
		checks.find(fails("risky"));
	return { risk, reason: risk ? null : (failed?.reason ?? null), isOdd: false };
}

function adviseDay(
	trades: Trades,
	length: "quick" | "overnight",
	rules: Rules,
): Opinion {
	const { item, latest, hours } = trades;
	const needs = rules[length].checks;
	const traded = getMiddles(hours);
	const checks = [
		check("trades", getAllVolume(hours), TOO_RARE),
		check("hoursTraded", traded.length, TOO_RARE),
		checkHoursAgo(trades, needs.hoursAgo),
	];
	if (judge(checks, length, rules).risk === null) {
		return { offer: null, checks };
	}

	const offer = createDayOffer(trades, length, rules);
	const { buyAt, margin, most } = offer;
	const share = margin / buyAt;
	const isProfitNow =
		(getMargin(item.id, latest?.high ?? null, latest?.low ?? null) ?? 0) > 0;
	const losing = traded.filter(
		({ high, low }) => (getMargin(item.id, high, low) ?? 0) <= 0,
	);

	// How far its price usually is from the day's average, and how far it fell in
	// the last 6 hours (0 when it wasn't traded both ways since). Both are in
	// margins: at 1, they eat the whole profit.
	const middle = getMiddle(hours);
	const movement = Math.sqrt(
		average(traded.map((hour) => (hour.middle - middle) ** 2)),
	);
	const fall = getMiddle(hours.slice(0, -6)) - getMiddle(hours.slice(-6)) || 0;
	const inMargins = (gp: number) => (margin > 0 ? gp / margin : NaN);

	let marginReason = "The profit is small for how much its price moves.";
	if (margin <= 0) {
		marginReason = isProfitNow
			? "The latest prices make a profit, but it's gone once they're checked against the day's average."
			: "There's no profit in it after tax right now.";
	} else if (share < (needs.margin.safe.min ?? 0)) {
		marginReason = `The profit is under ${percent(needs.margin.safe.min)} of the price, so a small drop would wipe it out.`;
	}

	checks.push(
		check("margin", share, marginReason),
		check("fall", inMargins(fall), "Its price is dropping fast."),
		check(
			"losingHours",
			losing.length / traded.length,
			"It made no profit for much of the last day.",
		),
		check(
			"movement",
			inMargins(movement),
			"The profit is small for how much its price moves.",
		),
		checkAmount(trades, most),
		...checkOdd(trades),
	);
	return { offer, checks };
}

function adviseLong(trades: Trades, rules: Rules): Opinion {
	const needs = rules.long.checks;
	const usual = describeUsual(trades);
	const checks = [
		check("daysTraded", usual.daysTraded, TOO_RARE),
		check("tradesPerDay", usual.tradesPerDay, TOO_RARE),
		check("goldPerDay", usual.tradesPerDay * usual.price, TOO_RARE),
		checkHoursAgo(trades, needs.hoursAgo),
	];
	if (judge(checks, "long", rules).risk === null && !isLearned(checks, rules)) {
		return { offer: null, checks };
	}

	const offer = createLongOffer(trades, usual, rules);
	const { averageHigh: high, averageLow: low } = describeDay(trades);
	const price = (high + low) / 2;
	const dip = 1 - price / usual.price;
	const { min: leastPrice, max: mostPrice } = needs.price.safe;

	let dipReason = "It's only a little cheaper than usual.";
	if (dip < (needs.dip.safe.min ?? 0)) {
		dipReason = "It isn't cheaper than usual right now.";
	} else if (dip >= (needs.dip.risky.max ?? 1)) {
		dipReason = `It costs over ${percent(needs.dip.risky.max)} less than usual. That's often a crash, not a dip.`;
	}

	checks.push(
		check(
			"price",
			price,
			price < (leastPrice ?? 0)
				? `Items under ${short.format(leastPrice ?? 0)} are better suited to shorter flips.`
				: `In tests, holding items over ${short.format(mostPrice ?? 0)} made little or lost money, even when they were bought cheap.`,
		),
		check("dip", dip, dipReason),
		check(
			"swing",
			usual.swing,
			"Its price moved too much in the last 3 weeks to tell what it usually costs.",
		),
		check("trend", usual.trend, "Its price rose or fell for weeks."),
		check(
			"gap",
			(getMargin(trades.item.id, high, low) ?? 0) / low,
			"The gap between its prices is small, so you'd lose money if its price didn't recover.",
		),
		check(
			"margin",
			offer.margin / offer.buyAt,
			"Its price has already recovered.",
		),
		checkAmount(trades, offer.most),
		...checkOdd(trades),
	);

	const drop = describeDrop(trades, checks, offer, usual.price);
	checks.push(
		check(
			"expected",
			getExpected(trades.at, drop),
			"Flips like this didn't make enough before.",
		),
	);
	return { offer, checks };
}

const checkAmount = ({ item }: Trades, most: number): Check =>
	check(
		"amount",
		most,
		item.limit === null
			? "Its buy limit isn't known."
			: "Too few are traded at prices that make a profit.",
	);

// What to offer for an item, and whether to do it
export function getAdvice(
	trades: Trades,
	length: FlipLength,
	rules: Rules = RULES,
): Advice {
	if (getMargin(trades.item.id, 0, 0) === null) {
		const reason = "You can't sell a bond again without paying a 10% fee.";
		return {
			offer: null,
			risk: null,
			reason,
			isOdd: false,
			expected: null,
			checks: [],
		};
	}

	const opinion =
		length === "long"
			? adviseLong(trades, rules)
			: adviseDay(trades, length, rules);
	const { offer, checks } = opinion;
	const expected =
		length === "long" && offer && isLearned(checks, rules)
			? (checks.find(({ name }) => name === "expected")?.value ?? null)
			: null;
	return { ...opinion, ...judge(checks, length, rules), expected };
}

// Does something suggest that someone is manipulating an item?
export function isOdd(trades: Trades): boolean {
	return checkOdd(trades).some(
		(check) => !passes(check, "risky", "overnight", RULES),
	);
}

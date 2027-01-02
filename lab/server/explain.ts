// Shows where the numbers of one flip come from: every step from the wiki's
// prices to the profit, and everything the item was judged on.

import {
	type Advice,
	type Check,
	describeDay,
	describeUsual,
	getAdvice,
	type Offer,
	passes,
} from "../../src/advice.js";
import { createFlip } from "../../src/flips.js";
import { getLesson } from "../../src/learned.js";
import { getMarket } from "../../src/market.js";
import type { FlipLength, Needs, Rules } from "../../src/rules.js";
import { getTax } from "../../src/tax.js";
import {
	getNewestPrice,
	getSide,
	type Steps,
	type Trades,
} from "../../src/trades.js";
import { PRICES_API, type WikiItem } from "../../src/wiki.js";
import { CHECKS, formatRange, formatUnit } from "../shared/labels.js";
import type {
	ExplainedCheck,
	Explanation,
	PriceRow,
	Step,
	TestFlip,
} from "../shared/types.js";
import {
	DAYS_BEFORE,
	type History,
	loadHistory,
	lookUp,
	toSteps,
} from "./history.js";
import { addDays, listDays, toDate, toSeconds } from "./prices.js";

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

// How many days the chart shows around a moment in the past
const CHART_BEFORE = 7;
const CHART_AFTER = 15;

export interface Question {
	length: FlipLength;
	budget: number;
	rules: Rules;
}

const gp = (value: number) => formatUnit(value, "gp");
const number = (value: number) => formatUnit(value, "number");
const percent = (value: number) => formatUnit(value, "percent");

// Days start at midnight UTC, like the wiki's
const date = (seconds: number) =>
	new Date(seconds * 1000).toLocaleDateString("en-US", {
		month: "long",
		day: "numeric",
		timeZone: "UTC",
	});

// ---------- The prices to offer ----------

function explainDayPrices(
	trades: Trades,
	{ buyAt, sellAt }: Offer,
	giveUp: number,
	isPast: boolean,
): Step[] {
	const day = describeDay(trades);
	const gap = day.safeHigh - day.safeLow;
	const pair = (high: number, low: number) => `${gp(high)} and ${gp(low)}`;

	return [
		{
			name: "Latest prices",
			value: pair(day.latestHigh, day.latestLow),
			how: isPast
				? "What buyers paid and sellers got in the newest hour, on average. The wiki doesn't keep single trades from the past, so the website showed something slightly different."
				: "What someone last paid to buy one right away, and what someone last got for selling one right away.",
		},
		{
			name: "The day's average",
			value: pair(day.averageHigh, day.averageLow),
			how: "What buyers paid and sellers got in the last 24 hours, on average. Every item traded counts once.",
		},
		{
			name: "The safer ones",
			value: pair(day.safeHigh, day.safeLow),
			how: "The lower of the two prices from buyers, and the higher of the two from sellers. That way, one odd trade can't make a flip look good.",
		},
		{
			name: "Buy at",
			value: gp(buyAt),
			how: `${gp(day.safeLow)}, plus ${percent(giveUp)} of the gap between the safer prices (${gp(gap * giveUp)}), plus 1 so that yours is filled first.`,
		},
		{
			name: "Sell at",
			value: gp(sellAt),
			how: `${gp(day.safeHigh)}, minus ${percent(giveUp)} of that gap, minus 1.`,
		},
	];
}

function explainLongPrices(
	trades: Trades,
	{ buyAt, sellAt }: Offer,
	target: number,
): Step[] {
	const usual = describeUsual(trades);
	const day = describeDay(trades);
	const price = (day.averageHigh + day.averageLow) / 2;
	const today = Math.floor(trades.at / DAY) * DAY;
	const isAtTarget = sellAt === Math.round(usual.price * target);

	return [
		{
			name: "Its usual price",
			value: gp(usual.price),
			how: `Its daily prices from ${date(today - DAYS_BEFORE * DAY)} to ${date(today - 2 * DAY)}, sorted from low to high: this is number ${Math.floor(usual.daysTraded / 2) + 1} of ${usual.daysTraded}, the middle one. The day after that is left out, since it may already be part of a dip.`,
		},
		{
			name: "Its price now",
			value: gp(price),
			how: `Halfway between what buyers paid (${gp(day.averageHigh)}) and sellers got (${gp(day.averageLow)}) in the last 24 hours. That's ${percent(Math.abs(1 - price / usual.price))} ${price < usual.price ? "less" : "more"} than usual.`,
		},
		{
			name: "Buy at",
			value: gp(buyAt),
			how: `What sellers got in the newest hour (${gp(getNewestPrice(getSide(trades.hours, "low")))}), plus 1 so that yours is filled first. If fewer than 3 were sold in that hour, it's the average of some more hours.`,
		},
		{
			name: "Sell at",
			value: gp(sellAt),
			how: isAtTarget
				? `${percent(target)} of its usual price.`
				: `What buyers paid in the newest hour (${gp(getNewestPrice(getSide(trades.hours, "high")))}), minus 1. That's already more than ${percent(target)} of its usual price.`,
		},
	];
}

// ---------- The amount and the profit ----------

// Everything that limits the amount. The smallest one wins.
function getLimits(
	trades: Trades,
	offer: Offer,
	{ length, budget, rules }: Question,
): [name: string, amount: number][] {
	const { item } = trades;
	const { yourTrades } = rules;
	const limit = item.limit ?? 0;
	const { budgetShare } = rules[length];
	const ofBudget: [string, number] = [
		`${percent(budgetShare)} of your budget`,
		(budget * budgetShare) / offer.buyAt,
	];

	if (length === "long") {
		return [
			[
				`${percent(yourTrades)} of what's traded in a day`,
				describeUsual(trades).tradesPerDay * yourTrades,
			],
			["six buy limits, which is a day's worth", limit * 6],
			[
				`${gp(rules.long.goldPerItem)} worth of them`,
				rules.long.goldPerItem / offer.buyAt,
			],
			ofBudget,
		];
	}

	const { tradeHours } = rules[length];
	const time = formatUnit(tradeHours, "hours");
	return [
		["the buy limit", limit],
		[
			`what sellers give up at your price in ${time}`,
			((offer.buysPerHour ?? 0) / yourTrades) * tradeHours,
		],
		[
			`what buyers take at your price in ${time}`,
			((offer.sellsPerHour ?? 0) / yourTrades) * tradeHours,
		],
		ofBudget,
	];
}

// `expected` is for an item on the learned list: see Advice
function explainProfit(
	trades: Trades,
	offer: Offer,
	question: Question,
	expected: number | null,
): Step[] {
	const { length, budget, rules } = question;
	const { buyAt, sellAt, margin } = offer;
	const tax = getTax(trades.item.id, sellAt);
	const flip = createFlip(offer, budget, length, rules, expected);
	const profit: Step = {
		name: expected === null ? "Profit" : "Profit if its price recovers",
		value: gp(flip.amount * margin),
		how: `${number(flip.amount)} × ${number(margin)}, if all of them are bought and sold at these prices.`,
	};
	const limits = getLimits(trades, offer, question).map(
		([name, amount]) => `${name} (${number(amount)})`,
	);

	const steps: Step[] = [
		{
			name: "Tax",
			value: gp(tax),
			how:
				tax > 0
					? "The game takes 2% of what you sell it for, rounded down, and never more than 5M."
					: "The game doesn't tax this one.",
		},
		{
			name: "Profit for each",
			value: gp(margin),
			how: `${number(sellAt)} − ${number(tax)} tax − ${number(buyAt)}.`,
		},
		{
			name: "Amount",
			value: number(flip.amount),
			how: `The smallest of: ${limits.join(", ")}.`,
		},
		{
			name: "You pay",
			value: gp(flip.cost),
			how: `${number(flip.amount)} × ${number(buyAt)}.`,
		},
		profit,
	];
	const lesson = getLesson(trades.at);
	if (expected !== null && lesson) {
		steps.push({
			name: "Profit expected",
			value: gp(flip.profit),
			how: `${percent(expected)} of what you pay. That's what similar drops made before, whether they recovered or not. It can be more than if it recovers, since some kept rising after that. It comes from ${number(lesson.flips)} past flips that had all ended by ${date(toSeconds(lesson.from))}.`,
		});
	}
	if (flip.hoursToBuy !== null && flip.hoursToSell !== null) {
		const hours = (value: number) => formatUnit(value, "hours");
		steps.push({
			name: "Time",
			value: `${hours(flip.hoursToBuy)} and ${hours(flip.hoursToSell)}`,
			how: `To buy, and then to sell: the amount, divided by ${percent(rules.yourTrades)} of what's traded at your prices in an hour.`,
		});
	}
	return steps;
}

// ---------- What it was judged on ----------

function explainCheck(
	check: Check,
	{ length, rules }: Question,
): ExplainedCheck {
	const { name, value, isOdd } = check;
	const { unit } = CHECKS[name];
	const needs: Partial<Record<Check["name"], Needs>> = rules[length].checks;
	const describe = (list: keyof Needs) => ({
		needs: formatRange(needs[name]?.[list] ?? {}, unit),
		passes: passes(check, list, length, rules),
	});

	return {
		name,
		value: formatUnit(value, unit),
		safe: describe("safe"),
		risky: describe("risky"),
		learned: length === "long" ? describe("learned") : null,
		isOdd,
	};
}

// ---------- The wiki's own numbers ----------

// Some steps with their time, and where each one came from. `at` is the moment
// they lead up to.
function getRows(
	steps: Steps,
	path: "1h" | "6h" | "24h",
	at: number,
): PriceRow[] {
	const length = { "1h": HOUR, "6h": 6 * HOUR, "24h": DAY }[path];
	const end = Math.floor(at / length) * length;

	return steps.map((step, i) => {
		const time = end - (steps.length - i) * length;
		return {
			time: time * 1000,
			high: step?.avgHighPrice ?? null,
			low: step?.avgLowPrice ?? null,
			highVolume: step?.highPriceVolume ?? 0,
			lowVolume: step?.lowPriceVolume ?? 0,
			source: `${PRICES_API}/${path}?timestamp=${time}`,
		};
	});
}

// ---------- All of it ----------

function explain(
	trades: Trades,
	question: Question,
	isPast: boolean,
	list: TestFlip["risk"] | null = null, // the one it was picked from, in a test
): Omit<Explanation, "chart" | "flip"> {
	const { length, budget, rules } = question;
	const { item, at, hours, week, days } = trades;
	const advice: Advice = getAdvice(trades, length, rules);
	const { offer, risk, reason, isOdd, expected, checks } = advice;
	const isLearned = list ? list === "learned" : risk === null;

	return {
		item: { id: item.id, name: item.name, icon: item.icon },
		at: at * 1000,
		length,
		budget,
		risk,
		reason,
		isOdd,
		expected,
		steps: offer
			? [
					...(length === "long"
						? explainLongPrices(trades, offer, rules.long.sellAt)
						: explainDayPrices(trades, offer, rules[length].giveUp, isPast)),
					...explainProfit(
						trades,
						offer,
						question,
						isLearned ? expected : null,
					),
				]
			: [],
		checks: checks.map((check) => explainCheck(check, question)),
		hours: getRows(hours, "1h", at),
		week: getRows(week, "6h", at),
		days: getRows(days, "24h", at),
	};
}

// What the website's flip finder says right now, from the same prices
export async function explainNow(
	item: WikiItem,
	question: Question,
): Promise<Explanation> {
	const { trades } = await getMarket();
	const now = trades.find((trades) => trades.item.id === item.id);
	if (!now) throw new Error("That item doesn't exist.");

	const explanation = explain(now, question, false);
	const { hours } = explanation;

	// The chart has the last 24 hours, and the days before that were saved
	const first = addDays(toDate(now.at), -CHART_BEFORE);
	const saved = (await listDays()).filter((day) => day >= first);
	const [from, to] = [saved[0], saved.at(-1)];
	const before =
		from && to ? getEveryHour(await loadHistory([item], from, to)) : [];
	return {
		...explanation,
		chart: [
			...before.filter(({ time }) => time < (hours[0]?.time ?? 0)),
			...hours,
		],
		flip: null,
	};
}

// What it would have said at a moment in the past
export async function explainPast(
	item: WikiItem,
	at: number,
	question: Question,
	flip: TestFlip | null = null,
): Promise<Explanation> {
	const last = toSeconds((await listDays()).at(-1) ?? "");
	const end = flip ? flip.end / 1000 + DAY : at + CHART_AFTER * DAY;
	const history = await loadHistory(
		[item],
		addDays(toDate(at), -DAYS_BEFORE),
		toDate(Math.min(end, last)),
	);
	const [prices] = history.items;
	if (!prices) throw new Error("That item doesn't exist.");

	const hour = Math.floor((at - history.start) / HOUR);
	const from = (at - CHART_BEFORE * DAY) * 1000;
	return {
		...explain(lookUp(history, prices, hour), question, true, flip?.risk),
		chart: getEveryHour(history).filter(
			({ time }) => time >= from && time < end * 1000,
		),
		flip,
	};
}

// For a history with a single item
function getEveryHour({ start, hours, items }: History): PriceRow[] {
	const [prices] = items;
	if (!prices) return [];
	return getRows(toSteps(prices.hours, 0, hours), "1h", start + hours * HOUR);
}

import express from "express";
import { fileURLToPath } from "node:url";
import { getFlip, getFlips, isFlipLength } from "./flips.js";
import {
	getHighlights,
	getItemDetails,
	getList,
	getMarketItems,
	type MarketItem,
} from "./market.js";
import prisma from "./prisma.js";
import type { FlipLength } from "./rules.js";
import {
	findItemById,
	findItemByName,
	getPriceSeries,
	isPeriod,
	searchItems,
} from "./wiki.js";

const app = express();
const port: number = 3000;

// The front end, built from web/ by "npm run build". Its one HTML file is for
// every page, and the last route below opens it at their addresses.
const FRONT_END = fileURLToPath(new URL("../web/dist", import.meta.url));
app.use(express.static(FRONT_END));
app.use(express.json());

app.get("/items", (req, res) => {
	res.json({ message: "OSRS GE API is running" });
});

interface itemPriceInfo {
	high: number | null; // null when nobody has traded it recently
	highTime?: number | null; // Optional
	low: number | null;
	lowTime?: number | null; // Optional
}
// async function name(params: type) {} - Needs to be built
// Resuable async function to fetch prices

// Uses the same prices as the rest of the site, so they always match
async function getItemPrice(id: number): Promise<itemPriceInfo> {
	const item = await getItemDetails(id);
	return { high: item?.high ?? null, low: item?.low ?? null };
}
// 1,4,1,2,3
/* 
Test functions
*/

// findItemByName("abyssal whip").then((item) => {
// 	console.log(`${item?.id}`);
// });
// getItemPrice(4151).then((price) => {
// 	console.log(`${price.high?.toLocaleString()}`);
// });

/* 
LOGIC
User search(query 10) => User selects name => name looks up id => id gives price info and returns it to user.
*/

// Find Item ID from Item Name - Query 10
app.get("/items/search", async (req, res) => {
	res.json(await searchItems(String(req.query.q ?? "")));
});

// Get item info from item name: prices, margin, profit and similar items
app.get("/items/:name", async (req, res) => {
	const item = await findItemByName(req.params.name);
	const details = item && (await getItemDetails(item.id));

	if (!details) {
		res.status(404).json({ error: "That item doesn't exist." });
		return;
	}

	res.json(details);
});

// Current price data for an item
app.get("/items/:name/price", async (req, res) => {
	const item = await findItemByName(req.params.name);

	if (!item) {
		res.status(404).json({ error: "That item doesn't exist." });
		return;
	}

	const { high, low } = await getItemPrice(item.id);

	// Only save a price when it's different from the last one saved
	if (high !== null && low !== null) {
		const last = await prisma.priceHistory.findFirst({
			where: { itemId: item.id },
			orderBy: { createdAt: "desc" },
		});

		if (!last || Number(last.high) !== high || Number(last.low) !== low) {
			await prisma.priceHistory.create({
				data: { itemName: item.name, itemId: item.id, high, low },
			});
		}
	}

	res.json({ name: item.name, high, low });
});

// The latest 50 saved prices for an item - newest first
app.get("/items/:name/history", async (req, res) => {
	const item = await findItemByName(req.params.name);

	if (!item) {
		res.status(404).json({ error: "That item doesn't exist." });
		return;
	}

	const itemPriceHistory = await prisma.priceHistory.findMany({
		where: { itemId: item.id },
		orderBy: { createdAt: "desc" },
		take: 50,
	});

	// The database returns high and low as BigInt, which JSON can't hold.
	// Number is exact up to 9 quadrillion, far above any item's price.
	res.json(
		itemPriceHistory.map((saved) => ({
			...saved,
			high: Number(saved.high),
			low: Number(saved.low),
		})),
	);
});

// Average prices over a period, for the chart - e.g. /items/shark/chart?period=30d
app.get("/items/:name/chart", async (req, res) => {
	const item = await findItemByName(req.params.name);

	if (!item) {
		res.status(404).json({ error: "That item doesn't exist." });
		return;
	}

	const period = String(req.query.period ?? "30d");

	if (!isPeriod(period)) {
		res.status(400).json({ error: "That period isn't available." });
		return;
	}

	res.json(await getPriceSeries(item.id, period));
});

// Reads the budget and length of a flip, e.g. ?budget=10000000&length=quick
// Lengths: quick, overnight (used when there's none) or long
function readFlipQuery({
	budget,
	length = "overnight",
}: express.Request["query"]) {
	const gp = Number(budget);
	return Number.isSafeInteger(gp) && gp > 0 && isFlipLength(String(length))
		? { budget: gp, length: String(length) as FlipLength }
		: undefined;
}

// What to offer when flipping an item
app.get("/items/:name/flip", async (req, res) => {
	const item = await findItemByName(req.params.name);

	if (!item) {
		res.status(404).json({ error: "That item doesn't exist." });
		return;
	}

	const query = readFlipQuery(req.query);

	if (!query) {
		res.status(400).json({ error: "That budget or length isn't valid." });
		return;
	}

	res.json(await getFlip(item.id, query.budget, query.length));
});

// The best flips for a budget. Has to come before /market/:type.
app.get("/market/flips", async (req, res) => {
	const query = readFlipQuery(req.query);

	if (!query) {
		res.status(400).json({ error: "That budget or length isn't valid." });
		return;
	}

	res.json(await getFlips(query.budget, query.length));
});

// The highlights on the home page
app.get("/market", async (req, res) => {
	res.json(await getHighlights());
});

// One of those lists in full - e.g. /market/gainers
app.get("/market/:type", async (req, res) => {
	const list = await getList(req.params.type);

	if (!list) {
		res.status(404).json({ error: "That list doesn't exist." });
		return;
	}

	res.json(list);
});

// Tracked items with their prices - newest first
app.get("/tracked", async (req, res) => {
	const tracked = await prisma.trackedItem.findMany({
		orderBy: { createdAt: "desc" },
	});

	// If the wiki is down, the list still loads, just without prices
	const market = await getMarketItems().catch(
		() => new Map<number, MarketItem>(),
	);

	res.json(
		tracked.map((row) => ({
			...row,
			price: market.get(row.itemId)?.price ?? null,
			changePercent: market.get(row.itemId)?.changePercent ?? null,
		})),
	);
});

// Track an item. Only the ID is accepted; the name and icon come from the wiki,
// so a made-up item can't be saved.
app.post("/tracked", async (req, res) => {
	const itemId: unknown = req.body?.itemId;
	const item =
		typeof itemId === "number" ? await findItemById(itemId) : undefined;

	if (!item) {
		res.status(400).json({ error: "That item doesn't exist." });
		return;
	}

	// upsert: tracking the same item twice keeps the one that's already there
	const tracked = await prisma.trackedItem.upsert({
		where: { itemId: item.id },
		create: { itemId: item.id, itemName: item.name, icon: item.icon },
		update: {},
	});

	res.status(201).json(tracked);
});

// Stop tracking an item
app.delete("/tracked/:itemId", async (req, res) => {
	const itemId = Number(req.params.itemId);

	if (!Number.isInteger(itemId)) {
		res.status(400).json({ error: "Item ID must be a number." });
		return;
	}

	await prisma.trackedItem.deleteMany({ where: { itemId } });
	res.status(204).end();
});

// Every other address is a page, e.g. /item or /list, and the front end shows the
// right one. Files and data that don't exist still get a 404.
app.get("/{*path}", (req, res, next) => {
	if (/^\/(items|market|tracked|assets)\/|\.\w+$/.test(req.path)) {
		next();
		return;
	}
	res.sendFile("index.html", { root: FRONT_END });
});

app.listen(port, () => {
	console.log(`App listening on port ${port}`);
});

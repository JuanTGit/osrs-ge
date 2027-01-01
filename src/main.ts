import express from "express";
import { fileURLToPath } from "node:url";
import prisma from "./prisma.js";
import {
	findItemById,
	findItemByName,
	getPriceSeries,
	HEADERS,
	isPeriod,
	PRICES_API,
	searchItems,
} from "./wiki.js";

const app = express();
const port: number = 3000;

// The front end: serves public/index.html at http://localhost:3000
app.use(express.static(fileURLToPath(new URL("../public", import.meta.url))));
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

async function getItemPrice(id: number): Promise<itemPriceInfo> {
	const response = await fetch(`${PRICES_API}/latest?id=${id}`, {
		headers: HEADERS,
	});

	if (!response.ok) {
		throw new Error(`Failed to fetch price for item ${id}`);
	}

	const data = await response.json();
	return data.data[id] ?? { high: null, low: null };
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

// Get item info from item name
app.get("/items/:name", async (req, res) => {
	const item = await findItemByName(req.params.name);

	if (!item) {
		res.status(404).json({ error: "That item doesn't exist." });
		return;
	}

	res.json({ name: item.name, id: item.id });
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

// Tracked items - newest first
app.get("/tracked", async (req, res) => {
	const tracked = await prisma.trackedItem.findMany({
		orderBy: { createdAt: "desc" },
	});

	res.json(tracked);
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

app.listen(port, () => {
	console.log(`App listening on port ${port}`);
});

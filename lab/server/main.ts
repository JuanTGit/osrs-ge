// The flip lab: tries the flip finder's rules out on past prices, and shows
// where its numbers come from. It runs by itself, apart from the website.

import express, {
	type NextFunction,
	type Request,
	type Response,
} from "express";
import { fileURLToPath } from "node:url";
import { RULES } from "../../src/rules.js";
import { findItemById, getItems, searchItems } from "../../src/wiki.js";
import type { Progress, Status } from "../shared/types.js";
import { explainNow, explainPast, type Question } from "./explain.js";
import { DAYS_BEFORE } from "./history.js";
import { getLessonDates, learnMissing } from "./lessons.js";
import { downloadMissing, listDays, toSeconds } from "./prices.js";
import {
	BadSettings,
	createTest,
	deleteTest,
	isLength,
	listTests,
	readSettings,
	readTest,
} from "./tests.js";

const PORT = 3100;
const LAB = new URL("../../../", import.meta.url);
const getPath = (path: string) => fileURLToPath(new URL(path, LAB));

const app = express();
app.use(express.json());

// ---------- The page ----------

app.use(express.static(getPath("page"), { extensions: ["html"] }));
app.use("/js", express.static(getPath("dist")));
for (const file of ["style.css", "favicon.svg"]) {
	app.get(`/${file}`, (_req, res) => {
		res.sendFile(getPath(`../public/${file}`)); // the same look as the website
	});
}

// ---------- Past prices ----------

let daysLeft = 0;
let learning: number | null = null;
let problem: string | null = null;

// Gets the days since the last time, and learns from them every 4 weeks. The
// website uses that too. Tests can go on meanwhile.
async function update(): Promise<void> {
	if (daysLeft > 0 || learning !== null) return;
	problem = null;
	try {
		await downloadMissing(undefined, (left) => {
			daysLeft = left;
		});
	} catch (error) {
		daysLeft = 0;
		problem = error instanceof Error ? error.message : String(error);
	}
	try {
		await learnMissing(await getItems(), (done) => {
			learning = done;
		});
	} catch (error) {
		problem ??= error instanceof Error ? error.message : String(error);
	}
	learning = null;
}

app.get("/api/status", async (_req, res) => {
	const days = await listDays();
	const status: Status = {
		days: days.length,
		first: days[0] ?? null,
		firstTest: days[DAYS_BEFORE] ?? null,
		last: days.at(-1) ?? null,
		firstLearned: getLessonDates(days)[0] ?? null,
		daysLeft,
		learning,
		problem,
	};
	res.json(status);
});

app.post("/api/prices", (_req, res) => {
	void update();
	res.sendStatus(202);
});

// ---------- Tests ----------

app.get("/api/tests", async (_req, res) => {
	res.json(await listTests());
});

// Answers with a line for every bit of progress, and the result on the last one
app.post("/api/tests", async (req, res) => {
	const settings = await readSettings(req.body);
	const send = (progress: Progress) => res.write(`${JSON.stringify(progress)}\n`);

	res.type("application/x-ndjson");
	try {
		const result = await createTest(settings, send);
		send({ result });
	} catch (error) {
		console.error(error);
		send({ error: error instanceof Error ? error.message : String(error) });
	}
	res.end();
});

app.get("/api/tests/:id", async (req, res) => {
	const test = await readTest(req.params.id);
	if (!test) {
		res.status(404).json({ error: "That test doesn't exist anymore." });
		return;
	}
	res.json(test);
});

app.delete("/api/tests/:id", async (req, res) => {
	await deleteTest(req.params.id);
	res.sendStatus(204);
});

// ---------- Where the numbers come from ----------

app.get("/api/items", async (req, res) => {
	res.json(await searchItems(String(req.query.search ?? "")));
});

// A flip from a test, with the rules that test used
app.get("/api/tests/:id/flips/:number", async (req, res) => {
	const test = await readTest(req.params.id);
	const flip = test?.flips[Number(req.params.number)];
	const item = flip && (await findItemById(flip.id));
	if (!test || !flip || !item) {
		res.status(404).json({ error: "That flip doesn't exist anymore." });
		return;
	}
	res.json(await explainPast(item, flip.start / 1000, test.settings, flip));
});

// Any item, now or at a moment in the past, with the website's rules
app.get("/api/explain", async (req, res) => {
	const { item: id, length, budget, at } = req.query;
	const item = await findItemById(Number(id));
	if (!item) {
		res.status(404).json({ error: "That item doesn't exist." });
		return;
	}
	if (!isLength(length)) throw new BadSettings("Pick how long it may take.");
	if (!(Number(budget) >= 1)) throw new BadSettings("Enter your budget.");
	const question: Question = { length, budget: Number(budget), rules: RULES };

	if (at === undefined) {
		res.json(await explainNow(item, question));
		return;
	}

	const days = await listDays();
	const first = days[DAYS_BEFORE];
	const last = days.at(-1);
	if (!first || !last) throw new BadSettings("There are no past prices yet.");
	const hour = Math.floor(Number(at) / 1000 / 60 / 60) * 60 * 60;
	if (!(hour >= toSeconds(first) && hour < toSeconds(last) + 24 * 60 * 60)) {
		throw new BadSettings(`Pick a moment between ${first} and ${last}.`);
	}
	res.json(await explainPast(item, hour, question));
});

// ---------- Errors ----------

app.use("/api", (_req, res) => {
	res.status(404).json({ error: "There's nothing here." });
});

app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
	if (res.headersSent) {
		next(error);
		return;
	}
	if (error instanceof BadSettings || error instanceof SyntaxError) {
		res.status(400).json({ error: error.message });
		return;
	}
	console.error(error);
	res.status(500).json({ error: "Something went wrong in the lab." });
});

// Only this computer can open it
app.listen(PORT, "localhost", (error) => {
	if (error) {
		console.error(`It couldn't start, so it may already be open at http://localhost:${PORT}. ${error.message}`);
		process.exit(1);
	}
	console.log(`The flip lab is open at http://localhost:${PORT}`);
	void update();
	setInterval(update, 60 * 60 * 1000); // in case it's left open for days
});

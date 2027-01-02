// Every page in the menu, in order. Outlines are dimmed there, and only "npm run
// web" shows them: visitors never see them. Once a page is built, take its
// `isOutline` away.

import type { ComponentType } from "react";
import { AlchingPage } from "./AlchingPage.js";
import { CofferPage } from "./CofferPage.js";
import { DecantingPage } from "./DecantingPage.js";
import { FlipsPage } from "./FlipsPage.js";
import { KitsPage } from "./KitsPage.js";
import { ListPage } from "./ListPage.js";
import { ResultsPage } from "./ResultsPage.js";
import { SetsPage } from "./SetsPage.js";
import { WatchlistPage } from "./WatchlistPage.js";

interface PageInfo {
	path: string;
	name: string;
	Page: ComponentType;
	isOutline?: boolean;
}

const ALL_PAGES: PageInfo[] = [
	{ path: "/", name: "Flips", Page: FlipsPage },
	{ path: "/list", name: "Market lists", Page: ListPage },
	{ path: "/watchlist", name: "Watchlist", Page: WatchlistPage },
	{ path: "/coffer", name: "Death's Coffer", Page: CofferPage, isOutline: true },
	{ path: "/sets", name: "Item sets", Page: SetsPage, isOutline: true },
	{ path: "/decanting", name: "Decanting", Page: DecantingPage, isOutline: true },
	{ path: "/alching", name: "Alching", Page: AlchingPage, isOutline: true },
	{ path: "/kits", name: "Kit costs", Page: KitsPage, isOutline: true },
	{ path: "/results", name: "Test results", Page: ResultsPage },
];

export const PAGES = ALL_PAGES.filter(
	({ isOutline }) => import.meta.env.DEV || !isOutline,
);

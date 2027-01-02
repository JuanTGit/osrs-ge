// The items that the server sends.

// An item with its prices, as worked out by src/market.ts
export interface MarketItem {
	id: number;
	name: string;
	icon: string;
	examine: string;
	members: boolean;
	limit: number | null;
	highalch: number | null;
	price: number | null;
	high: number | null;
	low: number | null;
	lastTraded: number | null;
	change: number | null;
	changePercent: number | null;
	volume: number;
	tax: number | null;
	margin: number | null;
	roi: number | null;
	profit: number | null;
	alchProfit: number | null;
	alchPerHour: number | null;
}

// The numbers that a list of items can show
export type ColumnName =
	| "price"
	| "change"
	| "changePercent"
	| "margin"
	| "roi"
	| "profit"
	| "alchProfit"
	| "alchPerHour"
	| "volume"
	| "limit";

// A row from the TrackedItem table, with today's price
export interface TrackedItem {
	itemId: number;
	itemName: string;
	icon: string;
	price: number | null;
	changePercent: number | null;
}

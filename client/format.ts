// Turns numbers and times into text. A dash stands for "nothing to show".

const NONE = "–";

const full = new Intl.NumberFormat("en-US");
const short = new Intl.NumberFormat("en-US", {
	notation: "compact",
	maximumFractionDigits: 2,
});
const brief = new Intl.NumberFormat("en-US", {
	notation: "compact",
	maximumSignificantDigits: 3,
});
const twoDecimals = new Intl.NumberFormat("en-US", {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
});
const ago = new Intl.RelativeTimeFormat("en-US");

// 1,250,000
export function formatFull(value: number | null): string {
	return value === null ? NONE : full.format(value);
}

// 1.25M
export function formatShort(value: number | null): string {
	return value === null ? NONE : short.format(value);
}

// 9,850, 34.7K or 2.51M, for where there's little room
export function formatBrief(value: number): string {
	return value < 10_000 ? full.format(Math.round(value)) : brief.format(value);
}

// +1.25M or −1.25M
export function formatGain(value: number | null, format = formatShort): string {
	if (value === null) return NONE;
	const sign = value > 0 ? "+" : value < 0 ? "−" : "";
	return sign + format(Math.abs(value));
}

// +0.94% or −0.94%
export function formatPercent(value: number | null): string {
	return formatGain(value, (size) => `${twoDecimals.format(size ?? 0)}%`);
}

// ↑0.94% or ↓0.94%
export function formatMove(value: number | null): string {
	return formatPercent(value).replace("+", "↑").replace("−", "↓");
}

// The CSS class that colours gains green and losses red
export function getTone(value: number | null): "up" | "down" | "" {
	if (value === null || value === 0) return "";
	return value > 0 ? "up" : "down";
}

// about 3 hours
export function formatHours(hours: number): string {
	const rounded = Math.round(hours);
	if (hours < 1) return "under 1 hour";
	return `about ${rounded} ${rounded === 1 ? "hour" : "hours"}`;
}

// 3 minutes ago
export function formatAgo(time: number): string {
	const minutes = Math.round((Date.now() - time) / 60_000);
	if (minutes < 1) return "just now";
	if (minutes < 60) return ago.format(-minutes, "minute");

	const hours = Math.round(minutes / 60);
	if (hours < 24) return ago.format(-hours, "hour");
	return ago.format(-Math.round(hours / 24), "day");
}

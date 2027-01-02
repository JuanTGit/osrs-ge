// Line icons, each drawn on a 24 by 24 grid. They take the colour of the text.

const DOLLAR =
	"M12 3v18M16.5 7.6C15.6 6.2 14 5.5 12 5.5c-2.6 0-4.6 1.2-4.6 3.2 0 4.5 9.4 2.2 9.4 6.7 0 2-2.1 3.1-4.8 3.1-2.2 0-4-.8-5-2.4";

export const SHAPES = {
	// One for each list on the home page
	gainers: "M3 17l6-6 4 4 8-8M15 7h6v6",
	losers: "M3 7l6 6 4-4 8 8M15 17h6v-6",
	"high-volume": "M4 20v-7h3v7zM10.5 20V9h3v11zM17 20V4h3v16z",
	margins: "M3 9c3-4 6-4 9 0s6 4 9 0M3 17c3-4 6-4 9 0s6 4 9 0",
	profitable: DOLLAR,
	f2p: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v10M14.4 9.4c-.5-.7-1.3-1-2.4-1-1.4 0-2.4.6-2.4 1.7 0 2.4 4.9 1.2 4.9 3.7 0 1.1-1.1 1.8-2.5 1.8-1.2 0-2.1-.4-2.6-1.3",
	"tax-free": `${DOLLAR}M4 4l16 16`,
	expensive: "M6 4h12l4 6-10 11L2 10zM2 10h20M9 10l3 11 3-11-3-6z",
	alchs: "M4 20L15 9M17 3v4M15 5h4M20 11v3M18.5 12.5h3M8 4v3M6.5 5.5h3",

	// How good a flip is
	safe: "M12 3l8 3v6c0 4.6-3.3 7.8-8 9-4.7-1.2-8-4.4-8-9V6zM8.5 12l2.5 2.5 4.5-5",
	risky: "M12 4L2.5 20h19zM12 10v4.5M12 17.2v.1",
	learned:
		"M2 9.5L12 5l10 4.5L12 14zM6 11.5V16c3.2 2.7 8.8 2.7 12 0v-4.5M22 9.5V15",
	avoid: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.7 5.7l12.6 12.6",

	heart:
		"M12 20.5S3 15 3 8.8C3 6 5.2 4 7.6 4c1.9 0 3.5 1.1 4.4 2.8C12.9 5.1 14.5 4 16.4 4 18.8 4 21 6 21 8.8c0 6.2-9 11.7-9 11.7z",
	next: "M9 5l7 7-7 7",
	"one-line": "M3 16l5-5 4 3 9-8",
	"two-lines": "M3 12l5-5 4 3 9-7M3 20l5-5 4 3 9-7",
};

export type SymbolName = keyof typeof SHAPES;

export function createSymbol(name: SymbolName): SVGSVGElement {
	const space = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(space, "svg");
	svg.setAttribute("class", `symbol ${name}`);
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("aria-hidden", "true");

	const path = document.createElementNS(space, "path");
	path.setAttribute("d", SHAPES[name]);
	svg.append(path);
	return svg;
}

export function isSymbol(name: string): name is SymbolName {
	return Object.hasOwn(SHAPES, name);
}

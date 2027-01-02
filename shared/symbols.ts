// Line icons, each drawn on a 24 by 24 grid. They take the colour of the text.

export const SHAPES = {
	// How good a flip is
	safe: "M12 3l8 3v6c0 4.6-3.3 7.8-8 9-4.7-1.2-8-4.4-8-9V6zM8.5 12l2.5 2.5 4.5-5",
	risky: "M12 4L2.5 20h19zM12 10v4.5M12 17.2v.1",
	learned:
		"M2 9.5L12 5l10 4.5L12 14zM6 11.5V16c3.2 2.7 8.8 2.7 12 0v-4.5M22 9.5V15",
	avoid: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.7 5.7l12.6 12.6",

	heart:
		"M12 20.5S3 15 3 8.8C3 6 5.2 4 7.6 4c1.9 0 3.5 1.1 4.4 2.8C12.9 5.1 14.5 4 16.4 4 18.8 4 21 6 21 8.8c0 6.2-9 11.7-9 11.7z",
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

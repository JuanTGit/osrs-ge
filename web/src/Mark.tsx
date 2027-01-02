// The mark of each list. Their shapes differ too, so colour isn't the only sign.

import { SHAPES } from "../../shared/symbols.js";
import { RISK_NAMES, type Risk } from "./flips.js";

const MARKS: Record<Risk, { size: number; path: string }> = {
	safe: { size: 10, path: "M5 1a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" },
	risky: { size: 10, path: "M5 .8L9.6 9H.4z" },
	learned: { size: 24, path: SHAPES.learned }, // only its lines are drawn
};

interface MarkProps {
	risk: Risk;
	isNamed?: boolean; // for when the list's name isn't next to it
}

export function Mark({ risk, isNamed = false }: MarkProps) {
	const { size, path } = MARKS[risk];
	return (
		<svg
			className={`mark ${risk}`}
			viewBox={`0 0 ${size} ${size}`}
			{...(isNamed
				? { role: "img", "aria-label": RISK_NAMES[risk] }
				: { "aria-hidden": true })}
		>
			<path d={path} />
		</svg>
	);
}

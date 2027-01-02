// A group of buttons with one picked, e.g. Quick, Overnight and Long term.

import type { ReactNode } from "react";

export interface Choice<T extends string> {
	value: T;
	label: ReactNode;
}

interface ChoicesProps<T extends string> {
	title: string; // for screen readers
	choices: Choice<T>[];
	picked: T;
	onPick: (value: T) => void;
}

export function Choices<T extends string>({
	title,
	choices,
	picked,
	onPick,
}: ChoicesProps<T>) {
	return (
		<div className="choices" role="group" aria-label={title}>
			{choices.map(({ value, label }) => (
				<button
					key={value}
					type="button"
					aria-pressed={value === picked}
					onClick={() => onPick(value)}
				>
					{label}
				</button>
			))}
		</div>
	);
}

// The box for your budget. It reads amounts like 10M, 500K and 2,500,000.

import { useRef, useState } from "react";
import { parseBudget } from "../../client/budget.js";
import { formatFull } from "../../client/format.js";

// 10m becomes 10,000,000
function tidy(text: string): string {
	const budget = parseBudget(text);
	return budget === null ? text : formatFull(budget);
}

interface BudgetBoxProps {
	first: string; // what it starts with
	onChange: (budget: number) => void;
}

export function BudgetBox({ first, onChange }: BudgetBoxProps) {
	const [text, setText] = useState(() => tidy(first));
	const [isWrong, setIsWrong] = useState(() => parseBudget(first) === null);
	const typingTimer = useRef<number>(undefined);

	function use(newText: string): void {
		clearTimeout(typingTimer.current);
		const budget = parseBudget(newText);
		setIsWrong(budget === null);
		if (budget !== null) onChange(budget);
	}

	// Waits for a short pause in typing before finding flips
	function type(newText: string): void {
		setText(newText);
		clearTimeout(typingTimer.current);
		typingTimer.current = window.setTimeout(() => use(newText), 500);
	}

	// Enter and leaving the box don't wait
	function finish(): void {
		use(text);
		setText(tidy(text));
	}

	return (
		<form
			className="budget"
			onSubmit={(event) => {
				event.preventDefault();
				finish();
			}}
		>
			<label htmlFor="budget">Budget</label>
			<input
				id="budget"
				type="text"
				autoComplete="off"
				spellCheck={false}
				aria-invalid={isWrong}
				aria-describedby="budget-error"
				value={text}
				onChange={(event) => type(event.target.value)}
				onBlur={finish}
			/>
			<p id="budget-error" role="alert">
				{isWrong && "Enter an amount like 10M, 500K or 2,500,000."}
			</p>
		</form>
	);
}

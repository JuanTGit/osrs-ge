// Like useState, but it's still there when you come back from another page. A reload
// starts again.

import { useState } from "react";

const kept = new Map<string, unknown>();

export function useKept<T>(key: string, first: T) {
	const [value, setValue] = useState(() =>
		kept.has(key) ? (kept.get(key) as T) : first,
	);

	function keep(value: T): void {
		kept.set(key, value);
		setValue(value);
	}

	return [value, keep] as const;
}

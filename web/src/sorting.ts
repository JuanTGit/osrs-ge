// Sorts the rows of a table by one of its columns.

export interface Column<T> {
	title: string;
	width: string;
	value?: (row: T) => number | string | null; // what it's sorted by
	isLowestBest?: boolean; // instead of the highest
}

export interface Sort<T> {
	column: Column<T>;
	isReversed: boolean; // the best ones last
}

export const isAscending = <T>({ column, isReversed }: Sort<T>) =>
	(column.isLowestBest ?? false) !== isReversed;

// Rows with the same value stay in the usual order. Ones without a value go last.
export function sortRows<T>(rows: T[], sort: Sort<T> | null): T[] {
	const value = sort?.column.value;
	if (!sort || !value) return rows;

	const direction = isAscending(sort) ? 1 : -1;
	return rows.toSorted((a, b) => {
		const [first, second] = [value(a), value(b)];
		if (first === null || second === null) {
			return Number(first === null) - Number(second === null);
		}
		return typeof first === "string"
			? first.localeCompare(String(second)) * direction
			: (first - Number(second)) * direction;
	});
}

export function filterByName<T extends { name: string }>(rows: T[], name: string) {
	const text = name.trim().toLowerCase();
	return rows.filter((row) => row.name.toLowerCase().includes(text));
}

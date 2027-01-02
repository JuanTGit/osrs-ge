// The titles of a table. Clicking one sorts by that column.

import { type Column, isAscending, type Sort } from "./sorting.js";

interface TableHeadProps<T> {
	columns: Column<T>[];
	sort: Sort<T> | null; // null is the usual order
	onSort: (sort: Sort<T> | null) => void;
}

export function TableHead<T>({ columns, sort, onSort }: TableHeadProps<T>) {
	// Best first, then the other way around, then back to the usual order
	function sortBy(column: Column<T>): void {
		if (sort?.column !== column) onSort({ column, isReversed: false });
		else onSort(sort.isReversed ? null : { column, isReversed: true });
	}

	function describeSort(column: Column<T>) {
		if (!column.value) return undefined; // it can't be sorted
		if (sort?.column !== column) return "none";
		return isAscending(sort) ? "ascending" : "descending";
	}

	return (
		<thead>
			<tr>
				{columns.map((column) => (
					<th
						key={column.title}
						scope="col"
						style={{ width: column.width }}
						aria-sort={describeSort(column)}
					>
						{column.value ? (
							<button type="button" onClick={() => sortBy(column)}>
								{column.title}
							</button>
						) : (
							column.title
						)}
					</th>
				))}
			</tr>
		</thead>
	);
}

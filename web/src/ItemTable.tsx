// A table of items. Clicking a row opens that item's page.

import { type ReactNode, useEffect, useRef } from "react";
import { Link, useNavigate, useNavigationType } from "react-router";
import { getTone } from "../../client/format.js";
import { getItemUrl } from "../../client/page.js";
import { ItemIcon } from "./ItemIcon.js";
import type { Column, Sort } from "./sorting.js";
import { TableHead } from "./TableHead.js";

interface TableItem {
	id: number;
	name: string;
	icon: string;
}

export interface ItemColumn<T> extends Column<T> {
	show: (item: T) => ReactNode;
	gain?: (item: T) => number | null; // green above zero, red below
}

// Goes before the other columns
export const getNameColumn = <T extends TableItem>(width: string): Column<T> => ({
	title: "Item",
	width,
	value: (item) => item.name,
	isLowestBest: true,
});

let openedId: number | null = null; // the last item that was opened from a table

interface ItemTableProps<T> {
	items: T[];
	nameColumn: Column<T>;
	columns: ItemColumn<T>[];
	sort: Sort<T> | null;
	onSort: (sort: Sort<T> | null) => void;
	isRoomy: boolean;
}

export function ItemTable<T extends TableItem>({
	items,
	nameColumn,
	columns,
	sort,
	onSort,
	isRoomy,
}: ItemTableProps<T>) {
	const navigate = useNavigate();
	const type = useNavigationType();
	const table = useRef<HTMLTableElement>(null);

	// The browser's Back button also gives the keyboard its place back
	useEffect(() => {
		if (type !== "POP") return;
		const row = `[data-id="${openedId}"] a`;
		table.current
			?.querySelector<HTMLAnchorElement>(row)
			?.focus({ preventScroll: true });
	}, []);

	return (
		<table ref={table} className={`flips items ${isRoomy ? "roomy" : ""}`}>
			<TableHead columns={[nameColumn, ...columns]} sort={sort} onSort={onSort} />
			<tbody>
				{items.map((item) => (
					<tr
						key={item.id}
						data-id={item.id}
						onClick={({ target }) => {
							openedId = item.id;
							// The link opens it by itself, and a heart doesn't open it
							if (target instanceof Element && target.closest("a, button")) return;
							navigate(getItemUrl(item.name));
						}}
					>
						<th scope="row">
							<span className="item">
								<ItemIcon file={item.icon} />
								<Link to={getItemUrl(item.name)}>{item.name}</Link>
							</span>
						</th>
						{columns.map(({ title, show, gain }) => (
							<td key={title} className={getTone(gain?.(item) ?? null)}>
								{show(item)}
							</td>
						))}
					</tr>
				))}
			</tbody>
		</table>
	);
}

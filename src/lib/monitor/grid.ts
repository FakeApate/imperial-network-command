/** Columns of the grid. */
export const COLUMN_COUNT = 12;
const MIN_COLUMNS = 3;
const MIN_ROWS = 3;

/** A section on the grid, in the order in which the sections are placed. */
export interface Item {
	id: string;
	/** First column, from 0. */
	column: number;
	columns: number;
	rows: number;
	/** Section that must end above this one, even if there is space beside it. */
	below: string | null;
}

/** Limits a size to the grid. */
export function clampSize(column: number, columns: number, rows: number) {
	return {
		columns: Math.max(MIN_COLUMNS, Math.min(COLUMN_COUNT - column, Math.round(columns))),
		rows: Math.max(MIN_ROWS, Math.round(rows)),
	};
}

/** Puts every section as high as possible without an overlap. Returns the first row of each. */
export function placeItems(items: Item[]): Map<string, number> {
	const ends = Array<number>(COLUMN_COUNT).fill(0);
	const rows = new Map<string, number>();
	const bottoms = new Map<string, number>();
	for (const { id, column, columns, rows: height, below } of items) {
		const row = Math.max(bottoms.get(below ?? "") ?? 0, ...ends.slice(column, column + columns));
		rows.set(id, row);
		bottoms.set(id, row + height);
		ends.fill(row + height, column, column + columns);
	}
	return rows;
}

/** Moves a section as close as possible to a place. Returns all sections in their new order. */
export function moveItem(items: Item[], id: string, column: number, row: number): Item[] {
	const moved = items.find((item) => item.id === id);
	if (!moved) return items;
	const others = items.filter((item) => item !== moved);
	const rows = placeItems(others);
	const getRow = (item: Item) => rows.get(item.id) ?? 0;
	// Sections whose middle is above the new place stay above.
	const above = others.filter((item) => getRow(item) + item.rows / 2 <= row);
	const rest = others.filter((item) => !above.includes(item));
	const item: Item = {
		...moved,
		column: Math.max(0, Math.min(COLUMN_COUNT - moved.columns, Math.round(column))),
		below: null,
	};
	// Without a limit it goes as high as it can, otherwise it lines up with the end of a section.
	let distance = Math.abs((placeItems([...above, item]).get(id) ?? 0) - row);
	for (const other of above) {
		const otherDistance = Math.abs(getRow(other) + other.rows - row);
		if (otherDistance >= distance) continue;
		distance = otherDistance;
		item.below = other.id;
	}
	return [...above, item, ...rest];
}

/** Moves a section up or down past the next edge of another section. */
export function stepItem(items: Item[], id: string, direction: number): Item[] {
	const current = items.find((item) => item.id === id);
	const row = placeItems(items).get(id);
	if (!current || row === undefined) return items;
	const others = items.filter((item) => item !== current);
	const rows = placeItems(others);
	const edges = others
		.flatMap((item) => [rows.get(item.id) ?? 0, (rows.get(item.id) ?? 0) + item.rows])
		.filter((edge) => (edge - row) * direction > 0);
	if (edges.length === 0) return items;
	const next = direction > 0 ? Math.min(...edges) : Math.max(...edges);
	return moveItem(items, id, current.column, next);
}

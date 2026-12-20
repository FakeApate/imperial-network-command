import { COLUMN_COUNT, Item, placeItems } from "lib/monitor/grid";
import React from "lib/react";

const STORAGE_KEY = "monitor-layout";

/** Place and size of a section. */
export interface Layout {
	isOpen: boolean;
	column: number;
	columns: number;
	/** Null to fit the content. */
	rows: number | null;
	/** Sections with a lower number are placed first. */
	order: number;
	/** Section that must end above this one. */
	below: string | null;
}

type Layouts = Partial<Record<string, Partial<Layout>>>;

const DEFAULTS: Layout = {
	isOpen: true,
	column: 0,
	columns: COLUMN_COUNT,
	rows: null,
	order: 0,
	below: null,
};

/** Other defaults for single sections. The Go board is about square at this width. */
const SECTION_DEFAULTS: Layouts = { go: { columns: 4 } };

/** The layout of all sections and the functions to change it. */
export interface LayoutStore {
	isEditing: boolean;
	setIsEditing: (isEditing: boolean) => void;
	/** The sections of the current page in their order. */
	items: Item[];
	/** First row of each section. */
	places: Map<string, number>;
	get: (id: string) => Layout;
	change: (id: string, layout: Partial<Layout>) => void;
	/** Saves the order and place of all sections of the page. */
	arrange: (items: Item[]) => void;
	/** Forgets the layout of the current page. */
	reset: () => void;
	/** Reports how many rows show the whole content, or null if the section is gone. */
	setFittingRows: (id: string, rows: number | null) => void;
}

function readLayouts(): Layouts {
	try {
		return JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY) ?? "{}") ?? {};
	} catch {
		return {};
	}
}

/** Gives the sections access to the layout. */
export const LayoutContext = React.createContext<LayoutStore | null>(null);

/** Creates the layout store, it remembers the layout in the storage of the game. */
export function useLayoutStore(): LayoutStore {
	const [layouts, setLayouts] = React.useState(readLayouts);
	const [isEditing, setIsEditing] = React.useState(false);
	const [fittingRows, setAllFittingRows] = React.useState<[string, number][]>([]);
	React.useEffect(() => {
		globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(layouts));
	}, [layouts]);

	const get = (id: string) => ({ ...DEFAULTS, ...SECTION_DEFAULTS[id], ...layouts[id] });
	const items = fittingRows
		.map(([id, fitting]) => ({ id, fitting, ...get(id) }))
		.sort((a, b) => a.order - b.order)
		.map(({ id, fitting, isOpen, column, columns, rows, below }) => ({
			id,
			column,
			columns,
			rows: isOpen && rows !== null ? rows : fitting,
			below,
		}));

	return {
		isEditing,
		setIsEditing,
		items,
		places: placeItems(items),
		get,
		change: (id, layout) => setLayouts((old) => ({ ...old, [id]: { ...old[id], ...layout } })),
		arrange: (items) =>
			setLayouts((old) => ({
				...old,
				...Object.fromEntries(
					items.map(({ id, column, below }, order) => [
						id,
						{ ...old[id], column, below, order },
					]),
				),
			})),
		reset: () => {
			const ids = items.map((item) => item.id);
			setLayouts((old) =>
				Object.fromEntries(Object.entries(old).filter(([id]) => !ids.includes(id))),
			);
		},
		setFittingRows: (id, rows) =>
			setAllFittingRows((old) => {
				if (rows === null) return old.filter(([other]) => other !== id);
				const index = old.findIndex(([other]) => other === id);
				if (index < 0) return [...old, [id, rows]];
				return old[index][1] === rows ? old : old.with(index, [id, rows]);
			}),
	};
}

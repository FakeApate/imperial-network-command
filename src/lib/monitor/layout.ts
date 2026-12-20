import React from "lib/react";

const STORAGE_KEY = "monitor-layout";
/** Columns of the grid. */
export const COLUMN_COUNT = 12;
/** Height of a grid row in pixels, also in style.ts. */
export const ROW_HEIGHT = 24;
/** Space between two sections in pixels, also in style.ts. */
export const GAP = 12;
const MIN_COLUMNS = 3;
const MIN_ROWS = 3;

/** Place and size of a section. */
export interface Layout {
	isOpen: boolean;
	columns: number;
	/** Null to fit the content. */
	rows: number | null;
	/** Sections with a lower number come first. */
	order: number;
}

type Layouts = Partial<Record<string, Partial<Layout>>>;

const DEFAULTS: Layout = { isOpen: true, columns: COLUMN_COUNT, rows: null, order: 0 };

/** The layout of all sections and the functions to change it. */
export interface LayoutStore {
	isEditing: boolean;
	setIsEditing: (isEditing: boolean) => void;
	/** The section under a dragged one. */
	dropId: string | null;
	setDropId: (id: string | null) => void;
	get: (id: string) => Layout;
	change: (id: string, layout: Partial<Layout>) => void;
	/** Moves a section to the place of another one, ids are all sections of the page in order. */
	move: (ids: string[], id: string, targetId: string | undefined) => void;
	/** Forgets the layout of these sections. */
	reset: (ids: string[]) => void;
}

/** Limits a size to the grid. */
export function clampSize(columns: number, rows: number, maxColumns = COLUMN_COUNT) {
	return {
		columns: Math.max(MIN_COLUMNS, Math.min(maxColumns, Math.round(columns))),
		rows: Math.max(MIN_ROWS, Math.round(rows)),
	};
}

/** Returns the ids of all sections on the page in their visible order. */
export function getSectionIds(document: Document): string[] {
	return [...document.querySelectorAll<HTMLElement>(".section")]
		.sort((a, b) => Number(a.style.order) - Number(b.style.order))
		.map((element) => element.dataset.id ?? "");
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
	const [dropId, setDropId] = React.useState<string | null>(null);
	React.useEffect(() => {
		globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(layouts));
	}, [layouts]);

	return {
		isEditing,
		setIsEditing,
		dropId,
		setDropId,
		get: (id) => ({ ...DEFAULTS, ...layouts[id] }),
		change: (id, layout) => setLayouts((old) => ({ ...old, [id]: { ...old[id], ...layout } })),
		move: (ids, id, targetId) => {
			const target = targetId === undefined ? -1 : ids.indexOf(targetId);
			if (target < 0) return;
			const moved = ids.filter((other) => other !== id);
			moved.splice(target, 0, id);
			setLayouts((old) => ({
				...old,
				...Object.fromEntries(moved.map((id, order) => [id, { ...old[id], order }])),
			}));
		},
		reset: (ids) =>
			setLayouts((old) =>
				Object.fromEntries(Object.entries(old).filter(([id]) => !ids.includes(id))),
			),
	};
}

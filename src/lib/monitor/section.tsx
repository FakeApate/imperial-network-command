import { clampSize, COLUMN_COUNT, moveItem, stepItem } from "lib/monitor/grid";
import { LayoutContext, LayoutStore } from "lib/monitor/layout";
import React from "lib/react";

/** Height of a grid row in pixels, also in style.ts. */
const ROW_HEIGHT = 24;
/** Space between two sections in pixels, also in style.ts. */
const GAP = 12;
/** Padding and border of a panel above and below its content. */
const FRAME_HEIGHT = 26;
/** Arrow keys as steps in columns and rows. */
const ARROWS: Partial<Record<string, [number, number]>> = {
	ArrowLeft: [-1, 0],
	ArrowRight: [1, 0],
	ArrowUp: [0, -1],
	ArrowDown: [0, 1],
};

/** Keeps the store informed how many rows show the whole content. */
function useFittingRows(id: string, ref: React.RefObject<HTMLElement>, store: LayoutStore): void {
	const { setFittingRows } = store;
	React.useLayoutEffect(() => {
		const element = ref.current;
		if (!element) return;
		const measure = () =>
			setFittingRows(id, Math.ceil((element.offsetHeight + FRAME_HEIGHT + GAP) / ROW_HEIGHT));
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => {
			observer.disconnect();
			setFittingRows(id, null);
		};
		// setFittingRows only passes its values on to React, so an old one works as well.
	}, [id, ref]);
}

/** Position of the pointer in columns and rows of the grid. */
function getGridPosition(event: React.PointerEvent<HTMLElement>) {
	const grid = event.currentTarget.closest(".grid");
	if (!grid) throw new Error("The section is not on a grid");
	const { left, top, width } = grid.getBoundingClientRect();
	return {
		column: (event.clientX - left) / ((width + GAP) / COLUMN_COUNT),
		row: (event.clientY - top) / ROW_HEIGHT,
	};
}

/**
 * A collapsible panel on the grid of the page. In edit mode it can be moved by dragging it
 * and resized at its corner, or both with the arrow keys.
 */
export function Section(props: {
	id: string;
	title: string;
	/** Text on the right of the title. */
	note?: string;
	className?: string;
	children: React.ReactNode;
}) {
	const { id, title, note, className, children } = props;
	const store = React.useContext(LayoutContext);
	if (!store) throw new Error("A section needs a LayoutContext");
	const contentRef = React.useRef<HTMLDivElement>(null);
	useFittingRows(id, contentRef, store);
	const { isEditing, items } = store;
	const { isOpen, column, columns, rows } = store.get(id);
	const row = store.places.get(id) ?? 0;
	const shownRows = items.find((item) => item.id === id)?.rows ?? 1;
	/** Where the pointer was when the drag started, relative to the section. */
	const grabbed = React.useRef({ column: 0, row: 0 });

	const grab = (event: React.PointerEvent<HTMLElement>) => {
		event.stopPropagation();
		event.currentTarget.setPointerCapture(event.pointerId);
		const pointer = getGridPosition(event);
		grabbed.current = { column: pointer.column - column, row: pointer.row - row };
	};

	const dragProps = isEditing && {
		tabIndex: 0,
		onPointerDown: grab,
		onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
			if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
			const pointer = getGridPosition(event);
			const newColumn = pointer.column - grabbed.current.column;
			const newRow = pointer.row - grabbed.current.row;
			// Ignores the small movements of a click.
			if (Math.abs(newColumn - column) < 0.5 && Math.abs(newRow - row) < 0.5) return;
			store.arrange(moveItem(items, id, newColumn, newRow));
		},
		onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
			const step = ARROWS[event.key];
			if (!step) return;
			event.preventDefault();
			store.arrange(
				step[0] === 0
					? stepItem(items, id, step[1])
					: moveItem(items, id, column + step[0], row),
			);
		},
	};

	const resize = (event: React.PointerEvent<HTMLElement>) => {
		event.stopPropagation();
		if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
		const pointer = getGridPosition(event);
		const size = clampSize(column, pointer.column - column, pointer.row - row);
		// The height keeps fitting the content while only the width is dragged.
		const isFitting =
			rows === null && Math.abs(pointer.row - row - grabbed.current.row) < 0.5;
		store.change(id, isFitting ? { columns: size.columns } : size);
	};

	return (
		<section
			data-id={id}
			className={isOpen && rows !== null ? "panel section fixed" : "panel section"}
			style={{
				gridColumn: `${column + 1} / span ${columns}`,
				gridRow: `${row + 1} / span ${shownRows}`,
			}}
			aria-label={title}
			{...dragProps}
		>
			<div className="scroll">
				<div ref={contentRef}>
					<details
						open={isOpen}
						onToggle={(event) => {
							const { open } = event.currentTarget;
							if (open !== isOpen) store.change(id, { isOpen: open });
						}}
					>
						<summary className="label" tabIndex={isEditing ? -1 : 0}>
							<span>{title}</span>
							<span className="note">{note}</span>
						</summary>
						<div className={className}>{children}</div>
					</details>
				</div>
			</div>
			{isEditing && isOpen && (
				<button
					className="handle"
					aria-label={`Resize ${title}`}
					title="Drag to resize, double-click to fit the height"
					onPointerDown={grab}
					onPointerMove={resize}
					onDoubleClick={() => store.change(id, { rows: null })}
					onKeyDown={(event) => {
						event.stopPropagation();
						const step = ARROWS[event.key];
						if (!step) return;
						event.preventDefault();
						const size = clampSize(column, columns + step[0], shownRows + step[1]);
						store.change(id, step[1] === 0 ? { columns: size.columns } : size);
					}}
				/>
			)}
		</section>
	);
}

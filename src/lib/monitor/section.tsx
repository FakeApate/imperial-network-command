import {
	clampSize,
	COLUMN_COUNT,
	GAP,
	getSectionIds,
	LayoutContext,
	ROW_HEIGHT,
} from "lib/monitor/layout";
import React from "lib/react";

/** Padding and border of a panel above and below its content. */
const FRAME_HEIGHT = 26;
/** Arrow keys as steps in columns and rows. */
const ARROWS: Partial<Record<string, [number, number]>> = {
	ArrowLeft: [-1, 0],
	ArrowRight: [1, 0],
	ArrowUp: [0, -1],
	ArrowDown: [0, 1],
};

/** The number of rows that show the whole content. */
function useFittingRows(ref: React.RefObject<HTMLElement>): number {
	const [rows, setRows] = React.useState(3);
	React.useLayoutEffect(() => {
		const element = ref.current;
		if (!element) return;
		const measure = () =>
			setRows(Math.ceil((element.offsetHeight + FRAME_HEIGHT + GAP) / ROW_HEIGHT));
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, [ref]);
	return rows;
}

/**
 * A collapsible panel on the grid of the page. In edit mode it can be dragged to the
 * place of another section and resized at its corner, or with the arrow keys.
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
	const fittingRows = useFittingRows(contentRef);
	const dragStartY = React.useRef(0);
	const { isEditing, dropId } = store;
	const { isOpen, columns, rows, order } = store.get(id);
	const shownRows = isOpen && rows !== null ? rows : fittingRows;

	const findTarget = (event: React.PointerEvent<HTMLElement>) =>
		event.currentTarget.ownerDocument
			.elementFromPoint(event.clientX, event.clientY)
			?.closest<HTMLElement>(".section")?.dataset.id;

	const resize = (event: React.PointerEvent<HTMLElement>) => {
		const section = event.currentTarget.parentElement;
		const grid = section?.parentElement;
		if (!section || !grid || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
		const { left, top } = section.getBoundingClientRect();
		const area = grid.getBoundingClientRect();
		const columnWidth = (area.width + GAP) / COLUMN_COUNT;
		const start = Math.round((left - area.left) / columnWidth);
		const size = clampSize(
			(event.clientX - left + GAP) / columnWidth,
			(event.clientY - top + GAP) / ROW_HEIGHT,
			// Wider than the space on the right would move the section to the next line.
			COLUMN_COUNT - start,
		);
		// The height keeps fitting the content while only the width is dragged.
		const isFitting =
			rows === null && Math.abs(event.clientY - dragStartY.current) < ROW_HEIGHT / 2;
		store.change(id, isFitting ? { columns: size.columns } : size);
	};

	const dragProps = isEditing && {
		tabIndex: 0,
		onPointerDown: (event: React.PointerEvent<HTMLElement>) =>
			event.currentTarget.setPointerCapture(event.pointerId),
		onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
			if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
			store.setDropId(findTarget(event) ?? null);
		},
		onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
			const ids = getSectionIds(event.currentTarget.ownerDocument);
			store.move(ids, id, findTarget(event));
			store.setDropId(null);
		},
		onPointerCancel: () => store.setDropId(null),
		onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
			const step = ARROWS[event.key];
			if (!step) return;
			event.preventDefault();
			const ids = getSectionIds(event.currentTarget.ownerDocument);
			store.move(ids, id, ids[ids.indexOf(id) + step[0] + step[1]]);
		},
	};

	return (
		<section
			data-id={id}
			className={`panel section${isEditing && dropId === id ? " drop" : ""}`}
			style={{ gridColumn: `span ${columns}`, gridRow: `span ${shownRows}`, order }}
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
					onPointerDown={(event) => {
						event.stopPropagation();
						dragStartY.current = event.clientY;
						event.currentTarget.setPointerCapture(event.pointerId);
					}}
					onPointerMove={(event) => {
						event.stopPropagation();
						resize(event);
					}}
					onPointerUp={(event) => event.stopPropagation()}
					onDoubleClick={() => store.change(id, { rows: null })}
					onKeyDown={(event) => {
						event.stopPropagation();
						const step = ARROWS[event.key];
						if (!step) return;
						event.preventDefault();
						const size = clampSize(columns + step[0], shownRows + step[1]);
						store.change(id, step[1] === 0 ? { columns: size.columns } : size);
					}}
				/>
			)}
		</section>
	);
}

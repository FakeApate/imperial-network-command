import { GoResult } from "lib/goHistory";
import React from "lib/react";

/** Games in the chart. */
const GAME_COUNT = 30;
/** Height of the drawing, it is stretched to the free space. */
const HEIGHT = 100;
const GRID_LINES = [0, 0.25, 0.5, 0.75, 1];

/** A candle per game: it goes up by the points we won with, or down by those we lost with. */
export function GoChart({ games }: { games: GoResult[] }) {
	let total = 0;
	const candles = games.slice(-GAME_COUNT).map(({ ownScore, enemyScore }) => {
		const open = total;
		total += ownScore - enemyScore;
		return { open, close: total, title: `${ownScore} : ${enemyScore}` };
	});
	const values = [0, ...candles.map((candle) => candle.close)];
	const max = Math.max(...values);
	const range = Math.max(1, max - Math.min(...values));
	const getY = (value: number) => ((max - value) / range) * HEIGHT;
	return (
		<span className="market">
			<span className="row label">
				<span>{candles.length > 0 ? `Last ${candles.length} games` : "No games yet"}</span>
				<span>
					{total > 0 && "+"}
					{total} points
				</span>
			</span>
			<span className="plot">
				<svg
					viewBox={`0 0 ${GAME_COUNT} ${HEIGHT}`}
					preserveAspectRatio="none"
					role="img"
					aria-label="Won and lost games"
				>
					{GRID_LINES.map((part) => (
						<line key={part} x2={GAME_COUNT} y1={part * HEIGHT} y2={part * HEIGHT} />
					))}
					{candles.map(({ open, close, title }, i) => (
						<rect
							key={i}
							className={close > open ? "won" : "lost"}
							x={i + 0.15}
							y={getY(Math.max(open, close))}
							width={0.7}
							height={getY(Math.min(open, close)) - getY(Math.max(open, close))}
						>
							<title>{title}</title>
						</rect>
					))}
				</svg>
			</span>
		</span>
	);
}

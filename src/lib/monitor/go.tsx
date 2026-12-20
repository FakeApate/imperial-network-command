import { formatNumber } from "lib/format";
import { GoGame, Snapshot } from "lib/monitor/model";
import { Section } from "lib/monitor/section";
import React from "lib/react";

/** Distance between two points in units of the drawing. */
const STEP = 20;
/** A hexagon around the center. */
const STONE = "-7,0 -3.5,-6 3.5,-6 7,0 3.5,6 -3.5,6";
/** The player is always black. */
const SIDES: Partial<Record<string, string>> = { X: "own", O: "enemy" };

function Board({ board, lastMove }: Pick<GoGame, "board" | "lastMove">) {
	const size = board.length;
	// The game shows the first column on the left and its first point at the bottom.
	const getX = (x: number) => (x + 0.5) * STEP;
	const getY = (y: number) => (size - y - 0.5) * STEP;
	const points = board.flatMap((column, x) =>
		[...column].map((state, y) => ({ x, y, state })).filter(({ state }) => state !== "#"),
	);
	const links = points.flatMap(({ x, y, state }) =>
		[
			[x + 1, y],
			[x, y + 1],
		]
			.map(([toX, toY]) => ({ toX, toY, other: board[toX]?.[toY] ?? "#" }))
			.filter(({ other }) => other !== "#")
			.map(({ toX, toY, other }) => (
				<line
					key={`${x} ${y} ${toX}`}
					className={state === other ? SIDES[state] : undefined}
					x1={getX(x)}
					y1={getY(y)}
					x2={getX(toX)}
					y2={getY(toY)}
				/>
			)),
	);
	return (
		<svg viewBox={`0 0 ${size * STEP} ${size * STEP}`} role="img" aria-label="Go board">
			{links}
			{points.map(({ x, y, state }) => (
				<g key={`${x} ${y}`} transform={`translate(${getX(x)} ${getY(y)})`}>
					{SIDES[state] ? (
						<polygon className={SIDES[state]} points={STONE} />
					) : (
						<circle r={1.5} />
					)}
					{lastMove?.[0] === x && lastMove[1] === y && (
						<circle className="last" r={9.5} />
					)}
				</g>
			))}
		</svg>
	);
}

/** Shows the running IPvGO game and the results against its opponent. */
export function GoPanel({ go, isPlaying }: { go: Snapshot["go"]; isPlaying: boolean }) {
	const { opponent, ownScore, enemyScore, moves, stats } = go;
	const facts = [
		["Moves", String(moves)],
		["Won / lost", `${stats?.wins ?? 0} / ${stats?.losses ?? 0}`],
		["Win streak", String(stats?.winStreak ?? 0)],
		["Bonus", `+${formatNumber(stats?.bonusPercent ?? 0, 2)}% ${stats?.bonusDescription ?? ""}`],
	];
	return (
		<Section
			id="go"
			title={`IPvGO against ${opponent}`}
			note={isPlaying ? "" : "The player is off"}
			className="go"
		>
			<Board board={go.board} lastMove={go.lastMove} />
			<div className="results">
				<div className="row">
					<div className="own">
						<div className="label">Us</div>
						<div className="value">{ownScore}</div>
					</div>
					<div className="enemy right">
						<div className="label">{opponent}</div>
						<div className="value">{enemyScore}</div>
					</div>
				</div>
				<div className="balance">
					{/* One point each avoids an empty bar at the start. */}
					<div style={{ flex: ownScore + 1 }} />
					<div style={{ flex: enemyScore + 1 }} />
				</div>
				{facts.map(([name, value]) => (
					<div className="row" key={name}>
						<span className="label">{name}</span>
						<span>{value}</span>
					</div>
				))}
			</div>
		</Section>
	);
}

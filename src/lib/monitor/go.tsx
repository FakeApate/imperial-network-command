import { formatNumber } from "lib/format";
import { GoChart } from "lib/monitor/goChart";
import { GoGame, Snapshot } from "lib/monitor/model";
import { Section } from "lib/monitor/section";
import React from "lib/react";

/** Distance between two points in units of the drawing. */
const STEP = 20;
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
		<svg className="board" viewBox={`0 0 ${size * STEP} ${size * STEP}`} role="img" aria-label="Go board">
			{links}
			{points.map(({ x, y, state }) => (
				<g key={`${x} ${y}`} transform={`translate(${getX(x)} ${getY(y)})`}>
					<circle className={SIDES[state]} r={SIDES[state] ? 4 : 0.8} />
					{lastMove?.[0] === x && lastMove[1] === y && (
						<circle className="last" r={7} />
					)}
				</g>
			))}
		</svg>
	);
}

function Results({ moves, stats, history }: GoGame) {
	const facts = [
		["Moves", String(moves)],
		["Won / lost", `${stats?.wins ?? 0} / ${stats?.losses ?? 0}`],
		["Win streak / best", `${stats?.winStreak ?? 0} / ${stats?.highestWinStreak ?? 0}`],
		[stats?.bonusDescription ?? "Bonus", `+${formatNumber(stats?.bonusPercent ?? 0, 2)}%`],
	];
	return (
		<>
			{facts.map(([name, value]) => (
				<span className="row" key={name}>
					<span className="label">{name}</span>
					<span>{value}</span>
				</span>
			))}
			<GoChart games={history} />
		</>
	);
}

/** Shows the running IPvGO game. A click switches between the board and the results. */
export function GoPanel({ go, isPlaying }: { go: Snapshot["go"]; isPlaying: boolean }) {
	const [showResults, setShowResults] = React.useState(false);
	return (
		<Section
			id="go"
			title={`IPvGO: ${go.opponent}`}
			note={isPlaying ? `${go.ownScore} : ${go.enemyScore}` : "Off"}
			className="go"
		>
			<button
				title={showResults ? "Show the board" : "Show the results"}
				onClick={() => setShowResults(!showResults)}
			>
				{/* Both stay in place, so that the panel keeps its size. */}
				<span className={showResults ? "hidden" : ""}>
					<Board board={go.board} lastMove={go.lastMove} />
				</span>
				<span className={showResults ? "results" : "results hidden"}>
					<Results {...go} />
				</span>
			</button>
		</Section>
	);
}

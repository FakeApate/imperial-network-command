import { formatNumber } from "lib/format";
import { GoChart } from "lib/monitor/goChart";
import { GoGame, Snapshot } from "lib/monitor/model";
import { Section } from "lib/monitor/section";
import React from "lib/react";

/** Distance between two points in units of the drawing. */
const STEP = 20;
/** Length of the light behind the scan line. */
const TRAIL = 2 * STEP;
/** The four corners of a square around the center. */
const BRACKETS = "M-7,-4V-7H-4M4,-7H7V-4M7,4V7H4M-4,7H-7V4";
const CROSS = "M-1.5,-1.5L1.5,1.5M1.5,-1.5L-1.5,1.5";
/** The player is always black. */
const SIDES: Partial<Record<string, string>> = { X: "own", O: "enemy" };

/** Draws the board like the map of a network that is being taken over. */
function Board({ board, lastMove }: Pick<GoGame, "board" | "lastMove">) {
	const size = board.length;
	const length = size * STEP;
	// The game shows the first column on the left and its first point at the bottom.
	const getX = (x: number) => (x + 0.5) * STEP;
	const getY = (y: number) => (size - y - 0.5) * STEP;
	const points = board.flatMap((column, x) => [...column].map((state, y) => ({ x, y, state })));
	const links = points
		.filter(({ state }) => state !== "#")
		.flatMap(({ x, y, state }) =>
			[
				[x + 1, y],
				[x, y + 1],
			]
				.map(([toX, toY]) => ({ toX, toY, other: board[toX]?.[toY] ?? "#" }))
				.filter(({ other }) => other !== "#")
				.map(({ toX, toY, other }) => ({
					key: `${x} ${y} ${toX}`,
					side: state === other ? SIDES[state] : undefined,
					line: { x1: getX(x), y1: getY(y), x2: getX(toX), y2: getY(toY) },
				})),
		);
	return (
		<svg className="board" viewBox={`0 0 ${length} ${length}`} role="img" aria-label="Go board">
			{links.map(({ key, side, line }) => (
				<line key={key} className={side} {...line} />
			))}
			{links
				.filter(({ side }) => side === "own")
				.map(({ key, line }) => (
					<line key={key} className="packet" {...line} />
				))}
			{[...board.keys()].map((i) => (
				<g key={i}>
					<text x={getX(i)} y={length - 1}>
						{i}
					</text>
					<text x={3} y={getY(i) + 1.2}>
						{i}
					</text>
				</g>
			))}
			{lastMove && (
				<path
					className="target"
					d={BRACKETS}
					transform={`translate(${getX(lastMove[0])} ${getY(lastMove[1])})`}
				/>
			)}
			{points.map(({ x, y, state }) => (
				<g key={`${x} ${y}`} transform={`translate(${getX(x)} ${getY(y)})`}>
					{state === "#" && <path className="dead" d={CROSS} />}
					{state === "." && <circle r={0.8} />}
					{SIDES[state] && <circle className={SIDES[state]} r={4} />}
				</g>
			))}
			{/* A bright copy of the grid that is only visible right behind the scan line. */}
			<linearGradient id="go-trail">
				<stop offset="0" stopColor="#000" />
				<stop offset="1" stopColor="#fff" />
			</linearGradient>
			<mask
				id="go-scan"
				maskUnits="userSpaceOnUse"
				x={0}
				y={0}
				width={length}
				height={length}
			>
				<rect className="scan" x={-TRAIL} width={TRAIL} height={length} fill="url(#go-trail)" />
			</mask>
			<g className="lit" mask="url(#go-scan)">
				{links.map(({ key, line }) => (
					<line key={key} {...line} />
				))}
				{points
					.filter(({ state }) => state !== "#")
					.map(({ x, y, state }) => (
						<circle
							key={`${x} ${y}`}
							className={SIDES[state]}
							cx={getX(x)}
							cy={getY(y)}
							r={SIDES[state] ? 4 : 1.4}
						/>
					))}
			</g>
			<line className="scan" y2={length} />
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

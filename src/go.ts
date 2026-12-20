import { NS } from "@ns";
import { recordGoResult } from "lib/goHistory";
import { PASS, Position, Search } from "lib/goEngine";

const THINK_MS = 800;
const SLICE_MS = 20;

type Opponent = Parameters<NS["go"]["resetBoardState"]>[0];

/** Thinks in short slices so the game stays responsive. */
async function findMove(ns: NS, board: string[]): Promise<number> {
	const history = [...ns.go.getMoveHistory(), board];
	const search = new Search(new Position(board), ns.go.getGameState().komi, history);
	for (let spent = 0; spent < THINK_MS; spent += SLICE_MS) {
		const end = performance.now() + SLICE_MS;
		while (performance.now() < end) search.step();
		await ns.sleep(10);
	}
	const best = search.ranking()[0];
	if (!best) return PASS;
	ns.print(`Move ${best.move}, ${(best.value * 100).toFixed(0)}% after ${best.visits} games`);
	return best.move;
}

async function playGame(ns: NS): Promise<void> {
	let opponentPassed = false;
	while (ns.go.getCurrentPlayer() !== "None") {
		const { blackScore, whiteScore } = ns.go.getGameState();
		const board = ns.go.getBoardState();
		const won = opponentPassed && blackScore > whiteScore;
		const move: number = won ? PASS : await findMove(ns, board);
		const reply =
			move === PASS
				? await ns.go.passTurn()
				: await ns.go.makeMove(Math.floor(move / board.length), move % board.length);
		opponentPassed = reply.type === "pass";
	}
}

/**
 * Plays IPvGO until stopped. Usage: run go.js [opponent] [board size]
 * Without an opponent it stays with the last one. An unfinished game against another
 * opponent is given up.
 */
export async function main(ns: NS): Promise<void> {
	ns.disableLog("ALL");
	const current = ns.go.getOpponent();
	const opponent = (ns.args[0] ?? (current === "No AI" ? "Netburners" : current)) as Opponent;
	const size = (ns.args[1] ?? 7) as 5 | 7 | 9 | 13;
	if (current !== opponent) ns.go.resetBoardState(opponent, size);
	while (true) {
		// A game that was over before the script started is already recorded.
		const isRunning = ns.go.getCurrentPlayer() !== "None";
		await playGame(ns);
		const { blackScore, whiteScore } = ns.go.getGameState();
		if (isRunning) {
			recordGoResult(ns, { opponent, ownScore: blackScore, enemyScore: whiteScore });
		}
		const stats = ns.go.analysis.getStats()[opponent];
		ns.print(
			`${blackScore} : ${whiteScore} against ${opponent}, ${stats?.wins} wins, ` +
				`${stats?.losses} losses, +${stats?.bonusPercent.toFixed(2)}% ${stats?.bonusDescription}`,
		);
		await ns.sleep(1000);
		ns.go.resetBoardState(opponent, size);
	}
}

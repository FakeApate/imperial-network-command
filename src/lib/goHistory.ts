import { NS } from "@ns";

const FILE = "go-history.txt";
const MAX_GAMES = 200;

/** Result of a finished IPvGO game. */
export interface GoResult {
	opponent: string;
	ownScore: number;
	enemyScore: number;
}

/** Returns the recorded games, oldest first. */
export function readGoHistory(ns: NS): GoResult[] {
	try {
		const history = JSON.parse(ns.read(FILE) || "[]");
		return Array.isArray(history) ? history : [];
	} catch {
		return [];
	}
}

/** Adds a game, because the game itself only counts wins and losses. */
export function recordGoResult(ns: NS, result: GoResult): void {
	ns.write(FILE, JSON.stringify([...readGoHistory(ns), result].slice(-MAX_GAMES)), "w");
}

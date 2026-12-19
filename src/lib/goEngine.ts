const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;
const DEAD = 3;
export const PASS = -1;

/** A Go position. Points are indexed as x * size + y, matching the game's board strings. */
export class Position {
	readonly size: number;
	readonly cells: Uint8Array;
	private readonly neighbors: number[][];
	private readonly diagonals: number[][];
	private ko = PASS;

	constructor(board: string[] | Position) {
		if (board instanceof Position) {
			this.size = board.size;
			this.cells = board.cells.slice();
			this.neighbors = board.neighbors;
			this.diagonals = board.diagonals;
			this.ko = board.ko;
			return;
		}
		const size = board.length;
		this.size = size;
		this.cells = Uint8Array.from([...board.join("")].map((c) => ".XO#".indexOf(c)));
		const around = (p: number, offsets: number[][]) =>
			offsets
				.map(([dx, dy]) => [Math.floor(p / size) + dx, (p % size) + dy])
				.filter(([x, y]) => x >= 0 && y >= 0 && x < size && y < size)
				.map(([x, y]) => x * size + y)
				.filter((q) => this.cells[q] !== DEAD);
		const points = [...this.cells.keys()];
		this.neighbors = points.map((p) => around(p, [[0, 1], [1, 0], [0, -1], [-1, 0]]));
		this.diagonals = points.map((p) => around(p, [[1, 1], [1, -1], [-1, 1], [-1, -1]]));
	}

	/** Returns the stones of the chain at p, or undefined if it still has a liberty. */
	private captured(p: number): number[] | undefined {
		const color = this.cells[p];
		const chain = [p];
		for (const stone of chain) {
			for (const q of this.neighbors[stone]) {
				if (this.cells[q] === EMPTY) return undefined;
				if (this.cells[q] === color && !chain.includes(q)) chain.push(q);
			}
		}
		return chain;
	}

	/** Plays a move and returns false, leaving the position unchanged, if it is illegal. */
	place(p: number, color: number): boolean {
		if (p === PASS) {
			this.ko = PASS;
			return true;
		}
		if (this.cells[p] !== EMPTY || p === this.ko) return false;
		this.cells[p] = color;
		const taken: number[] = [];
		for (const q of this.neighbors[p]) {
			if (this.cells[q] !== 3 - color) continue;
			const chain = this.captured(q);
			if (!chain) continue;
			for (const stone of chain) this.cells[stone] = EMPTY;
			taken.push(...chain);
		}
		if (taken.length === 0 && this.captured(p)) {
			this.cells[p] = EMPTY;
			return false;
		}
		const alone = this.neighbors[p].every((q) => this.cells[q] !== color);
		const liberties = this.neighbors[p].filter((q) => this.cells[q] === EMPTY).length;
		this.ko = taken.length === 1 && alone && liberties === 1 ? taken[0] : PASS;
		return true;
	}

	/** Whether p is an eye the color should not fill itself. */
	private isOwnEye(p: number, color: number): boolean {
		if (!this.neighbors[p].every((q) => this.cells[q] === color)) return false;
		const hostile = this.diagonals[p].filter((q) => this.cells[q] === 3 - color).length;
		return hostile < (this.diagonals[p].length < 4 ? 1 : 2);
	}

	/** Empty points worth trying, legality is only checked when placing. */
	candidates(color: number): number[] {
		const result: number[] = [];
		for (let p = 0; p < this.cells.length; p++) {
			if (this.cells[p] === EMPTY && !this.isOwnEye(p, color)) result.push(p);
		}
		return result;
	}

	/** Stones plus surrounded empty points of black minus those of white. */
	margin(): number {
		let total = 0;
		const seen = new Set<number>();
		for (let p = 0; p < this.cells.length; p++) {
			if (this.cells[p] === BLACK) total++;
			else if (this.cells[p] === WHITE) total--;
			else if (this.cells[p] === EMPTY && !seen.has(p)) {
				seen.add(p);
				const region = [p];
				let owners = 0;
				for (const point of region) {
					for (const q of this.neighbors[point]) {
						if (this.cells[q] !== EMPTY) owners |= this.cells[q];
						else if (!seen.has(q)) {
							seen.add(q);
							region.push(q);
						}
					}
				}
				if (owners === BLACK) total += region.length;
				else if (owners === WHITE) total -= region.length;
			}
		}
		return total;
	}

	/** The board in the format of ns.go.getBoardState(). */
	toStrings(): string[] {
		const text = Array.from(this.cells, (cell) => ".XO#"[cell]).join("");
		return Array.from({ length: this.size }, (_, x) =>
			text.slice(x * this.size, (x + 1) * this.size),
		);
	}
}

interface TreeNode {
	move: number;
	visits: number;
	value: number;
	untried: number[];
	children: TreeNode[];
}

function takeRandom(moves: number[]): number {
	const i = Math.floor(Math.random() * moves.length);
	const move = moves[i];
	moves[i] = moves[moves.length - 1];
	moves.pop();
	return move;
}

function playOut(position: Position, color: number): void {
	let passes = 0;
	for (let turn = position.cells.length * 3; turn > 0 && passes < 2; turn--) {
		const moves = position.candidates(color);
		let placed = false;
		while (!placed && moves.length > 0) placed = position.place(takeRandom(moves), color);
		if (placed) passes = 0;
		else {
			position.place(PASS, color);
			passes++;
		}
		color = 3 - color;
	}
}

/** Monte Carlo tree search for the best move of black. */
export class Search {
	private readonly root: TreeNode;

	/** Moves that recreate a position in the history are illegal and left out. */
	constructor(
		private readonly position: Position,
		private readonly komi: number,
		history: string[][],
	) {
		const past = new Set(history.map((board) => board.join("")));
		const untried = position.candidates(BLACK).filter((move) => {
			const next = new Position(position);
			return next.place(move, BLACK) && !past.has(next.toStrings().join(""));
		});
		this.root = { move: PASS, visits: 0, value: 0, untried, children: [] };
	}

	/** Runs one simulated game. */
	step(): void {
		const position = new Position(this.position);
		const path = [this.root];
		let node = this.root;
		let color = BLACK;
		while (node.untried.length === 0 && node.children.length > 0) {
			const scale = 0.7 * Math.sqrt(Math.log(node.visits));
			let best = node.children[0];
			let bestScore = -Infinity;
			for (const child of node.children) {
				const score = child.value / child.visits + scale / Math.sqrt(child.visits);
				if (score > bestScore) [best, bestScore] = [child, score];
			}
			node = best;
			position.place(node.move, color);
			path.push(node);
			color = 3 - color;
		}
		while (node.untried.length > 0) {
			const move = takeRandom(node.untried);
			if (!position.place(move, color)) continue;
			color = 3 - color;
			const untried = position.candidates(color);
			const child: TreeNode = { move, visits: 0, value: 0, untried, children: [] };
			node.children.push(child);
			path.push(child);
			break;
		}
		playOut(position, color);
		const margin = position.margin() - this.komi;
		// Winning matters most, the margin breaks ties in favor of a higher score.
		const black = (margin > 0 ? 0.9 : 0) + 0.1 * (0.5 + margin / (2 * position.cells.length));
		path.forEach((visited, depth) => {
			visited.visits++;
			visited.value += depth % 2 === 1 ? black : 1 - black;
		});
	}

	/** The moves found so far, best first. */
	ranking(): { move: number; visits: number; value: number }[] {
		return this.root.children
			.map(({ move, visits, value }) => ({ move, visits, value: value / visits }))
			.sort((a, b) => b.visits - a.visits);
	}
}

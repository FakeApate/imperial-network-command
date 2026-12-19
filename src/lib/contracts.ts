import { CodingContractSignatures } from "@ns";

type Solvers = {
	[T in keyof CodingContractSignatures]: (
		data: CodingContractSignatures[T][0],
	) => CodingContractSignatures[T][1];
};

/** Best profit with at most the given number of buy and sell pairs. */
function trade(transactions: number, prices: number[]): number {
	const hold = Array<number>(transactions + 1).fill(-Infinity);
	const sold = Array<number>(transactions + 1).fill(0);
	for (const price of prices) {
		for (let i = transactions; i > 0; i--) {
			sold[i] = Math.max(sold[i], hold[i] + price);
			hold[i] = Math.max(hold[i], sold[i - 1] - price);
		}
	}
	return sold[transactions];
}

/** Number of ways to add up the parts to the total. */
function countSums(total: number, parts: number[]): number {
	const ways = [1, ...Array<number>(total).fill(0)];
	for (const part of parts) {
		for (let sum = part; sum <= total; sum++) ways[sum] += ways[sum - part];
	}
	return ways[total];
}

function countPaths(grid: number[][]): number {
	const paths = [1, ...Array<number>(grid[0].length - 1).fill(0)];
	for (const row of grid) {
		row.forEach((blocked, x) => {
			paths[x] = blocked ? 0 : paths[x] + (x > 0 ? paths[x - 1] : 0);
		});
	}
	return paths[paths.length - 1];
}

/** Shifts the letters A to Z and leaves everything else as it is. */
function shiftLetter(letter: string, amount: number): string {
	if (!/[A-Z]/.test(letter)) return letter;
	return String.fromCharCode(((letter.charCodeAt(0) - 65 + amount + 26) % 26) + 65);
}

function isPowerOfTwo(value: number): boolean {
	return (value & (value - 1)) === 0;
}

/** XOR of the positions of all set bits. In a valid Hamming code it is 0. */
function getSyndrome(bits: number[]): number {
	return bits.reduce((syndrome, bit, i) => (bit ? syndrome ^ i : syndrome), 0);
}

function shortest(options: string[]): string {
	return options.reduce((best, option) => (option.length < best.length ? option : best));
}

/** One solver for every contract type of the game. */
export const solvers: Solvers = {
	"Find Largest Prime Factor": (data) => {
		let rest = data;
		for (let factor = 2; factor * factor <= rest; factor++) {
			while (rest % factor === 0 && rest > factor) rest /= factor;
		}
		return rest;
	},

	"Subarray with Maximum Sum": (data) => {
		let sum = -Infinity;
		let best = -Infinity;
		for (const value of data) {
			sum = Math.max(value, sum + value);
			best = Math.max(best, sum);
		}
		return best;
	},

	"Total Ways to Sum": (data) =>
		countSums(
			data,
			Array.from({ length: data - 1 }, (_, i) => i + 1),
		),

	"Total Ways to Sum II": ([total, parts]) => countSums(total, parts),

	"Spiralize Matrix": (data) => {
		const result: number[] = [];
		let rest = data;
		while (rest.length > 0 && rest[0].length > 0) {
			const [top, ...below] = rest;
			result.push(...top);
			// Turn the rest counterclockwise, so its right column becomes the top row.
			rest = below.length === 0 ? [] : top.map((_, x) => below.map((row) => row[x])).reverse();
		}
		return result;
	},

	"Array Jumping Game": (data) => {
		let reach = 0;
		for (let i = 0; i < data.length && i <= reach; i++) reach = Math.max(reach, i + data[i]);
		return reach >= data.length - 1 ? 1 : 0;
	},

	"Array Jumping Game II": (data) => {
		let jumps = 0;
		let reach = 0;
		for (let from = 0; reach < data.length - 1; jumps++) {
			const next = Math.max(...data.slice(from, reach + 1).map((jump, i) => from + i + jump));
			if (next <= reach) return 0;
			from = reach + 1;
			reach = next;
		}
		return jumps;
	},

	"Merge Overlapping Intervals": (data) => {
		const result: [number, number][] = [];
		for (const [start, end] of [...data].sort((a, b) => a[0] - b[0])) {
			const last = result[result.length - 1];
			if (last && start <= last[1]) last[1] = Math.max(last[1], end);
			else result.push([start, end]);
		}
		return result;
	},

	"Generate IP Addresses": (data) => {
		const split = (rest: string, parts: number): string[] => {
			if (parts === 0) return rest === "" ? [""] : [];
			return [1, 2, 3]
				.map((length) => rest.slice(0, length))
				.filter((part, i) => part.length === i + 1 && String(Number(part)) === part)
				.filter((part) => Number(part) <= 255)
				.flatMap((part) =>
					split(rest.slice(part.length), parts - 1).map((end) =>
						parts === 1 ? part : `${part}.${end}`,
					),
				);
		};
		return split(data, 4);
	},

	"Algorithmic Stock Trader I": (data) => trade(1, data),
	"Algorithmic Stock Trader II": (data) => trade(data.length, data),
	"Algorithmic Stock Trader III": (data) => trade(2, data),
	"Algorithmic Stock Trader IV": ([transactions, prices]) => trade(transactions, prices),

	"Minimum Path Sum in a Triangle": (data) =>
		data.reduceRight((below, row) =>
			row.map((value, x) => value + Math.min(below[x], below[x + 1])),
		)[0],

	"Unique Paths in a Grid I": ([rows, columns]) =>
		countPaths(Array.from({ length: rows }, () => Array<number>(columns).fill(0))),

	"Unique Paths in a Grid II": (data) => countPaths(data),

	"Shortest Path in a Grid": (data) => {
		const seen = data.map((row) => row.map((blocked) => blocked === 1));
		const queue: [number, number, string][] = [[0, 0, ""]];
		seen[0][0] = true;
		for (const [y, x, path] of queue) {
			if (y === data.length - 1 && x === data[0].length - 1) return path;
			const steps: [number, number, string][] = [
				[y - 1, x, "U"],
				[y + 1, x, "D"],
				[y, x - 1, "L"],
				[y, x + 1, "R"],
			];
			for (const [nextY, nextX, step] of steps) {
				if (seen[nextY]?.[nextX] !== false) continue;
				seen[nextY][nextX] = true;
				queue.push([nextY, nextX, path + step]);
			}
		}
		return "";
	},

	"Sanitize Parentheses in Expression": (data) => {
		let open = 0;
		let close = 0;
		for (const char of data) {
			if (char === "(") open++;
			else if (char === ")" && open > 0) open--;
			else if (char === ")") close++;
		}
		const result = new Set<string>();
		// open and close are the parentheses still to remove, depth the ones still to close.
		const walk = (i: number, text: string, depth: number, open: number, close: number) => {
			if (depth < 0 || open < 0 || close < 0) return;
			if (i === data.length) {
				if (depth === 0 && open === 0 && close === 0) result.add(text);
				return;
			}
			const char = data[i];
			if (char === "(") {
				walk(i + 1, text, depth, open - 1, close);
				walk(i + 1, text + char, depth + 1, open, close);
			} else if (char === ")") {
				walk(i + 1, text, depth, open, close - 1);
				walk(i + 1, text + char, depth - 1, open, close);
			} else {
				walk(i + 1, text + char, depth, open, close);
			}
		};
		walk(0, "", 0, open, close);
		return [...result];
	},

	"Find All Valid Math Expressions": ([digits, target]) => {
		const result: string[] = [];
		// last is the final summand, a multiplication has to take it back out of the sum.
		const walk = (i: number, text: string, sum: number, last: number) => {
			if (i === digits.length) {
				if (sum === target) result.push(text);
				return;
			}
			for (let end = i + 1; end <= digits.length; end++) {
				if (end > i + 1 && digits[i] === "0") break;
				const part = digits.slice(i, end);
				const value = Number(part);
				if (i === 0) {
					walk(end, part, value, value);
					continue;
				}
				walk(end, `${text}+${part}`, sum + value, value);
				walk(end, `${text}-${part}`, sum - value, -value);
				walk(end, `${text}*${part}`, sum - last + last * value, last * value);
			}
		};
		walk(0, "", 0, 0);
		return result;
	},

	"HammingCodes: Integer to Encoded Binary": (data) => {
		const digits = [...data.toString(2)].map(Number);
		const bits: number[] = [];
		while (digits.length > 0) {
			bits.push(isPowerOfTwo(bits.length) ? 0 : (digits.shift() ?? 0));
		}
		const syndrome = getSyndrome(bits);
		for (let i = 1; i < bits.length; i *= 2) bits[i] = syndrome & i ? 1 : 0;
		bits[0] = bits.reduce((parity, bit) => parity ^ bit, 0);
		return bits.join("");
	},

	"HammingCodes: Encoded Binary to Integer": (data) => {
		const bits = [...data].map(Number);
		const wrong = getSyndrome(bits);
		if (wrong > 0) bits[wrong] ^= 1;
		return parseInt(bits.filter((_, i) => !isPowerOfTwo(i)).join(""), 2);
	},

	"Proper 2-Coloring of a Graph": ([size, edges]) => {
		const colors: (0 | 1 | undefined)[] = Array(size).fill(undefined);
		for (let start = 0; start < size; start++) {
			if (colors[start] !== undefined) continue;
			colors[start] = 0;
			const queue = [start];
			for (const vertex of queue) {
				for (const edge of edges.filter((edge) => edge.includes(vertex))) {
					const neighbor = edge[0] === vertex ? edge[1] : edge[0];
					if (colors[neighbor] === colors[vertex]) return [];
					if (colors[neighbor] !== undefined) continue;
					colors[neighbor] = colors[vertex] === 0 ? 1 : 0;
					queue.push(neighbor);
				}
			}
		}
		return colors.map((color) => color ?? 0);
	},

	"Compression I: RLE Compression": (data) =>
		data.replace(/(.)\1{0,8}/g, (run, char) => `${run.length}${char}`),

	"Compression II: LZ Decompression": (data) => {
		let result = "";
		let literal = true;
		for (let i = 0; i < data.length; literal = !literal) {
			const length = Number(data[i++]);
			if (length === 0) continue;
			if (literal) {
				result += data.slice(i, i + length);
				i += length;
			} else {
				const distance = Number(data[i++]);
				for (let n = 0; n < length; n++) result += result[result.length - distance];
			}
		}
		return result;
	},

	"Compression III: LZ Compression": (data) => {
		// Shortest encodings of the text from each position on, by the type of the next chunk.
		const literal: string[] = [];
		const reference: string[] = [];
		literal[data.length] = "";
		reference[data.length] = "";
		for (let i = data.length - 1; i >= 0; i--) {
			const literals: string[] = [];
			for (let length = 1; length <= 9 && i + length <= data.length; length++) {
				literals.push(length + data.slice(i, i + length) + reference[i + length]);
			}
			const references: string[] = [];
			for (let distance = 1; distance <= 9 && distance <= i; distance++) {
				for (let length = 1; length <= 9 && i + length <= data.length; length++) {
					if (data[i + length - 1] !== data[i + length - 1 - distance]) break;
					references.push(`${length}${distance}${literal[i + length]}`);
				}
			}
			const bestLiteral = shortest(literals);
			reference[i] = shortest([...references, `0${bestLiteral}`]);
			literal[i] = shortest([bestLiteral, ...references.map((option) => `0${option}`)]);
		}
		return literal[0];
	},

	"Encryption I: Caesar Cipher": ([text, shift]) =>
		[...text].map((letter) => shiftLetter(letter, -shift)).join(""),

	"Encryption II: Vigen\u00e8re Cipher": ([text, key]) =>
		[...text]
			.map((letter, i) => shiftLetter(letter, key.charCodeAt(i % key.length) - 65))
			.join(""),

	"Square Root": (data) => {
		if (data < 2n) return data;
		let root = 1n << BigInt(Math.ceil(data.toString(2).length / 2));
		while (true) {
			const next = (root + data / root) / 2n;
			if (next >= root) break;
			root = next;
		}
		// root is rounded down, (root + 0.5)^2 is the limit for rounding up.
		return data - root * root > root ? root + 1n : root;
	},

	"Total Number of Primes": ([from, to]) => {
		const composite = new Uint8Array(to + 1);
		let count = 0;
		for (let i = 2; i <= to; i++) {
			if (composite[i]) continue;
			if (i >= from) count++;
			for (let multiple = i * i; multiple <= to; multiple += i) composite[multiple] = 1;
		}
		return count;
	},

	"Largest Rectangle in a Matrix": (data) => {
		let bestArea = 0;
		let best: [[number, number], [number, number]] = [
			[0, 0],
			[0, 0],
		];
		for (let top = 0; top < data.length; top++) {
			const free = data[0].map(() => true);
			for (let bottom = top; bottom < data.length; bottom++) {
				let left = 0;
				for (let right = 0; right < free.length; right++) {
					free[right] &&= data[bottom][right] === 0;
					if (!free[right]) left = right + 1;
					const area = (bottom - top + 1) * (right - left + 1);
					if (area <= bestArea) continue;
					bestArea = area;
					best = [
						[top, left],
						[bottom, right],
					];
				}
			}
		}
		return best;
	},
};

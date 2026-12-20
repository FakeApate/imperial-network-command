import { DarknetServerDetails } from "@ns";

const DEFAULT_PASSWORDS = ["admin", "password", "0000", "12345"];
const DOG_NAMES = ["fido", "spot", "rover", "max"];
const MAX_PERMUTED_LENGTH = 5;
const MAX_MASTERMIND_LENGTH = 6;
const MAX_FACTOR = 200;
const NOISE_READS = 5;
const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
const ALPHABETS: Partial<Record<DarknetServerDetails["passwordFormat"], string>> = {
	numeric: "0123456789",
	alphabetic: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ",
	alphanumeric: "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ",
};

/** Tries a password and returns the feedback from the server log, undefined without any. */
export type Ask = (password: string) => Promise<{ correct: boolean; data?: string }>;

function digits(text: string): string {
	return (text.match(/\d/g) ?? []).join("");
}

function fromBase(text: string, base: number): number {
	const [whole, fraction = ""] = text.split(".");
	let value = 0;
	for (const digit of whole) {
		value = value * base + parseInt(digit, 36);
	}
	let place = 1 / base;
	for (const digit of fraction) {
		value += parseInt(digit, 36) * place;
		place /= base;
	}
	return Math.round(value * 1e6) / 1e6;
}

function fromRoman(text: string): number {
	const values = [...text].map((digit) => ROMAN[digit]);
	return values.reduce(
		(sum, value, i) => sum + (value < (values[i + 1] ?? 0) ? -value : value),
		0,
	);
}

function permutations(text: string): string[] {
	if (text.length < 2) {
		return [text];
	}
	const all = [...text].flatMap((first, index) =>
		permutations(text.slice(0, index) + text.slice(index + 1)).map((rest) => first + rest),
	);
	return [...new Set(all)];
}

/** Compares like Mastermind: "<right place>,<wrong place>". */
function score(password: string, guess: string): string {
	let exact = 0;
	let common = 0;
	for (const symbol of new Set(password)) {
		common += Math.min(password.split(symbol).length, guess.split(symbol).length) - 1;
	}
	for (let i = 0; i < password.length; i++) {
		exact += password[i] === guess[i] ? 1 : 0;
	}
	return `${exact},${common - exact}`;
}

/** Returns the possible passwords if the hint gives them away, undefined for other models. */
export function listPasswords(details: DarknetServerDetails): string[] | undefined {
	const fits = (password: string) => password.length === details.passwordLength;
	switch (details.modelId) {
		case "ZeroLogon":
			return [""];
		case "FreshInstall_1.0":
			return DEFAULT_PASSWORDS.filter(fits);
		case "Laika4":
			return DOG_NAMES.filter(fits);
		case "CloudBlare(tm)":
			return [digits(details.data)];
		case "DeskMemo_3.1":
			return [digits(details.passwordHint)];
		case "OctantVoxel": {
			const [base, value] = details.data.split(",");
			return [String(fromBase(value, Number(base)))];
		}
		case "BellaCuore":
			return /^[IVXLCDM]+$/.test(details.data)
				? [String(fromRoman(details.data))]
				: undefined;
		case "Pr0verFl0":
			// The part that does not fit into the buffer overwrites the expected password.
			return ["1".repeat(2 * details.passwordLength)];
		case "PHP 5.4":
			return details.data.length <= MAX_PERMUTED_LENGTH
				? permutations(details.data)
				: undefined;
	}
	return undefined;
}

async function solveMastermind(
	details: DarknetServerDetails,
	ask: Ask,
): Promise<string | undefined> {
	const length = details.passwordLength;
	let left = Array.from({ length: 10 ** length }, (_, i) => String(i).padStart(length, "0"));
	let guess = "012345".slice(0, length);
	while (left.length > 0) {
		const answer = await ask(guess);
		if (answer.correct) {
			return guess;
		}
		if (!answer.data) {
			return undefined;
		}
		const tried = guess;
		left = left.filter((entry) => entry !== tried && score(entry, tried) === answer.data);
		guess = left[Math.floor(Math.random() * left.length)];
	}
	return undefined;
}

/** The clue says for every position whether the symbol is right. */
async function solvePositions(
	details: DarknetServerDetails,
	alphabet: string,
	ask: Ask,
): Promise<string | undefined> {
	const found: string[] = Array.from({ length: details.passwordLength }, () => "");
	for (const symbol of alphabet) {
		const guess = found.map((known) => known || symbol).join("");
		const answer = await ask(guess);
		if (answer.correct) {
			return guess;
		}
		if (!answer.data) {
			return undefined;
		}
		answer.data.split(",").forEach((mark, i) => {
			if (mark === "yes") {
				found[i] = guess[i];
			}
		});
	}
	return undefined;
}

/** The clue says whether the guess divides the password, so it is built from its factors. */
async function solveDivisors(ask: Ask): Promise<string | undefined> {
	let product = 1;
	for (let factor = 2; factor < MAX_FACTOR; ) {
		const guess = String(product * factor);
		const answer = await ask(guess);
		if (answer.correct) {
			return guess;
		}
		if (!answer.data) {
			return undefined;
		}
		if (answer.data === "true") {
			product *= factor;
		} else {
			do {
				factor++;
			} while (!isPrime(factor));
		}
	}
	return undefined;
}

function isPrime(value: number): boolean {
	for (let divisor = 2; divisor * divisor <= value; divisor++) {
		if (value % divisor === 0) {
			return false;
		}
	}
	return true;
}

/** The clue says "Higher" or "Lower". */
async function solveRange(
	details: DarknetServerDetails,
	ask: Ask,
): Promise<string | undefined> {
	let [low, high] = (details.passwordHint.match(/\d+/g) ?? []).map(Number);
	while (low <= high) {
		const guess = Math.floor((low + high) / 2);
		const answer = await ask(String(guess));
		if (answer.correct) {
			return String(guess);
		}
		if (answer.data === "Higher") {
			low = guess + 1;
		} else if (answer.data === "Lower") {
			high = guess - 1;
		} else {
			return undefined;
		}
	}
	return undefined;
}

/** The clue is noise that contains "<host>:<password>" somewhere. */
async function solveNoise(
	host: string,
	details: DarknetServerDetails,
	ask: Ask,
): Promise<string | undefined> {
	let guess = "1".repeat(details.passwordLength);
	for (let i = 0; i < NOISE_READS; i++) {
		const answer = await ask(guess);
		if (answer.correct) {
			return guess;
		}
		const start = answer.data?.indexOf(`${host}:`) ?? -1;
		if (answer.data && start >= 0) {
			const begin = start + host.length + 1;
			guess = answer.data.slice(begin, begin + details.passwordLength);
		}
	}
	return undefined;
}

/** Returns the solver for models that answer a wrong password with a clue in their log. */
export function findSolver(
	host: string,
	details: DarknetServerDetails,
): ((ask: Ask) => Promise<string | undefined>) | undefined {
	const alphabet = ALPHABETS[details.passwordFormat];
	switch (details.modelId) {
		case "DeepGreen":
			return alphabet === ALPHABETS.numeric && details.passwordLength <= MAX_MASTERMIND_LENGTH
				? (ask) => solveMastermind(details, ask)
				: undefined;
		case "NIL":
			return alphabet ? (ask) => solvePositions(details, alphabet, ask) : undefined;
		case "Factori-Os":
			return solveDivisors;
		case "AccountsManager_4.2":
			return (ask) => solveRange(details, ask);
		case "OpenWebAccessPoint":
			return (ask) => solveNoise(host, details, ask);
	}
	return undefined;
}

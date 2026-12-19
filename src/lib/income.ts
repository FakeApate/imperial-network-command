import { NS } from "@ns";

const FILE = "income.txt";
/** Time covered by one value of the history. */
export const BAR_MS = 5000;
/** Number of values in a full history. */
export const BAR_COUNT = 60;

interface History {
	/** Hacking income per second, oldest value first. */
	income: number[];
	/** Total hacking income at the last value. */
	earned: number;
	/** Time of the last value. */
	time: number;
}

function readHistory(ns: NS): History | null {
	try {
		const history = JSON.parse(ns.read(FILE) || "null");
		return Array.isArray(history?.income) ? history : null;
	} catch {
		return null;
	}
}

/** Returns the recorded hacking income per second, oldest value first. */
export function readIncome(ns: NS): number[] {
	return readHistory(ns)?.income ?? [];
}

/** Adds to the recorded income if enough time has passed. Call it regularly. */
export function recordIncome(ns: NS): void {
	const earned = ns.getMoneySources().sinceInstall.hacking;
	const time = Date.now();
	const last = readHistory(ns);
	// The total starts over when augmentations are installed.
	if (!last || earned < last.earned) {
		ns.write(FILE, JSON.stringify({ income: [], earned, time }), "w");
		return;
	}
	const elapsed = time - last.time;
	if (elapsed < BAR_MS) return;
	// After a pause the income is spread over the missed time.
	const bars = Math.min(BAR_COUNT, Math.floor(elapsed / BAR_MS));
	const perSecond = ((earned - last.earned) / elapsed) * 1000;
	const income = [...last.income, ...Array<number>(bars).fill(perSecond)].slice(-BAR_COUNT);
	ns.write(FILE, JSON.stringify({ income, earned, time }), "w");
}

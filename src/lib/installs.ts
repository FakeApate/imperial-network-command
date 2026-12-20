import { NS } from "@ns";

const FILE = "installs.txt";
/** Entering a BitNode also counts as a reset, with nearly the same time as the BitNode. */
const TOLERANCE_MS = 1000;

function readInstalls(ns: NS): number[] {
	try {
		const installs = JSON.parse(ns.read(FILE) || "[]");
		return Array.isArray(installs) ? installs : [];
	} catch {
		return [];
	}
}

/**
 * Remembers the latest installation of augmentations, because the game only knows that one.
 * Returns the times of all recorded installations, oldest first.
 */
export function recordInstalls(ns: NS): number[] {
	const { lastAugReset, lastNodeReset } = ns.getResetInfo();
	const installs = readInstalls(ns);
	// shortcut: misses a run in which the monitor never ran, record in manager.ts if that happens.
	const isNew = lastAugReset > (installs.at(-1) ?? 0);
	if (!isNew || lastAugReset - lastNodeReset < TOLERANCE_MS) return installs;
	installs.push(lastAugReset);
	ns.write(FILE, JSON.stringify(installs), "w");
	return installs;
}

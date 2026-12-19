import { NS } from "@ns";

/** Scripts to run on home with their threads. Sharing goes first, the manager fills the rest. */
const SCRIPTS: [string, number][] = [
	["claude.js", 1],
	["contracts.js", 1],
	["monitor.js", 1],
	["share.js", 64],
	["manager.js", 1],
];

/** Starts everything that is not running yet, for example after installing augmentations. */
export async function main(ns: NS): Promise<void> {
	for (const [script, threads] of SCRIPTS) {
		if (ns.isRunning(script, "home")) {
			ns.tprint(`${script} is already running`);
		} else if (ns.run(script, threads) === 0) {
			ns.tprint(`ERROR: Could not start ${script}, is there enough free RAM on home?`);
		} else {
			ns.tprint(`Started ${script}`);
		}
	}
}

import { NS } from "@ns";

/** Each step is its own script, so that only the RAM of the biggest one is needed at a time. */
const STEPS = ["upgrade", "factions", "augments", "work"].map(
	(step) => `lib/autopilot/${step}.js`,
);
const PAUSE_MS = 10_000;

/**
 * Plays the parts that need the Singularity functions: buys programs and home RAM, joins and
 * works for factions, and buys and installs augmentations.
 */
export async function main(ns: NS): Promise<void> {
	ns.disableLog("ALL");
	while (true) {
		for (const step of STEPS) {
			const pid = ns.run(step);
			if (pid === 0) ns.print(`ERROR: Could not start ${step}, is there enough free RAM?`);
			while (ns.isRunning(pid)) await ns.sleep(200);
		}
		await ns.sleep(PAUSE_MS);
	}
}

import { NS } from "@ns";

/** The manager goes last because it fills all free RAM. */
const SCRIPTS = ["claude.js", "contracts.js", "monitor.js", "manager.js"];

/** Starts everything that is not running yet, for example after installing augmentations. */
export async function main(ns: NS): Promise<void> {
	for (const script of SCRIPTS) {
		if (ns.isRunning(script, "home")) {
			ns.tprint(`${script} is already running`);
		} else if (ns.run(script) === 0) {
			ns.tprint(`ERROR: Could not start ${script}, is there enough free RAM on home?`);
		} else {
			ns.tprint(`Started ${script}`);
		}
	}
}

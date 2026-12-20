import { NS } from "@ns";

/** The manager goes last because it fills all free RAM. */
const SCRIPTS = [
	"remote.js",
	"contracts.js",
	"monitor.js",
	"autopilot.js",
	"stocks.js",
	"go.js",
	"manager.js",
];

/** Scripts can use the Singularity functions in BitNode 4 and with its Source-File. */
function hasSingularity(ns: NS): boolean {
	const { currentNode, ownedSF } = ns.getResetInfo();
	return currentNode === 4 || ownedSF.has(4);
}

/** Starts everything that is not running yet, for example after installing augmentations. */
export async function main(ns: NS): Promise<void> {
	for (const script of SCRIPTS) {
		if (script === "autopilot.js" && !hasSingularity(ns)) continue;
		if (ns.isRunning(script, "home")) {
			ns.tprint(`${script} is already running`);
		} else if (ns.run(script) === 0) {
			ns.tprint(`ERROR: Could not start ${script}, is there enough free RAM on home?`);
		} else {
			ns.tprint(`Started ${script}`);
		}
	}
}

import { NS, ProgramName } from "@ns";
import { readAutopilot, report } from "lib/autopilot/state";

/** It opens the darknet. */
const BROWSER = "DarkscapeNavigator.exe";
/** Programs to buy in this order, with the money we need to have before buying them. */
const PROGRAMS: [ProgramName, number][] = [
	["BruteSSH.exe", 1e6],
	["FTPCrack.exe", 3e6],
	["relaySMTP.exe", 10e6],
	["HTTPWorm.exe", 50e6],
	[BROWSER, 200e6],
	["SQLInject.exe", 300e6],
];
/** Largest part of the money that an upgrade of home may cost. */
const HOME_BUDGET = 0.5;

/** Buys the TOR router, the port openers and more RAM and cores for home. */
export async function main(ns: NS): Promise<void> {
	// The money is needed for the augmentations.
	if (readAutopilot(ns).sell) return;
	const { singularity } = ns;
	const getMoney = () => ns.getServerMoneyAvailable("home");
	if (singularity.purchaseTor()) {
		for (const [program, money] of PROGRAMS) {
			if (ns.fileExists(program, "home") || getMoney() < money) continue;
			if (singularity.purchaseProgram(program)) report(ns, `Bought ${program}`);
		}
	}
	if (ns.fileExists(BROWSER, "home") && !ns.isRunning("darknet.js", "home")) {
		if (ns.run("darknet.js") > 0) report(ns, "Started the darknet crawler");
	}
	while (
		singularity.getUpgradeHomeRamCost() < getMoney() * HOME_BUDGET &&
		singularity.upgradeHomeRam()
	) {
		report(ns, "Upgraded the RAM of home");
	}
	while (
		singularity.getUpgradeHomeCoresCost() < getMoney() * HOME_BUDGET &&
		singularity.upgradeHomeCores()
	) {
		report(ns, "Upgraded the cores of home");
	}
}

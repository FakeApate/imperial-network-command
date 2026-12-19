import { NS } from "@ns";

/** Largest share of the money that a single purchase may cost. */
const BUDGET = 0.1;
const MIN_RAM = 8;

/** Buys the next cloud server, or doubles the RAM of the smallest one, if it fits the budget. */
export function expandCloud(ns: NS): void {
	const budget = ns.getServerMoneyAvailable("home") * BUDGET;
	const names = ns.cloud.getServerNames();
	if (names.length < ns.cloud.getServerLimit()) {
		let ram = ns.cloud.getRamLimit();
		while (ram >= MIN_RAM && ns.cloud.getServerCost(ram) > budget) ram /= 2;
		if (ram < MIN_RAM) return;
		const name = ns.cloud.purchaseServer(`pserv-${names.length}`, ram);
		ns.print(name ? `Bought ${name}, ${ns.format.ram(ram)}` : "ERROR: Could not buy a server");
		return;
	}
	const smallest = names.reduce((a, b) =>
		ns.getServerMaxRam(b) < ns.getServerMaxRam(a) ? b : a,
	);
	const ram = ns.getServerMaxRam(smallest) * 2;
	if (ram > ns.cloud.getRamLimit()) return;
	if (ns.cloud.getServerUpgradeCost(smallest, ram) > budget) return;
	const upgraded = ns.cloud.upgradeServer(smallest, ram);
	ns.print(
		upgraded
			? `Upgraded ${smallest} to ${ns.format.ram(ram)}`
			: `ERROR: Could not upgrade ${smallest}`,
	);
}

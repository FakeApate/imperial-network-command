import { NS } from "@ns";

/**
 * Worker started by deploy.js with the arguments target, minimum security and maximum money.
 * The two limits are passed in to save 0.2 GB per thread.
 */
export async function main(ns: NS): Promise<void> {
	const [target, minSecurity, maxMoney] = ns.args as [string, number, number];
	while (true) {
		// Waiting for the exact limits would waste most cycles on tiny corrections.
		if (ns.getServerSecurityLevel(target) > minSecurity + 0.5) {
			await ns.weaken(target);
		} else if (ns.getServerMoneyAvailable(target) < maxMoney * 0.75) {
			await ns.grow(target);
		} else {
			await ns.hack(target);
		}
	}
}

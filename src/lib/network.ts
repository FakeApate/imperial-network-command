import { NS } from "@ns";

/** Lists every server reachable from home, without home itself. */
export function findServers(ns: NS, host = "home", parent?: string): string[] {
	return ns
		.scan(host)
		.filter((neighbor) => neighbor !== parent)
		.flatMap((neighbor) => [neighbor, ...findServers(ns, neighbor, host)]);
}

/** Opens all possible ports, runs NUKE and returns whether we have root access. */
export function gainRoot(ns: NS, host: string): boolean {
	if (ns.hasRootAccess(host)) return true;
	for (const open of [ns.brutessh, ns.ftpcrack, ns.relaysmtp, ns.httpworm, ns.sqlinject, ns.nuke]) {
		try {
			open(host);
		} catch {
			// The program is missing or too few ports are open, the check below decides.
		}
	}
	return ns.hasRootAccess(host);
}

/** Returns the servers from home to the given one, without home itself. */
export function findPath(ns: NS, host: string, from = "home", parent?: string): string[] | null {
	for (const neighbor of ns.scan(from).filter((neighbor) => neighbor !== parent)) {
		const rest = neighbor === host ? [] : findPath(ns, host, neighbor, from);
		if (rest) return [neighbor, ...rest];
	}
	return null;
}

/** Returns whether hacking the server would pay off at a sufficient hacking level. */
export function isProfitable(ns: NS, host: string): boolean {
	return ns.getServerMaxMoney(host) > 0 && ns.getServerGrowth(host) >= 10;
}

/** Returns whether hacking the server pays off and our hacking level is high enough for it. */
export function isTarget(ns: NS, host: string): boolean {
	return (
		isProfitable(ns, host) && ns.getServerRequiredHackingLevel(host) <= ns.getHackingLevel()
	);
}

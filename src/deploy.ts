import { AutocompleteData, NS } from "@ns";

const WORKER = "hack.js";

function findServers(ns: NS, host = "home", parent?: string): string[] {
	return ns
		.scan(host)
		.filter((neighbor) => neighbor !== parent)
		.flatMap((neighbor) => [neighbor, ...findServers(ns, neighbor, host)]);
}

function gainRoot(ns: NS, host: string): boolean {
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

/**
 * Gains root on every server it can and fills them with workers hacking the target.
 * Replaces all scripts running on those servers, home is left alone.
 */
export async function main(ns: NS): Promise<void> {
	const target = ns.args[0];
	if (typeof target !== "string") {
		ns.tprint("Usage: run deploy.js <target>");
		return;
	}

	const rooted = findServers(ns).filter((host) => gainRoot(ns, host));
	if (!rooted.includes(target)) {
		ns.tprint(`ERROR: No root access on ${target}.`);
		return;
	}

	const minSecurity = ns.getServerMinSecurityLevel(target);
	const maxMoney = ns.getServerMaxMoney(target);
	const ram = ns.getScriptRam(WORKER);
	let total = 0;
	for (const host of rooted) {
		ns.killall(host);
		const threads = Math.floor(ns.getServerMaxRam(host) / ram);
		if (threads === 0) continue;
		if (
			!ns.scp(WORKER, host) ||
			ns.exec(WORKER, host, threads, target, minSecurity, maxMoney) === 0
		) {
			ns.tprint(`ERROR: Could not start ${WORKER} on ${host}.`);
			continue;
		}
		total += threads;
	}
	ns.tprint(`Root on ${rooted.length} servers, ${total} threads hacking ${target}.`);
}

/** Completes the target server. */
export function autocomplete(data: AutocompleteData): string[] {
	return data.servers;
}

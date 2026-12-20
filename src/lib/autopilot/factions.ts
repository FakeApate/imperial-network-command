import { NS } from "@ns";
import { report } from "lib/autopilot/state";
import { findPath } from "lib/network";

/** A backdoor on these servers brings an invitation from a hacking faction. */
const SERVERS = ["CSEC", "avmnite-02h", "I.I.I.I", "run4theh111z"];
const CITY_FACTIONS = ["Sector-12", "Aevum"];

async function openBackdoor(ns: NS, host: string): Promise<void> {
	const { backdoorInstalled, hasAdminRights, requiredHackingSkill } = ns.getServer(host);
	if (backdoorInstalled || !hasAdminRights) return;
	if ((requiredHackingSkill ?? Infinity) > ns.getHackingLevel()) return;
	const path = findPath(ns, host);
	if (!path) return;
	const { singularity } = ns;
	singularity.connect("home");
	if (path.every((server) => singularity.connect(server))) {
		await singularity.installBackdoor();
		report(ns, `Installed a backdoor on ${host}`);
	}
	singularity.connect("home");
}

/** Installs the backdoors that the hacking factions want and accepts invitations. */
export async function main(ns: NS): Promise<void> {
	for (const host of SERVERS) await openBackdoor(ns, host);
	for (const faction of ns.singularity.checkFactionInvitations()) {
		// Other city factions would exclude these two, which tolerate each other.
		const isAllowed =
			CITY_FACTIONS.includes(faction) ||
			ns.singularity.getFactionEnemies(faction).length === 0;
		if (!isAllowed) continue;
		if (ns.singularity.joinFaction(faction)) report(ns, `Joined ${faction}`);
	}
}

import { NS } from "@ns";

/** Frees the RAM that the owner of this darknet server blocks. */
export async function main(ns: NS): Promise<void> {
	while (ns.dnet.getBlockedRam() > 0) {
		const result = await ns.dnet.memoryReallocation();
		if (!result.success) {
			return;
		}
	}
}

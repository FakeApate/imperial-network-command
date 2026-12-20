import { NS } from "@ns";
import { sendRecord } from "lib/darknet/state";

/** Pushes the server given as argument away, so that it lands in another part of the darknet. */
export async function main(ns: NS): Promise<void> {
	const host = String(ns.args[0]);
	const before = ns.dnet.getDepth(host);
	while (true) {
		const result = await ns.dnet.induceServerMigration(host);
		if (!result.success || result.progress >= 1) {
			const after = ns.dnet.getDepth(host);
			const text = `Moved from depth ${before} to ${after}: ${result.message}`;
			sendRecord(ns, { kind: "event", host, name: "", text });
			return;
		}
	}
}

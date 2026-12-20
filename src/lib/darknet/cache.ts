import { NS } from "@ns";
import { sendRecord } from "lib/darknet/state";

/** Opens cache files, which costs karma. The arguments are the server and the names. */
export async function main(ns: NS): Promise<void> {
	const [host, ...files] = ns.args as string[];
	for (const file of files) {
		const { message } = ns.dnet.openCache(file, true);
		sendRecord(ns, { kind: "event", host, name: "", text: `${file}: ${message}` });
	}
}

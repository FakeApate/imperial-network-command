import { NS } from "@ns";

const BRIDGE_URL = "http://127.0.0.1:12526";
const SCRIPT = "tmp/remote.js";

/** Runs the scripts sent by `build/ns.js`, which is only listening during a call. */
export async function main(ns: NS) {
	ns.disableLog("ALL");
	while (true) {
		// A failed request is the normal idle state: no call is waiting.
		const script = await fetch(BRIDGE_URL).then(
			(response) => response.text(),
			() => "",
		);
		if (script) {
			ns.write(SCRIPT, script, "w");
			if (ns.run(SCRIPT, { temporary: true }) === 0) {
				const ram = ns.getScriptRam(SCRIPT);
				const error = ram
					? `Not enough free RAM, the script needs ${ram} GB.`
					: "The script does not compile.";
				await fetch(BRIDGE_URL, { method: "POST", body: JSON.stringify({ error }) });
			}
		}
		await ns.sleep(500);
	}
}

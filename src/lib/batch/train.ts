import { NS } from "@ns";

/** Started by manager.js, weakens the given server for the hacking experience until it is killed. */
export async function main(ns: NS): Promise<void> {
	while (true) await ns.weaken(String(ns.args[0]));
}

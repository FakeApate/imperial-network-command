import { NS } from "@ns";

/** One-shot worker started by manager.js with the arguments target and begin time. */
export async function main(ns: NS): Promise<void> {
	const [target, begin] = ns.args as [string, number];
	await ns.weaken(target, { additionalMsec: Math.max(0, begin - Date.now()) });
}

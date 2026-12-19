import { NS } from "@ns";

/** One-shot worker started by manager.js with the arguments target and delay in milliseconds. */
export async function main(ns: NS): Promise<void> {
	const [target, additionalMsec] = ns.args as [string, number];
	await ns.weaken(target, { additionalMsec });
}

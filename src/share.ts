import { NS } from "@ns";

/** Boosts the reputation gain of faction work for as long as it runs. */
export async function main(ns: NS): Promise<void> {
	while (true) {
		await ns.share();
	}
}

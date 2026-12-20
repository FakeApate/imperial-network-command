import { NS } from "@ns";

const ATTEMPTS = 10;

/** Trains charisma, then ends so that the crawler can use the RAM for something else. */
export async function main(ns: NS): Promise<void> {
	for (let i = 0; i < ATTEMPTS; i++) {
		await ns.dnet.phishingAttack();
	}
}

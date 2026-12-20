import { NS } from "@ns";

const ATTEMPTS = 10;

/** Makes the price of a stock change more, then ends so that the crawler can use the RAM. */
export async function main(ns: NS): Promise<void> {
	const symbol = String(ns.args[0]);
	for (let i = 0; i < ATTEMPTS; i++) {
		await ns.dnet.promoteStock(symbol);
	}
}

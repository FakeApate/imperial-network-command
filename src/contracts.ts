import { NS } from "@ns";
import { solvers } from "lib/contracts";
import { findServers } from "lib/network";

/** Practice contracts per type in test mode. */
const TEST_ROUNDS = 5;

/** Types whose solver was wrong once. They are left alone to save the remaining tries. */
const broken = new Set<string>();

function solveAll(ns: NS, hosts: string[]): void {
	for (const host of hosts) {
		for (const file of ns.ls(host, ".cct")) {
			const contract = ns.codingcontract.getContract(file, host);
			if (broken.has(contract.type)) continue;
			const solve = solvers[contract.type] as (data: unknown) => never;
			const started = performance.now();
			const reward = contract.submit(solve(contract.data));
			const time = Math.round(performance.now() - started);
			if (reward) {
				const message = `${contract.type} on ${host}, ${time} ms: ${reward}`;
				ns.tprint(message);
				ns.print(message);
			} else {
				broken.add(contract.type);
				ns.tprint(`ERROR: Wrong answer for ${contract.type} on ${host} (${file})`);
			}
		}
	}
}

/**
 * Solves all coding contracts in the network every minute.
 * With the argument "test" it solves practice contracts of every type once instead.
 */
export async function main(ns: NS): Promise<void> {
	ns.disableLog("ALL");
	if (ns.args[0] === "test") {
		for (const type of ns.codingcontract.getContractTypes()) {
			for (let i = 0; i < TEST_ROUNDS; i++) ns.codingcontract.createDummyContract(type, "home");
		}
		solveAll(ns, ["home"]);
		ns.tprint(`Test finished, ${broken.size} types failed: ${[...broken].join(", ")}`);
		return;
	}
	while (true) {
		solveAll(ns, ["home", ...findServers(ns)]);
		await ns.sleep(60_000);
	}
}

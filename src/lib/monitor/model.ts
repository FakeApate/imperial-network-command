import { NS } from "@ns";
import { readIncome } from "lib/income";
import { findServers, isTarget } from "lib/network";
import { readSettings, Settings } from "lib/settings";

const SCRIPTS = {
	Hack: "lib/batch/hack.js",
	Grow: "lib/batch/grow.js",
	Weaken: "lib/batch/weaken.js",
	Share: "share.js",
};

/** Kind of script that the manager runs on the servers. */
export type Worker = keyof typeof SCRIPTS;
/** All kinds of workers in display order. */
export const WORKERS = Object.keys(SCRIPTS) as Worker[];

type Threads = Record<Worker, number>;

/** A server that the manager attacks, also between two rounds without threads. */
export interface Target {
	host: string;
	money: number;
	maxMoney: number;
	/** Security above the minimum. */
	extraSecurity: number;
	threads: Threads;
}

/** Everything the monitor shows at one moment. */
export interface Snapshot {
	money: number;
	/** Hacking income per second, oldest value first. */
	income: number[];
	hackingLevel: number;
	rootedServers: number;
	allServers: number;
	/** Reputation gain multiplier from sharing. */
	sharePower: number;
	/** Used RAM per kind of worker in GB. */
	ram: Record<Worker | "Other", number>;
	maxRam: number;
	targets: Target[];
	/** Latest messages of the contract solver, or null if it is not running. */
	contracts: string[] | null;
	settings: Settings;
}

/** Adds up all values. */
export function sum(values: number[]): number {
	return values.reduce((total, value) => total + value, 0);
}

function noThreads(): Threads {
	return { Hack: 0, Grow: 0, Weaken: 0, Share: 0 };
}

/** Adds up the worker threads of all servers, in total and per target. */
function countWorkers(ns: NS, hosts: string[]): { total: Threads; targets: Map<string, Threads> } {
	const total = noThreads();
	const targets = new Map<string, Threads>();
	for (const { filename, threads, args } of hosts.flatMap((host) => ns.ps(host))) {
		const worker = WORKERS.find((name) => SCRIPTS[name] === filename);
		if (!worker) continue;
		total[worker] += threads;
		if (worker === "Share") continue;
		const target = String(args[0]);
		const counts = targets.get(target) ?? noThreads();
		counts[worker] += threads;
		targets.set(target, counts);
	}
	return { total, targets };
}

/** Collects the current state of the game. */
export function takeSnapshot(ns: NS): Snapshot {
	const hosts = ["home", ...findServers(ns)];
	const rooted = hosts.filter((host) => ns.hasRootAccess(host));
	const { total, targets } = countWorkers(ns, rooted);
	const getRam = (worker: Worker) => total[worker] * ns.getScriptRam(SCRIPTS[worker]);
	const ram = {
		Hack: getRam("Hack"),
		Grow: getRam("Grow"),
		Weaken: getRam("Weaken"),
		Share: getRam("Share"),
	};
	const usedRam = sum(rooted.map((host) => ns.getServerUsedRam(host)));
	return {
		money: ns.getServerMoneyAvailable("home"),
		income: readIncome(ns),
		hackingLevel: ns.getHackingLevel(),
		rootedServers: rooted.length,
		allServers: hosts.length,
		sharePower: ns.getSharePower(),
		ram: { ...ram, Other: Math.max(0, usedRam - sum(Object.values(ram))) },
		maxRam: sum(rooted.map((host) => ns.getServerMaxRam(host))),
		targets: rooted
			.filter((host) => isTarget(ns, host))
			.map((host) => ({
				host,
				money: ns.getServerMoneyAvailable(host),
				maxMoney: ns.getServerMaxMoney(host),
				extraSecurity: ns.getServerSecurityLevel(host) - ns.getServerMinSecurityLevel(host),
				threads: targets.get(host) ?? noThreads(),
			}))
			.sort((a, b) => b.maxMoney - a.maxMoney),
		contracts: ns.isRunning("contracts.js", "home")
			? ns.getScriptLogs("contracts.js", "home").slice(-3)
			: null,
		settings: readSettings(ns),
	};
}

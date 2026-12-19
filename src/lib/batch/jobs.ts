import { NS } from "@ns";

const HACK = "lib/batch/hack.js";
const GROW = "lib/batch/grow.js";
const WEAKEN = "lib/batch/weaken.js";
/** Scripts that run on the servers. */
export const JOB_SCRIPTS = [HACK, GROW, WEAKEN];

/** RAM per thread of the biggest script, used for all of them. */
const THREAD_RAM = 1.75;
/** RAM in GB that is kept free on home. */
export const HOME_RESERVE = 100;
/** Time between two jobs landing on the same target. */
export const SPACING_MS = 200;
/** Time between two batches landing on the same target. */
export const BATCH_MS = 4 * SPACING_MS;
/** Time for the scripts to start before their job has to begin. */
const START_MS = 100;

// Security changes per thread.
const HACK_SECURITY = 0.002;
const GROW_SECURITY = 0.004;
const WEAKEN_SECURITY = 0.05;

/** The hacking level rises until a batch lands, so its hack steals more than planned. */
const STEAL_MARGIN = 1.1;
const MAX_STOLEN = 0.95;

interface Job {
	script: string;
	threads: number;
	/** Time at which the hack, grow or weaken has to begin. */
	begin: number;
}

/** Free threads per host. */
export type Pool = Map<string, number>;

/** Counts the free threads on the hosts. */
export function getPool(ns: NS, hosts: string[]): Pool {
	return new Map(
		hosts.map((host) => {
			const free = ns.getServerMaxRam(host) - ns.getServerUsedRam(host);
			const usable = free - (host === "home" ? HOME_RESERVE : 0);
			return [host, Math.max(0, Math.floor(usable / THREAD_RAM))];
		}),
	);
}

function countThreads(pool: Pool): number {
	return [...pool.values()].reduce((sum, threads) => sum + threads, 0);
}

/** Starts the jobs, each on one host if possible. Returns false if they do not all fit. */
function start(ns: NS, pool: Pool, target: string, jobs: Job[]): boolean {
	if (jobs.reduce((sum, job) => sum + job.threads, 0) > countThreads(pool)) return false;
	for (const { script, threads, begin } of jobs) {
		const single = [...pool].find(([, free]) => free >= threads);
		let left = threads;
		for (const [host, free] of single ? [single] : pool) {
			const used = Math.min(left, free);
			if (used === 0) continue;
			if (ns.exec(script, host, used, target, begin) === 0) {
				ns.print(`ERROR: Could not start ${script} on ${host}`);
			}
			pool.set(host, free - used);
			left -= used;
		}
	}
	return true;
}

/**
 * Lowers the security to the minimum and raises the money to the maximum, as far as RAM allows.
 * Returns the time of the last landing, or null if nothing was started.
 */
export function prepare(ns: NS, pool: Pool, target: string): number | null {
	const security = ns.getServerSecurityLevel(target) - ns.getServerMinSecurityLevel(target);
	const multiplier = ns.getServerMaxMoney(target) / Math.max(1, ns.getServerMoneyAvailable(target));
	const available = countThreads(pool);
	const weaken = Math.min(available, Math.ceil(security / WEAKEN_SECURITY));
	const counter = GROW_SECURITY / WEAKEN_SECURITY;
	const grow = Math.min(
		Math.ceil(ns.growthAnalyze(target, Math.max(1, multiplier))),
		Math.max(0, Math.floor((available - weaken - 1) / (1 + counter))),
	);
	const weakenTime = ns.getWeakenTime(target);
	const landing = Date.now() + START_MS + weakenTime;
	const jobs = [
		{ script: WEAKEN, threads: weaken, begin: landing - weakenTime },
		{ script: GROW, threads: grow, begin: landing + SPACING_MS - ns.getGrowTime(target) },
		{
			script: WEAKEN,
			threads: Math.ceil(grow * counter),
			begin: landing + 2 * SPACING_MS - weakenTime,
		},
	].filter((job) => job.threads > 0);
	if (jobs.length === 0 || !start(ns, pool, target, jobs)) return null;
	return landing + 2 * SPACING_MS;
}

/** Returns the earliest time at which a batch started now can land. */
export function getEarliestLanding(ns: NS, target: string): number {
	return Date.now() + START_MS + ns.getWeakenTime(target);
}

/**
 * Starts a batch whose hack, weaken, grow and weaken land one after the other from the given time.
 * The security must be at its minimum. Returns false if the RAM does not suffice.
 */
export function startBatch(
	ns: NS,
	pool: Pool,
	target: string,
	steal: number,
	landing: number,
): boolean {
	const perThread = ns.hackAnalyze(target);
	const hack = Math.max(1, Math.floor(steal / perThread));
	const stolen = Math.min(MAX_STOLEN, hack * perThread * STEAL_MARGIN);
	const grow = Math.ceil(ns.growthAnalyze(target, 1 / (1 - stolen)));
	const weakenTime = ns.getWeakenTime(target);
	return start(ns, pool, target, [
		{ script: HACK, threads: hack, begin: landing - ns.getHackTime(target) },
		{
			script: WEAKEN,
			threads: Math.ceil((hack * HACK_SECURITY) / WEAKEN_SECURITY),
			begin: landing + SPACING_MS - weakenTime,
		},
		{ script: GROW, threads: grow, begin: landing + 2 * SPACING_MS - ns.getGrowTime(target) },
		{
			script: WEAKEN,
			threads: Math.ceil((grow * GROW_SECURITY) / WEAKEN_SECURITY),
			begin: landing + 3 * SPACING_MS - weakenTime,
		},
	]);
}

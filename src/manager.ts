import { NS } from "@ns";
import { expandCloud } from "lib/cloud";
import { recordIncome } from "lib/income";
import { findServers, gainRoot } from "lib/network";
import { readSettings } from "lib/settings";

const HACK = "lib/batch/hack.js";
const GROW = "lib/batch/grow.js";
const WEAKEN = "lib/batch/weaken.js";
const SHARE = "share.js";

/** RAM per thread of the biggest worker, used for all of them. */
const THREAD_RAM = 1.75;
const HOME_RESERVE = 100;
/** Port with the end time per busy target. A game restart empties it and restarts all jobs. */
const BUSY_PORT = 1;
/** Time between two jobs landing on the same target. */
const SPACING_MS = 200;
const MAX_BATCHES = 50;
const SHARE_RAM = 4;
/** More threads hardly raise the reputation gain. */
const MAX_SHARE_THREADS = 1024;
/** Part of all RAM that may be shared. */
const MAX_SHARE_PART = 0.1;

// Security changes per thread.
const HACK_SECURITY = 0.002;
const GROW_SECURITY = 0.004;
const WEAKEN_SECURITY = 0.05;

interface Job {
	script: string;
	threads: number;
	delay: number;
}

/** Free worker threads per host. */
type Pool = Map<string, number>;

function getPool(ns: NS, hosts: string[]): Pool {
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

/** Starts the jobs, spread over as many hosts as needed. Returns false if they do not all fit. */
function start(ns: NS, pool: Pool, target: string, jobs: Job[]): boolean {
	if (jobs.reduce((sum, job) => sum + job.threads, 0) > countThreads(pool)) return false;
	for (const { script, threads, delay } of jobs) {
		let left = threads;
		for (const [host, free] of pool) {
			const used = Math.min(left, free);
			if (used === 0) continue;
			if (ns.exec(script, host, used, target, delay) === 0) {
				ns.print(`ERROR: Could not start ${script} on ${host}`);
			}
			pool.set(host, free - used);
			left -= used;
		}
	}
	return true;
}

/** Lowers the security to the minimum and raises the money to the maximum, as far as RAM allows. */
function prepare(ns: NS, pool: Pool, target: string): boolean {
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
	const jobs = [
		{ script: WEAKEN, threads: weaken, delay: 0 },
		{ script: GROW, threads: grow, delay: weakenTime - ns.getGrowTime(target) + SPACING_MS },
		{ script: WEAKEN, threads: Math.ceil(grow * counter), delay: 2 * SPACING_MS },
	].filter((job) => job.threads > 0);
	return jobs.length > 0 && start(ns, pool, target, jobs);
}

/** Starts as many hack, weaken, grow, weaken batches as fit and returns their number. */
function hackInBatches(ns: NS, pool: Pool, target: string, steal: number): number {
	const hack = Math.max(1, Math.floor(steal / ns.hackAnalyze(target)));
	const stolen = Math.min(0.9, hack * ns.hackAnalyze(target));
	// The margin covers hacks that steal more because the hacking level rose in the meantime.
	const grow = Math.ceil(ns.growthAnalyze(target, 1 / (1 - stolen)) * 1.1);
	const weakenTime = ns.getWeakenTime(target);
	let batches = 0;
	while (batches < MAX_BATCHES) {
		const offset = batches * 4 * SPACING_MS;
		const jobs = [
			{ script: HACK, threads: hack, delay: offset + weakenTime - ns.getHackTime(target) },
			{
				script: WEAKEN,
				threads: Math.ceil((hack * HACK_SECURITY) / WEAKEN_SECURITY),
				delay: offset + SPACING_MS,
			},
			{
				script: GROW,
				threads: grow,
				delay: offset + weakenTime - ns.getGrowTime(target) + 2 * SPACING_MS,
			},
			{
				script: WEAKEN,
				threads: Math.ceil((grow * GROW_SECURITY) / WEAKEN_SECURITY),
				delay: offset + 3 * SPACING_MS,
			},
		];
		if (!start(ns, pool, target, jobs)) break;
		batches++;
	}
	return batches;
}

/** Starts sharing on a host with enough free RAM, or stops it everywhere. */
function updateSharing(ns: NS, hosts: string[], share: boolean): void {
	if (!share) {
		for (const host of hosts) ns.scriptKill(SHARE, host);
		return;
	}
	const totalRam = hosts.reduce((sum, host) => sum + ns.getServerMaxRam(host), 0);
	const wanted = Math.min(
		MAX_SHARE_THREADS,
		Math.floor((totalRam * MAX_SHARE_PART) / SHARE_RAM),
	);
	const running = hosts
		.flatMap((host) => ns.ps(host))
		.filter((process) => process.filename === SHARE)
		.reduce((sum, process) => sum + process.threads, 0);
	// Small gaps are not worth another process.
	if (running > wanted / 2) return;
	const missing = wanted - running;
	const host = hosts.find((host) => {
		const reserve = host === "home" ? HOME_RESERVE : 0;
		const free = ns.getServerMaxRam(host) - ns.getServerUsedRam(host) - reserve;
		return free >= missing * SHARE_RAM;
	});
	if (!host || missing === 0) return;
	const pid = ns.exec(SHARE, host, missing);
	ns.print(pid ? `Sharing ${missing} threads on ${host}` : `ERROR: Could not share on ${host}`);
}

/**
 * Takes over the busy targets of an earlier manager, so that its jobs can finish.
 * Without that list the jobs are stopped, they would land in the middle of the new batches.
 */
function takeOver(ns: NS): Map<string, number> {
	const hosts = ["home", ...findServers(ns)];
	const saved = ns.peek(BUSY_PORT);
	if (saved === "NULL PORT DATA") {
		for (const host of hosts) {
			for (const script of [HACK, GROW, WEAKEN]) ns.scriptKill(script, host);
		}
		return new Map();
	}
	const worked = new Set(
		hosts
			.flatMap((host) => ns.ps(host))
			.filter((process) => [HACK, GROW, WEAKEN].includes(process.filename))
			.map((process) => String(process.args[0])),
	);
	const busy: [string, number][] = JSON.parse(saved);
	return new Map(busy.filter(([target]) => worked.has(target)));
}

/** Rates a target by the money it could pay per second. */
function rate(ns: NS, target: string): number {
	return (
		(ns.getServerMaxMoney(target) * ns.hackAnalyzeChance(target)) / ns.getWeakenTime(target)
	);
}

/**
 * Uses all rooted servers, cloud servers and home to hack the best targets in batches.
 * Spends part of the money on more cloud servers.
 * All jobs of a round start together, so a rising hacking level cannot change their order.
 */
export async function main(ns: NS): Promise<void> {
	ns.disableLog("ALL");
	const ready = new Set(["home"]);
	const busyUntil = takeOver(ns);
	while (true) {
		recordIncome(ns);
		expandCloud(ns);
		const rooted = findServers(ns).filter((host) => gainRoot(ns, host));
		for (const host of rooted.filter((host) => !ready.has(host))) {
			ns.scriptKill("hack.js", host);
			if (ns.scp([HACK, GROW, WEAKEN, SHARE], host, "home")) ready.add(host);
		}
		const { steal, share } = readSettings(ns);
		updateSharing(ns, [...ready], share);
		const pool = getPool(ns, [...ready]);

		const targets = rooted
			.filter(
				(host) =>
					ns.getServerMaxMoney(host) > 0 &&
					ns.getServerGrowth(host) >= 10 &&
					ns.getServerRequiredHackingLevel(host) <= ns.getHackingLevel(),
			)
			.sort((a, b) => rate(ns, b) - rate(ns, a));
		for (const target of targets) {
			if ((busyUntil.get(target) ?? 0) > Date.now()) continue;
			const weakenTime = ns.getWeakenTime(target);
			const security = ns.getServerSecurityLevel(target) - ns.getServerMinSecurityLevel(target);
			const money = ns.getServerMoneyAvailable(target) / ns.getServerMaxMoney(target);
			let batches = 0;
			if (security > 0.5 || money < 0.9) {
				if (!prepare(ns, pool, target)) continue;
			} else {
				batches = hackInBatches(ns, pool, target, steal);
				if (batches === 0) continue;
			}
			const duration = weakenTime + Math.max(1, batches) * 4 * SPACING_MS + 500;
			busyUntil.set(target, Date.now() + duration);
			ns.print(
				`${target}: ${batches ? `${batches} batches` : "preparing"}, ` +
					`${ns.format.time(duration)}, ${countThreads(pool)} threads left`,
			);
		}
		ns.clearPort(BUSY_PORT);
		ns.writePort(BUSY_PORT, JSON.stringify([...busyUntil]));
		await ns.sleep(1000);
	}
}

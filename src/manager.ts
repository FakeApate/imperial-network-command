import { NS } from "@ns";
import {
	BATCH_MS,
	getEarliestLanding,
	getPool,
	HOME_RESERVE,
	JOB_SCRIPTS,
	Pool,
	prepare,
	SPACING_MS,
	startBatch,
} from "lib/batch/jobs";
import { expandCloud } from "lib/cloud";
import { recordIncome } from "lib/income";
import { findServers, gainRoot, isTarget } from "lib/network";
import { readSettings } from "lib/settings";

const SHARE = "share.js";
const SHARE_RAM = 4;
/** Part of the idle RAM that is shared. The boost is logarithmic, the rest stays free for batches. */
const IDLE_SHARE_PART = 0.5;
/** Part of all RAM that is shared at least, up to the given number of threads. */
const MIN_SHARE_PART = 0.1;
const MIN_SHARE_THREADS = 1024;
/** Sharing is only adjusted if it is off by more than this factor. */
const SHARE_TOLERANCE = 1.5;

/** Port with the landings per target. A game restart empties it and restarts all jobs. */
const LANDINGS_PORT = 1;
/** Batches are only started at minimum security, so some are started ahead of their time. */
const LOOKAHEAD_MS = 3 * BATCH_MS;
/** Limit of running batches for all targets. Each has at least four scripts, which slow the game. */
const MAX_BATCHES = 1500;
/** A target whose money was not full for this long is out of step and gets prepared again. */
const MAX_LOW_MS = 30_000;
/** More RAM is only bought if at least this part is in use. */
const BUY_USAGE = 0.8;

const TICK_MS = 200;
/** Time between two checks for new servers, purchases and settings. */
const CHECK_MS = 1000;

/** Times at which the running preparations and batches of each target land. */
type Landings = Map<string, number[]>;

function sum(values: Iterable<number>): number {
	return [...values].reduce((total, value) => total + value, 0);
}

/** Counts the sharing threads per host. */
function getSharing(ns: NS, hosts: string[]): Map<string, number> {
	return new Map(
		hosts.map((host) => {
			const processes = ns.ps(host).filter((process) => process.filename === SHARE);
			return [host, sum(processes.map((process) => process.threads))];
		}),
	);
}

/** Starts or stops sharing, so that it uses a part of the RAM that the jobs leave free. */
function updateSharing(ns: NS, sharing: Map<string, number>, share: boolean): void {
	const hosts = [...sharing.keys()];
	const getFree = (host: string) => {
		const reserve = host === "home" ? HOME_RESERVE : 0;
		const free = ns.getServerMaxRam(host) - ns.getServerUsedRam(host) - reserve;
		return Math.max(0, Math.floor(free / SHARE_RAM));
	};
	let running = sum(sharing.values());
	const idle = running + sum(hosts.map(getFree));
	const all = sum(hosts.map((host) => ns.getServerMaxRam(host))) / SHARE_RAM;
	const least = Math.min(MIN_SHARE_THREADS, all * MIN_SHARE_PART);
	const wanted = share ? Math.floor(Math.max(least, idle * IDLE_SHARE_PART)) : 0;

	if (running > wanted * SHARE_TOLERANCE) {
		for (const [host, threads] of sharing) {
			if (threads === 0 || running <= wanted) continue;
			ns.scriptKill(SHARE, host);
			running -= threads;
		}
	}
	if (running >= wanted / SHARE_TOLERANCE) return;
	for (const host of hosts.sort((a, b) => getFree(b) - getFree(a))) {
		const threads = Math.min(wanted - running, getFree(host));
		if (threads <= 0) return;
		if (ns.exec(SHARE, host, threads) === 0) {
			ns.print(`ERROR: Could not share on ${host}`);
			return;
		}
		running += threads;
	}
}

/**
 * Takes over the jobs of an earlier manager. Without its list of landings they are stopped,
 * because they would land in the middle of the new batches.
 */
function takeOver(ns: NS): Landings {
	const hosts = ["home", ...findServers(ns)];
	const saved = ns.peek(LANDINGS_PORT);
	if (saved === "NULL PORT DATA") {
		for (const host of hosts) {
			for (const script of JOB_SCRIPTS) ns.scriptKill(script, host);
		}
		return new Map();
	}
	const worked = new Set(
		hosts
			.flatMap((host) => ns.ps(host))
			.filter((process) => JOB_SCRIPTS.includes(process.filename))
			.map((process) => String(process.args[0])),
	);
	const landings: [string, number[]][] = JSON.parse(saved);
	return new Map(landings.filter(([target]) => worked.has(target)));
}

/** Returns the part of the RAM that is in use, without sharing. */
function getUsage(ns: NS, sharing: Map<string, number>): number {
	const hosts = [...sharing.keys()];
	const used = sum(hosts.map((host) => ns.getServerUsedRam(host)));
	const shared = sum(sharing.values()) * SHARE_RAM;
	return (used - shared) / sum(hosts.map((host) => ns.getServerMaxRam(host)));
}

/** Rates a target by the money it could pay per second. */
function rate(ns: NS, target: string): number {
	return (
		(ns.getServerMaxMoney(target) * ns.hackAnalyzeChance(target)) / ns.getWeakenTime(target)
	);
}

/** Prepares the target if it is idle, or starts the batches that are due. */
function attack(
	ns: NS,
	pool: Pool,
	target: string,
	landings: Landings,
	lastFull: Map<string, number>,
	steal: number,
): void {
	const now = Date.now();
	const own = (landings.get(target) ?? []).filter((time) => time > now);
	landings.set(target, own);

	const security = ns.getServerSecurityLevel(target) - ns.getServerMinSecurityLevel(target);
	const atMinimum = security < 0.01;
	if (ns.getServerMoneyAvailable(target) >= 0.95 * ns.getServerMaxMoney(target)) {
		lastFull.set(target, now);
	}
	const inStep = now - (lastFull.get(target) ?? 0) < MAX_LOW_MS;
	if (own.length === 0 && !(atMinimum && inStep)) {
		const end = prepare(ns, pool, target);
		if (end === null) return;
		own.push(end);
		ns.print(`${target}: preparing, ${ns.format.time(end - now)}`);
		return;
	}
	if (!atMinimum || !inStep) return;

	let running = [...landings.values()].reduce((sum, times) => sum + times.length, 0);
	const earliest = getEarliestLanding(ns, target);
	// A landing is the time of the last job of a batch, the next one starts after the spacing.
	let next = Math.max(earliest, (own.at(-1) ?? 0) + SPACING_MS);
	while (next < earliest + LOOKAHEAD_MS && running < MAX_BATCHES) {
		if (!startBatch(ns, pool, target, steal, next)) return;
		own.push(next + 3 * SPACING_MS);
		next += BATCH_MS;
		running++;
	}
}

/**
 * Uses all rooted servers, cloud servers and home to hack the best targets.
 * Each target gets a steady stream of batches that land one after the other.
 * Spends part of the money on more cloud servers.
 */
export async function main(ns: NS): Promise<void> {
	ns.disableLog("ALL");
	const ready = new Set(["home"]);
	const landings = takeOver(ns);
	const lastFull = new Map<string, number>();
	let settings = readSettings(ns);
	let targets: string[] = [];
	let lastCheck = 0;
	while (true) {
		if (Date.now() - lastCheck >= CHECK_MS) {
			lastCheck = Date.now();
			recordIncome(ns);
			const rooted = findServers(ns).filter((host) => gainRoot(ns, host));
			for (const host of rooted.filter((host) => !ready.has(host))) {
				ns.scriptKill("hack.js", host);
				if (ns.scp([...JOB_SCRIPTS, SHARE], host, "home")) ready.add(host);
			}
			const sharing = getSharing(ns, [...ready]);
			if (getUsage(ns, sharing) > BUY_USAGE) expandCloud(ns);
			settings = readSettings(ns);
			updateSharing(ns, sharing, settings.share);
			targets = rooted
				.filter((host) => isTarget(ns, host))
				.sort((a, b) => rate(ns, b) - rate(ns, a));
		}
		const pool = getPool(ns, [...ready]);
		for (const target of targets) {
			attack(ns, pool, target, landings, lastFull, settings.steal);
		}
		ns.clearPort(LANDINGS_PORT);
		ns.writePort(LANDINGS_PORT, JSON.stringify([...landings]));
		await ns.sleep(TICK_MS);
	}
}

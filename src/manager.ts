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
import { Landings, readLandings, writeLandings } from "lib/batch/landings";
import { expandCloud } from "lib/cloud";
import { recordIncome } from "lib/income";
import { findServers, gainRoot, isTarget } from "lib/network";
import { readSettings, Settings } from "lib/settings";

/** A script that runs in the RAM that the jobs leave free. */
interface Filler {
	script: string;
	/** RAM per thread. */
	ram: number;
	/** The threads are only adjusted if they are off by more than this factor. */
	tolerance: number;
}

const SHARE: Filler = { script: "share.js", ram: 4, tolerance: 1.5 };
const TRAIN: Filler = { script: "lib/batch/train.js", ram: 1.75, tolerance: 1.1 };
/** Part of all RAM that is shared at least, up to the given number of threads. */
const MIN_SHARE_PART = 0.1;
const MIN_SHARE_THREADS = 1024;
/** Batches are only started at minimum security, so some are started ahead of their time. */
const LOOKAHEAD_MS = 3 * BATCH_MS;
/** A target whose money was not full for this long is out of step and gets prepared again. */
const MAX_LOW_MS = 30_000;
/** Batches that would steal less than this part of the money are not worth their scripts. */
const MIN_STEAL = 0.01;
/** More RAM is only bought if at least this part is in use. */
const BUY_USAGE = 0.8;

const TICK_MS = 200;
/** Time between two checks for new servers, purchases and settings. */
const CHECK_MS = 1000;

function sum(values: Iterable<number>): number {
	return [...values].reduce((total, value) => total + value, 0);
}

/** Counts the threads of a filler per host. */
function getThreads(ns: NS, hosts: string[], filler: Filler): Map<string, number> {
	return new Map(
		hosts.map((host) => {
			const processes = ns.ps(host).filter((process) => process.filename === filler.script);
			return [host, sum(processes.map((process) => process.threads))];
		}),
	);
}

/** Returns the RAM that is free for jobs and fillers in GB. */
function getFreeRam(ns: NS, host: string): number {
	const reserve = host === "home" ? HOME_RESERVE : 0;
	return Math.max(0, ns.getServerMaxRam(host) - ns.getServerUsedRam(host) - reserve);
}

/** Starts or stops a filler until about the wanted number of threads is running. */
function adjust(
	ns: NS,
	{ script, ram, tolerance }: Filler,
	threads: Map<string, number>,
	wanted: number,
	...args: string[]
): void {
	let running = sum(threads.values());
	if (running > wanted * tolerance) {
		for (const [host, count] of threads) {
			if (count === 0 || running <= wanted) continue;
			ns.scriptKill(script, host);
			running -= count;
		}
	}
	if (running >= wanted / tolerance) return;
	const hosts = [...threads.keys()].sort((a, b) => getFreeRam(ns, b) - getFreeRam(ns, a));
	for (const host of hosts) {
		const count = Math.min(wanted - running, Math.floor(getFreeRam(ns, host) / ram));
		if (count <= 0) return;
		if (ns.exec(script, host, count, ...args) === 0) {
			ns.print(`ERROR: Could not start ${script} on ${host}`);
			return;
		}
		running += count;
	}
}

/** Returns the server that gives the most hacking experience per second. */
function findTrainer(ns: NS, hosts: string[]): string | undefined {
	// The experience per thread follows from the game's source and needs no Formulas.exe.
	const getGain = (host: string) =>
		(3 + 0.3 * ns.getServerBaseSecurityLevel(host)) / ns.getWeakenTime(host);
	return hosts
		.filter((host) => ns.getServerMaxMoney(host) > 0)
		.filter((host) => ns.getServerRequiredHackingLevel(host) <= ns.getHackingLevel())
		.sort((a, b) => getGain(b) - getGain(a))
		.at(0);
}

/**
 * Uses the RAM that the jobs leave free for sharing and training. A part stays free for new jobs.
 * The boost from sharing is logarithmic, so a small part of the RAM is enough for it.
 */
function useIdleRam(ns: NS, hosts: string[], rooted: string[], settings: Settings): void {
	const sharing = getThreads(ns, hosts, SHARE);
	const training = getThreads(ns, hosts, TRAIN);
	const idle =
		sum(hosts.map((host) => getFreeRam(ns, host))) +
		sum(sharing.values()) * SHARE.ram +
		sum(training.values()) * TRAIN.ram;
	const all = sum(hosts.map((host) => ns.getServerMaxRam(host)));
	const least = Math.min(MIN_SHARE_THREADS * SHARE.ram, all * MIN_SHARE_PART);
	const shared = settings.share ? Math.max(least, idle * settings.sharePart) : 0;
	const trained = settings.train
		? Math.max(0, Math.min(idle * settings.trainPart, idle - shared))
		: 0;
	adjust(ns, SHARE, sharing, Math.floor(shared / SHARE.ram));
	const trainer = findTrainer(ns, rooted);
	if (trainer) adjust(ns, TRAIN, training, Math.floor(trained / TRAIN.ram), trainer);
}

/**
 * Takes over the jobs of an earlier manager. Without its list of landings they are stopped,
 * because they would land in the middle of the new batches.
 */
function takeOver(ns: NS): Landings {
	const hosts = ["home", ...findServers(ns)];
	const landings = readLandings(ns);
	if (!landings) {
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
	return new Map([...landings].filter(([target]) => worked.has(target)));
}

/** Returns the part of the RAM that is in use, without sharing. */
function getUsage(ns: NS, hosts: string[]): number {
	const used = sum(hosts.map((host) => ns.getServerUsedRam(host)));
	const shared = sum(getThreads(ns, hosts, SHARE).values()) * SHARE.ram;
	return (used - shared) / sum(hosts.map((host) => ns.getServerMaxRam(host)));
}

/** Rates a target by the money it could pay per second. */
function rate(ns: NS, target: string): number {
	return (
		(ns.getServerMaxMoney(target) * ns.hackAnalyzeChance(target)) / ns.getWeakenTime(target)
	);
}

/** Starts a batch that steals the wanted part of the money, or less if the RAM does not suffice. */
function startFittingBatch(
	ns: NS,
	pool: Pool,
	target: string,
	steal: number,
	landing: number,
): boolean {
	for (let part = steal; part >= MIN_STEAL; part /= 2) {
		if (startBatch(ns, pool, target, part, landing)) return true;
	}
	return false;
}

/** Prepares the target if it is idle, or starts the batches that are due. */
function attack(
	ns: NS,
	pool: Pool,
	target: string,
	landings: Landings,
	lastFull: Map<string, number>,
	settings: Settings,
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
	while (next < earliest + LOOKAHEAD_MS && running < settings.maxBatches) {
		if (!startFittingBatch(ns, pool, target, settings.steal, next)) return;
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
			settings = readSettings(ns);
			const rooted = findServers(ns).filter((host) =>
				settings.root ? gainRoot(ns, host) : ns.hasRootAccess(host),
			);
			for (const host of rooted.filter((host) => !ready.has(host))) {
				ns.scriptKill("hack.js", host);
				if (ns.scp([...JOB_SCRIPTS, SHARE.script, TRAIN.script], host, "home")) ready.add(host);
			}
			if (settings.buyServers && getUsage(ns, [...ready]) > BUY_USAGE) {
				expandCloud(ns, ns.getServerMoneyAvailable("home") * settings.buyBudget);
			}
			useIdleRam(ns, [...ready], rooted, settings);
			targets = rooted
				.filter((host) => settings.hack && isTarget(ns, host))
				.sort((a, b) => rate(ns, b) - rate(ns, a));
		}
		const pool = getPool(ns, [...ready]);
		for (const target of targets) {
			attack(ns, pool, target, landings, lastFull, settings);
		}
		writeLandings(ns, landings);
		await ns.sleep(TICK_MS);
	}
}

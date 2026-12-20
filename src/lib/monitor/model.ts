import { Multipliers, NS } from "@ns";
import { AutopilotState, readAutopilot } from "lib/autopilot/state";
import { readLandings } from "lib/batch/landings";
import { ArchiveEntry, readArchive } from "lib/darknet/archive";
import { getOpenServers, OpenServer, readState } from "lib/darknet/state";
import { GoResult, readGoHistory } from "lib/goHistory";
import { readIncome } from "lib/income";
import { recordInstalls } from "lib/installs";
import { findPath, findServers, isProfitable, isTarget } from "lib/network";
import { Portfolio, readPortfolio } from "lib/stocks";
import { readSettings, Settings } from "lib/settings";

const SCRIPTS = {
	Hack: "lib/batch/hack.js",
	Grow: "lib/batch/grow.js",
	Weaken: "lib/batch/weaken.js",
	Share: "share.js",
	Train: "lib/batch/train.js",
};

/** Servers whose backdoor brings an invitation to a faction. */
const FACTION_SERVERS = {
	CSEC: "CyberSec",
	"avmnite-02h": "NiteSec",
	"I.I.I.I": "The Black Hand",
	run4theh111z: "BitRunners",
	fulcrumassets: "Fulcrum Secret Technologies",
};
/** The casino bans the player above these winnings, until augmentations are installed. */
const CASINO_LIMIT = 1e10;
/** Number of locked targets to show. */
const LOCKED_COUNT = 3;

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
	/** Milliseconds until the last running job lands. */
	remaining: number;
}

/** A faction server without our backdoor. */
export interface Backdoor {
	host: string;
	faction: string;
	level: number;
	/** Terminal commands that install the backdoor. */
	command: string;
}

/** A server that becomes a target at a higher hacking level. */
export interface LockedTarget {
	host: string;
	level: number;
	maxMoney: number;
}

/** Used RAM per kind of worker in GB. */
export type RamUse = Record<Worker | "Other", number>;

/** RAM of one server. */
export interface ServerRam {
	host: string;
	ram: RamUse;
	maxRam: number;
}

/** A running script, or all jobs of one kind that work on the same target. */
export interface Task {
	script: string;
	worker: Worker | "Other";
	/** Target of the jobs, or the arguments of any other script. */
	detail: string;
	/** Server that runs the script, or the number of servers for jobs. */
	host: string;
	pids: number[];
	threads: number;
	ram: number;
	/** Running time, or null for jobs because each has its own. */
	seconds: number | null;
}

/** A darknet server that is not cracked yet. */
export interface LockedServer extends OpenServer {
	host: string;
	/** Whether a crawler is trying passwords now. */
	isCracking: boolean;
	hasCharisma: boolean;
}

type GoStats = ReturnType<NS["go"]["analysis"]["getStats"]>;

/** The IPvGO game. */
export interface GoGame {
	/** Columns from left to right, each from bottom to top: X is ours, O theirs, # is dead. */
	board: string[];
	/** Column and row of the last stone, or null after a pass. */
	lastMove: [number, number] | null;
	opponent: string;
	ownScore: number;
	enemyScore: number;
	moves: number;
	/** Results against this opponent, undefined before the first game. */
	stats: GoStats[keyof GoStats];
	/** Recorded games against this opponent, oldest first. */
	history: GoResult[];
}

/** The BitNode, the resets and the multipliers of the player. */
export interface Stats {
	node: number;
	/** Number and level of each owned Source-File. */
	sourceFiles: [number, number][];
	/** Recorded installations of augmentations in all BitNodes. */
	installs: number;
	/** Recorded installations of augmentations in this BitNode. */
	nodeInstalls: number;
	/** Seconds since the last installation of augmentations. */
	sinceInstall: number;
	/** Seconds since this BitNode was entered. */
	sinceNode: number;
	mults: Multipliers;
}

/** Everything the monitor shows at one moment. */
export interface Snapshot {
	money: number;
	/** Null if the trader is not running. */
	portfolio: Portfolio | null;
	/** Hacking income per second, oldest value first. */
	income: number[];
	hackingLevel: number;
	rootedServers: number;
	allServers: number;
	/** Reputation gain multiplier from sharing. */
	sharePower: number;
	/** Servers with RAM, home and cloud servers first. */
	servers: ServerRam[];
	tasks: Task[];
	targets: Target[];
	/** Money that the casino still pays before it bans the player. */
	casinoLeft: number;
	/** Whether eating noodles brings a permanent bonus, it needs a Source-File. */
	noodles: boolean;
	/** The one with the lowest level first. */
	backdoors: Backdoor[];
	/** The one with the lowest level first. */
	lockedTargets: LockedTarget[];
	/** Latest messages of the contract solver, or null if it is not running. */
	contracts: string[] | null;
	/** Null if the darknet script is not running. */
	lockedServers: LockedServer[] | null;
	/** Files and lines from the darknet, the latest first. */
	archive: ArchiveEntry[];
	autopilot: AutopilotState;
	go: GoGame;
	stats: Stats;
	settings: Settings;
}

/** Adds up all values. */
export function sum(values: number[]): number {
	return values.reduce((total, value) => total + value, 0);
}

/** Adds up the RAM of several servers under a new name. */
export function mergeServers(name: string, servers: ServerRam[]): ServerRam {
	const add = (worker: Worker | "Other") => sum(servers.map((server) => server.ram[worker]));
	return {
		host: name,
		ram: {
			Hack: add("Hack"),
			Grow: add("Grow"),
			Weaken: add("Weaken"),
			Share: add("Share"),
			Train: add("Train"),
			Other: add("Other"),
		},
		maxRam: sum(servers.map((server) => server.maxRam)),
	};
}

function noThreads(): Threads {
	return { Hack: 0, Grow: 0, Weaken: 0, Share: 0, Train: 0 };
}

/** Lists the running scripts. Jobs of the same kind and target become one task. */
function getTasks(ns: NS, hosts: string[]): { tasks: Task[]; servers: ServerRam[] } {
	const ramPerThread = new Map<string, number>();
	const tasks = new Map<string, Task>();
	const jobHosts = new Map<string, Set<string>>();
	const servers = hosts.map((host) => {
		const ram: RamUse = { Hack: 0, Grow: 0, Weaken: 0, Share: 0, Train: 0, Other: 0 };
		for (const { filename, threads, args, pid } of ns.ps(host)) {
			const worker = WORKERS.find((name) => SCRIPTS[name] === filename) ?? "Other";
			const perThread = ramPerThread.get(filename) ?? ns.getScriptRam(filename, host);
			ramPerThread.set(filename, perThread);
			ram[worker] += threads * perThread;

			const isJob = worker !== "Other" && worker !== "Share";
			const detail = isJob ? String(args[0]) : args.join(" ");
			const key = isJob ? `${worker} ${detail}` : String(pid);
			const task = tasks.get(key) ?? {
				script: filename,
				worker,
				detail,
				host,
				pids: [],
				threads: 0,
				ram: 0,
				seconds: isJob ? null : (ns.getRunningScript(pid)?.onlineRunningTime ?? 0),
			};
			task.pids.push(pid);
			task.threads += threads;
			task.ram += threads * perThread;
			tasks.set(key, task);
			if (!isJob) continue;
			const used = jobHosts.get(key) ?? new Set();
			jobHosts.set(key, used.add(host));
			task.host = used.size === 1 ? host : `${used.size} servers`;
		}
		return { host, ram, maxRam: ns.getServerMaxRam(host) };
	});
	const own = new Set(["home", ...ns.cloud.getServerNames()]);
	return {
		tasks: [...tasks.values()],
		servers: servers
			.filter((server) => server.maxRam > 0)
			.sort((a, b) => Number(own.has(b.host)) - Number(own.has(a.host))),
	};
}

function getThreads(tasks: Task[], target: string): Threads {
	const threads = noThreads();
	for (const task of tasks) {
		if (task.worker === "Other" || task.worker === "Train") continue;
		if (task.detail === target) threads[task.worker] += task.threads;
	}
	return threads;
}

function getBackdoors(ns: NS): Backdoor[] {
	return Object.entries(FACTION_SERVERS)
		.filter(([host]) => ns.serverExists(host) && !ns.getServer(host).backdoorInstalled)
		.map(([host, faction]) => {
			const path = findPath(ns, host) ?? [];
			const connects = path.map((step) => `connect ${step}`);
			return {
				host,
				faction,
				level: ns.getServerRequiredHackingLevel(host),
				command: ["home", ...connects, "backdoor"].join("; "),
			};
		})
		.sort((a, b) => a.level - b.level);
}

function getLockedTargets(ns: NS, hosts: string[]): LockedTarget[] {
	return hosts
		.filter((host) => isProfitable(ns, host) && !isTarget(ns, host))
		.map((host) => ({
			host,
			level: ns.getServerRequiredHackingLevel(host),
			maxMoney: ns.getServerMaxMoney(host),
		}))
		.sort((a, b) => a.level - b.level)
		.slice(0, LOCKED_COUNT);
}

function getLockedServers(ns: NS): LockedServer[] | null {
	if (!ns.isRunning("darknet.js", "home")) return null;
	const state = readState(ns);
	const { charisma } = ns.getPlayer().skills;
	return getOpenServers(state)
		.map(([host, server]) => ({
			...server,
			host,
			isCracking: (state.locks[host]?.until ?? 0) > Date.now(),
			hasCharisma: charisma >= server.charisma,
		}))
		.sort((a, b) => a.depth - b.depth || a.host.localeCompare(b.host));
}

function getGo(ns: NS): GoGame {
	const opponent = ns.go.getOpponent();
	const { previousMove, blackScore, whiteScore } = ns.go.getGameState();
	return {
		board: ns.go.getBoardState(),
		lastMove: previousMove,
		opponent,
		ownScore: blackScore,
		enemyScore: whiteScore,
		moves: ns.go.getMoveHistory().length,
		stats: ns.go.analysis.getStats()[opponent],
		history: readGoHistory(ns).filter((game) => game.opponent === opponent),
	};
}

function getStats(ns: NS): Stats {
	const { currentNode, ownedSF, lastAugReset, lastNodeReset } = ns.getResetInfo();
	const installs = recordInstalls(ns);
	return {
		node: currentNode,
		sourceFiles: [...ownedSF],
		installs: installs.length,
		nodeInstalls: installs.filter((time) => time > lastNodeReset).length,
		sinceInstall: (Date.now() - lastAugReset) / 1000,
		sinceNode: (Date.now() - lastNodeReset) / 1000,
		mults: ns.getPlayer().mults,
	};
}

/** Collects the current state of the game. */
export function takeSnapshot(ns: NS): Snapshot {
	const hosts = ["home", ...findServers(ns)];
	const rooted = hosts.filter((host) => ns.hasRootAccess(host));
	const { tasks, servers } = getTasks(ns, rooted);
	const landings = readLandings(ns);
	return {
		money: ns.getServerMoneyAvailable("home"),
		portfolio: readPortfolio(ns),
		income: readIncome(ns),
		hackingLevel: ns.getHackingLevel(),
		rootedServers: rooted.length,
		allServers: hosts.length,
		sharePower: ns.getSharePower(),
		servers,
		tasks,
		targets: rooted
			.filter((host) => isTarget(ns, host))
			.map((host) => ({
				host,
				money: ns.getServerMoneyAvailable(host),
				maxMoney: ns.getServerMaxMoney(host),
				extraSecurity: ns.getServerSecurityLevel(host) - ns.getServerMinSecurityLevel(host),
				threads: getThreads(tasks, host),
				remaining: Math.max(0, (landings?.get(host)?.at(-1) ?? 0) - Date.now()),
			}))
			.sort((a, b) => b.maxMoney - a.maxMoney),
		casinoLeft: Math.max(0, CASINO_LIMIT - ns.getMoneySources().sinceInstall.casino),
		// They bring the hidden Source-File -1.
		noodles: ns.getResetInfo().ownedSF.size > 0 && !ns.getResetInfo().ownedSF.has(-1),
		backdoors: getBackdoors(ns),
		lockedTargets: getLockedTargets(ns, hosts),
		contracts: ns.isRunning("contracts.js", "home")
			? ns.getScriptLogs("contracts.js", "home").slice(-3)
			: null,
		lockedServers: getLockedServers(ns),
		archive: readArchive(ns),
		autopilot: readAutopilot(ns),
		go: getGo(ns),
		stats: getStats(ns),
		settings: readSettings(ns),
	};
}

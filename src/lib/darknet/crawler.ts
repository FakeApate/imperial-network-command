import { DarknetServerDetails, NS } from "@ns";
import { Ask, findSolver, listPasswords } from "lib/darknet/passwords";
import { getOpenServers, readState, sendRecord, updateState } from "lib/darknet/state";

/** The compiled script, started with the name of its own server. */
export const CRAWLER = "lib/darknet/crawler.js";
/** Everything that a darknet server needs to run the crawler. */
export const CRAWLER_FILES = [
	CRAWLER,
	"lib/darknet/passwords.js",
	"lib/darknet/state.js",
	"lib/darknet/free.js",
	"lib/darknet/phish.js",
	"lib/darknet/promote.js",
	"lib/darknet/cache.js",
	"lib/darknet/migrate.js",
];

/** Deeper servers are not connected, only servers that move get there. */
const GAP_DEPTH = 4;
/** RAM of a phishing or promoting thread. */
const FILLER_RAM = 3.6;
/** Promoting a stock has little effect below, so phishing trains it first. */
const PROMOTE_CHARISMA = 100;
const PAUSE_MS = 3000;
const LOCK_MS = 60_000;
const MAX_FAILURES = 3;
const WRONG_PASSWORD = 401;
const LOG_LINES = 8;
const LOG_READS = 3;
const LOG_INTERVAL_MS = 30_000;

function report(ns: NS, host: string, text: string): void {
	if (!sendRecord(ns, { kind: "event", host, name: "", text })) ns.print(text);
}

/** Saves a password that was found somewhere, unless a working one is known. */
function learnPassword(ns: NS, host: string, password: string): void {
	if (host in readState(ns).passwords) return;
	updateState(ns, (state) => (state.passwords[host] = password));
}

function readFiles(ns: NS, self: string, sent: Set<string>): void {
	for (const file of ns.ls(self)) {
		if (file.startsWith("lib/") || !/\.(txt|lit|msg|json|script|[jt]sx?)$/.test(file)) {
			continue;
		}
		const text = ns.read(file);
		const key = `${file}\n${text}`;
		if (sent.has(key) || !sendRecord(ns, { kind: "file", host: self, name: file, text })) {
			continue;
		}
		sent.add(key);
		const login = /^Server: (.+) Password: "(.*)"/.exec(text);
		if (login) {
			learnPassword(ns, login[1], login[2]);
		}
	}
}

/** Records new lines in the log of a server, some contain the password of another server. */
async function readLog(ns: NS, host: string): Promise<void> {
	const { heard, locks } = readState(ns);
	const isCracking = (locks[host]?.until ?? 0) > Date.now();
	if (isCracking || Date.now() - (heard[host] ?? 0) < LOG_INTERVAL_MS) {
		return;
	}
	updateState(ns, (state) => (state.heard[host] = Date.now()));
	// This removes the lines from the server, so every line is only recorded once.
	const { logs } = await ns.dnet.heartbleed(host, { logsToCapture: LOG_LINES });
	for (const text of logs ?? []) {
		sendRecord(ns, { kind: "log", host, name: "", text });
		const leak = /Connecting to (.+):(.*) \.\.\.$/.exec(text);
		if (leak) {
			learnPassword(ns, leak[1], leak[2]);
		}
	}
}

/** Returns the log entry for the password, which holds the clue. */
async function readFeedback(ns: NS, host: string, password: string): Promise<string | undefined> {
	for (let i = 0; i < LOG_READS; i++) {
		const { success, logs } = await ns.dnet.heartbleed(host, { logsToCapture: LOG_LINES });
		for (const line of logs ?? []) {
			// Servers also log lines that are not JSON.
			if (!line.startsWith("{")) {
				continue;
			}
			const entry = JSON.parse(line) as { passwordAttempted?: string };
			if (entry.passwordAttempted === password) {
				return line;
			}
		}
		if (!success) {
			return undefined;
		}
	}
	return undefined;
}

async function crack(
	ns: NS,
	self: string,
	host: string,
	details: DarknetServerDetails,
): Promise<string | undefined> {
	const puzzle = [host, details.modelId, details.passwordHint, details.data].join("|");
	const state = readState(ns);
	const lock = state.locks[host];
	if (
		(lock && lock.until > Date.now() && lock.by !== self) ||
		(state.failures[puzzle] ?? 0) >= MAX_FAILURES
	) {
		return undefined;
	}

	// Other codes mean that the server moved away or timed out, not that the password is wrong.
	let interrupted = false;
	const tryPassword = async (password: string): Promise<boolean> => {
		updateState(ns, (s) => (s.locks[host] = { by: self, until: Date.now() + LOCK_MS }));
		const result = await ns.dnet.authenticate(host, password);
		interrupted ||= !result.success && result.code !== WRONG_PASSWORD;
		return result.success;
	};
	const ask: Ask = async (password) => {
		if (await tryPassword(password)) {
			return { correct: true };
		}
		const line = interrupted ? undefined : await readFeedback(ns, host, password);
		return {
			correct: false,
			data: line && (JSON.parse(line) as { data?: string }).data,
		};
	};

	const passwords = listPasswords(details);
	const solver = findSolver(host, details);
	let found: string | undefined;
	if (passwords) {
		for (const password of passwords) {
			if (await tryPassword(password)) {
				found = password;
				break;
			}
		}
	} else if (ns.getPlayer().skills.charisma < details.requiredCharismaSkill) {
		return undefined;
	} else if (solver) {
		found = await solver(ask);
	} else {
		if (!state.reported.includes(details.modelId)) {
			const guess = (details.passwordFormat === "alphabetic" ? "a" : "1").repeat(
				details.passwordLength,
			);
			if (await tryPassword(guess)) {
				return guess;
			}
			const feedback = await readFeedback(ns, host, guess);
			if (feedback) {
				updateState(ns, (s) => s.reported.push(details.modelId));
				report(ns, host, `Unknown model: ${JSON.stringify(details)} ${feedback}`);
			}
		}
		return undefined;
	}

	if (found === undefined && !interrupted) {
		updateState(ns, (s) => (s.failures[puzzle] = (s.failures[puzzle] ?? 0) + 1));
		report(ns, host, `Failed to crack ${details.modelId}`);
	}
	return found;
}

/** Opens a session with the server, returns false if that is not possible now. */
async function login(ns: NS, self: string, host: string): Promise<boolean> {
	const details = ns.dnet.getServerDetails(host);
	if (!details.isOnline) {
		return false;
	}
	const known = readState(ns).passwords[host];
	if (known !== undefined) {
		if (ns.dnet.connectToSession(host, known).success) {
			return true;
		}
		const result = await ns.dnet.authenticate(host, known);
		if (result.success || result.code !== WRONG_PASSWORD) {
			return result.success;
		}
		updateState(ns, (state) => delete state.passwords[host]);
	}
	updateState(ns, (state) => {
		state.open = Object.fromEntries(getOpenServers(state));
		state.open[host] = {
			model: details.modelId,
			hint: details.passwordHint,
			data: details.data,
			length: details.passwordLength,
			format: details.passwordFormat,
			depth: details.depth,
			charisma: details.requiredCharismaSkill,
			foundFrom: self,
			seenAt: Date.now(),
		};
	});
	const password = await crack(ns, self, host, details);
	if (password === undefined) {
		return false;
	}
	updateState(ns, (state) => {
		state.passwords[host] = password;
		delete state.open[host];
	});
	report(ns, host, `Cracked ${details.modelId} at depth ${details.depth}`);
	return true;
}

function useRam(ns: NS, self: string): void {
	const once = { threads: 1, preventDuplicates: true, temporary: true };
	const caches = ns.ls(self, ".cache");
	if (caches.length > 0) {
		// A pid of 0 means it is running or RAM is short, the next round tries again.
		ns.exec("lib/darknet/cache.js", self, once, self, ...caches);
	}
	if (ns.dnet.getBlockedRam() > 0) {
		ns.exec("lib/darknet/free.js", self, once);
		return;
	}
	if (ns.dnet.getDepth(self) === GAP_DEPTH) {
		const { passwords } = readState(ns);
		// The first by name, because several servers must push the same one to move it soon.
		const host = ns.dnet
			.probe()
			.filter((name) => name in passwords)
			.sort()[0];
		if (host && !ns.isRunning("lib/darknet/migrate.js", self, host)) {
			const options = { threads: 1, preventDuplicates: true, temporary: true };
			ns.exec("lib/darknet/migrate.js", self, options, host);
		}
		return;
	}
	const free = ns.getServerMaxRam(self) - ns.getServerUsedRam(self);
	const threads = Math.floor(free / FILLER_RAM);
	if (threads === 0) return;
	const { promoted } = readState(ns);
	const options = { threads, temporary: true };
	const pid =
		promoted && ns.getPlayer().skills.charisma >= PROMOTE_CHARISMA
			? ns.exec("lib/darknet/promote.js", self, options, promoted)
			: ns.exec("lib/darknet/phish.js", self, options);
	if (pid === 0) ns.print(`Could not use the free RAM with ${threads} threads`);
}

/** Cracks the servers next to its own, copies itself to them and uses the RAM that is left. */
export async function main(ns: NS): Promise<void> {
	ns.disableLog("ALL");
	const self = String(ns.args[0]);
	const sent = new Set<string>();
	while (true) {
		readFiles(ns, self, sent);
		useRam(ns, self);
		for (const host of ns.dnet.probe()) {
			if (host === "darkweb") {
				continue;
			}
			try {
				if (await login(ns, self, host)) {
					ns.scp(CRAWLER_FILES, host, self);
					ns.exec(CRAWLER, host, { preventDuplicates: true, temporary: true }, host);
					await readLog(ns, host);
				}
			} catch (error) {
				// Servers move and go offline at any time, the next round sees the new neighbors.
				ns.print(`${host}: ${String(error)}`);
			}
		}
		await ns.sleep(PAUSE_MS);
	}
}

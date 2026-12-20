import { NS } from "@ns";

const STATE_PORT = 9;
const RECORD_PORT = 8;
const EMPTY_PORT = "NULL PORT DATA";

/** Servers not seen for longer have moved away or are gone. */
const FORGET_MS = 120_000;

/** A server without a known password. */
export interface OpenServer {
	model: string;
	hint: string;
	data: string;
	length: number;
	format: string;
	depth: number;
	charisma: number;
	/** The server that is next to it. */
	foundFrom: string;
	seenAt: number;
}

/** What the crawlers on all servers know together. */
export interface DarknetState {
	passwords: Record<string, string>;
	/** Servers that a crawler is working on, so the others leave them alone. */
	locks: Record<string, { by: string; until: number }>;
	open: Record<string, OpenServer>;
	/** Number of failed attempts per puzzle. */
	failures: Record<string, number>;
	/** When a crawler last read the log of each server. */
	heard: Record<string, number>;
	/** Symbol of the stock to promote, or null if we own no shares. */
	promoted?: string | null;
	/** Unknown models that are already reported. */
	reported: string[];
}

/** Reads the shared state, which is lost when the game restarts. */
export function readState(ns: NS): DarknetState {
	const data = ns.peek(STATE_PORT) as string;
	return data === EMPTY_PORT
		? { passwords: {}, locks: {}, open: {}, heard: {}, failures: {}, reported: [] }
		: (JSON.parse(data) as DarknetState);
}

/** Changes the shared state. It must stay synchronous, or crawlers overwrite each other. */
export function updateState(ns: NS, change: (state: DarknetState) => void): void {
	const state = readState(ns);
	change(state);
	ns.clearPort(STATE_PORT);
	ns.writePort(STATE_PORT, JSON.stringify(state));
}

/** Returns the servers without a known password that a crawler saw lately. */
export function getOpenServers(state: DarknetState): [string, OpenServer][] {
	return Object.entries(state.open).filter(
		([host, { seenAt }]) => Date.now() - seenAt < FORGET_MS && !(host in state.passwords),
	);
}

/** Something that a crawler found. */
export interface DarknetRecord {
	/** An event is something that the crawler did. */
	kind: "file" | "log" | "event";
	host: string;
	/** Name of the file, empty for the others. */
	name: string;
	text: string;
	time: number;
}

/** Sends a record to darknet.js, returns false if it must be sent again later. */
export function sendRecord(ns: NS, record: Omit<DarknetRecord, "time">): boolean {
	const port = ns.getPortHandle(RECORD_PORT);
	return !port.full() && port.tryWrite(JSON.stringify({ ...record, time: Date.now() }));
}

/** Takes all records that were sent. */
export function takeRecords(ns: NS): DarknetRecord[] {
	const records: DarknetRecord[] = [];
	for (let data = ns.readPort(RECORD_PORT); data !== EMPTY_PORT; ) {
		records.push(JSON.parse(String(data)) as DarknetRecord);
		data = ns.readPort(RECORD_PORT);
	}
	return records;
}

import { NS } from "@ns";
import { DarknetRecord } from "lib/darknet/state";

const FILE = "darknet.txt";
/** Files are never dropped, only the oldest lines. */
const MAX_LINES = 2000;
const ENTITIES: Record<string, string> = {
	"&amp;": "&",
	"&lt;": "<",
	"&gt;": ">",
	"&quot;": '"',
	"&#x27;": "'",
	"&nbsp;": " ",
};

/** A file or line, recorded once for all servers that had the same. */
export interface ArchiveEntry {
	kind: DarknetRecord["kind"];
	/** Name of the file, empty for lines. */
	name: string;
	text: string;
	hosts: string[];
	count: number;
	firstAt: number;
	lastAt: number;
}

/** Turns the HTML of the game's notes into plain text. */
function clean(text: string): string {
	return text
		.replace(/<br ?\/?>/g, "\n")
		.replace(/<\/?(p|b|i|em|u|div|span|strong)\b[^>]*>/g, "")
		.replace(/&(amp|lt|gt|quot|#x27|nbsp);/g, (entity) => ENTITIES[entity]);
}

let cached = { text: "", entries: [] as ArchiveEntry[] };

/** Returns the recorded files and lines, the latest first. */
export function readArchive(ns: NS): ArchiveEntry[] {
	const text = ns.read(FILE);
	if (text !== cached.text) {
		try {
			const entries = JSON.parse(text || "[]");
			cached = { text, entries: Array.isArray(entries) ? entries : [] };
		} catch {
			cached = { text, entries: [] };
		}
	}
	return cached.entries;
}

/** Saves the archive. */
export function writeArchive(ns: NS, entries: ArchiveEntry[]): void {
	ns.write(FILE, JSON.stringify(entries), "w");
}

/** Adds new records to the archive and returns it. */
export function addRecords(entries: ArchiveEntry[], records: DarknetRecord[]): ArchiveEntry[] {
	const getKey = (entry: { kind: string; name: string; text: string }) =>
		[entry.kind, entry.name, entry.text].join("\n");
	const all = new Map(entries.map((entry) => [getKey(entry), entry]));
	for (const { kind, host, name, text: raw, time } of records) {
		// Without the time and the own name the routine lines of all servers are the same.
		const text =
			kind === "log"
				? raw.replace(/^\d+:\d+:\d+ [AP]M: /, "").replace(`${host} - `, "")
				: clean(raw);
		const key = getKey({ kind, name, text });
		const old = all.get(key);
		all.set(key, {
			kind,
			name,
			text,
			hosts: old?.hosts.includes(host) ? old.hosts : [...(old?.hosts ?? []), host],
			count: (old?.count ?? 0) + 1,
			firstAt: old?.firstAt ?? time,
			lastAt: time,
		});
	}
	const sorted = [...all.values()].sort((a, b) => b.lastAt - a.lastAt);
	const lines = sorted.filter((entry) => entry.kind !== "file");
	const oldest = lines[MAX_LINES - 1]?.lastAt ?? 0;
	return sorted.filter((entry) => entry.kind === "file" || entry.lastAt >= oldest);
}

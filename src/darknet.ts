import { NS } from "@ns";
import { addRecords, readArchive, writeArchive } from "lib/darknet/archive";
import { CRAWLER, CRAWLER_FILES } from "lib/darknet/crawler";
import { DarknetRecord, readState, takeRecords, updateState } from "lib/darknet/state";
import { readPortfolio } from "lib/stocks";

const ENTRY = "darkweb";
/** Short, because the port only holds 50 records. */
const PAUSE_MS = 200;
const SAVE_MS = 3000;

/** Keeps the crawler running on the first darknet server and archives what it finds. */
export async function main(ns: NS): Promise<void> {
	ns.disableLog("ALL");
	if (!ns.scp(CRAWLER_FILES, ENTRY, "home")) {
		ns.tprint(`ERROR: Could not copy the crawler to ${ENTRY}`);
		return;
	}
	let records: DarknetRecord[] = [];
	let savedAt = 0;
	while (true) {
		// Returns 0 while the crawler is running, which is the normal case.
		const options = { preventDuplicates: true, temporary: true };
		if (ns.exec(CRAWLER, ENTRY, options, ENTRY) > 0) {
			ns.print(`Started the crawler on ${ENTRY}`);
		}
		const promoted = readPortfolio(ns)?.largest ?? null;
		if (promoted !== (readState(ns).promoted ?? null)) {
			updateState(ns, (state) => (state.promoted = promoted));
		}
		records.push(...takeRecords(ns));
		if (records.length > 0 && Date.now() - savedAt >= SAVE_MS) {
			writeArchive(ns, addRecords(readArchive(ns), records));
			records = [];
			savedAt = Date.now();
		}
		await ns.sleep(PAUSE_MS);
	}
}

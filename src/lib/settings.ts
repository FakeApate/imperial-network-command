import { NS } from "@ns";

const FILE = "settings.txt";

/** Settings of the manager, changed in the monitor. */
export interface Settings {
	/** Part of the money that each batch steals, above 0 and at most 0.9. */
	steal: number;
	/** Whether RAM is shared to raise the faction reputation gain. */
	share: boolean;
}

const DEFAULTS: Settings = { steal: 0.25, share: true };

/** Reads the settings from home. Missing or broken values are replaced by the defaults. */
export function readSettings(ns: NS): Settings {
	let saved: Partial<Settings> | null = null;
	try {
		saved = JSON.parse(ns.read(FILE) || "{}");
	} catch {
		ns.print(`ERROR: ${FILE} is not valid JSON, using the defaults`);
	}
	const { steal, share } = { ...DEFAULTS, ...saved };
	return {
		steal: steal > 0 && steal <= 0.9 ? steal : DEFAULTS.steal,
		share: share === true,
	};
}

/** Saves the settings on home. The manager picks them up within a second. */
export function writeSettings(ns: NS, settings: Settings): void {
	ns.write(FILE, JSON.stringify(settings), "w");
}

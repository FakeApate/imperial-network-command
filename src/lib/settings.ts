import { NS } from "@ns";

const FILE = "settings.txt";

/** Settings of the manager, changed in the monitor. */
export interface Settings {
	/** Whether the targets are hacked. Running jobs still finish after it is turned off. */
	hack: boolean;
	/** Whether ports are opened to gain root access on new servers. */
	root: boolean;
	/** Part of the money that each batch steals. */
	steal: number;
	/** Limit of running batches for all targets. Each has at least four scripts. */
	maxBatches: number;
	/** Whether RAM is shared to raise the faction reputation gain. */
	share: boolean;
	/** Part of the idle RAM that is shared. */
	sharePart: number;
	/** Whether idle RAM trains our hacking skill. */
	train: boolean;
	/** Part of the idle RAM that trains our hacking skill. Sharing comes first. */
	trainPart: number;
	/** Whether cloud servers are bought and upgraded. */
	buyServers: boolean;
	/** Largest part of the money that a single purchase may cost. */
	buyBudget: number;
}

const DEFAULTS: Settings = {
	hack: true,
	root: true,
	steal: 0.25,
	maxBatches: 1500,
	share: true,
	sharePart: 0.1,
	train: true,
	trainPart: 0.75,
	buyServers: true,
	buyBudget: 0.1,
};

/** Lowest and highest allowed value of the numbers. */
const LIMITS: Partial<Record<keyof Settings, [number, number]>> = {
	steal: [0.01, 0.9],
	maxBatches: [1, 10_000],
	sharePart: [0.01, 1],
	trainPart: [0, 1],
	buyBudget: [0.01, 1],
};

function isValid(name: keyof Settings, value: unknown): boolean {
	const limits = LIMITS[name];
	if (!limits) return typeof value === "boolean";
	return typeof value === "number" && value >= limits[0] && value <= limits[1];
}

/** Reads the settings from home. Missing or invalid values are replaced by the defaults. */
export function readSettings(ns: NS): Settings {
	let saved: Partial<Settings> | null = null;
	try {
		saved = JSON.parse(ns.read(FILE) || "{}");
	} catch {
		ns.print(`ERROR: ${FILE} is not valid JSON, using the defaults`);
	}
	const names = Object.keys(DEFAULTS) as (keyof Settings)[];
	const valid = names.filter((name) => isValid(name, saved?.[name]));
	return { ...DEFAULTS, ...Object.fromEntries(valid.map((name) => [name, saved?.[name]])) };
}

/** Saves the settings on home. The manager picks them up within a second. */
export function writeSettings(ns: NS, settings: Settings): void {
	ns.write(FILE, JSON.stringify(settings), "w");
}

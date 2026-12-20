import { NS } from "@ns";
import type { Offer } from "lib/autopilot/offers";

const FILE = "autopilot.txt";
const MAX_EVENTS = 50;

/** What the autopilot is doing, read by the monitor and by build/play.js. */
export interface AutopilotState {
	/** The augmentation that needs the least reputation, or null if there is none. */
	next: Offer | null;
	/** Augmentations that we could buy now. */
	ready: string[];
	/** Number of augmentations that starts an installation. */
	needed: number;
	/** Whether the trader must sell all shares, because an installation is about to start. */
	sell: boolean;
	/** What happened, oldest first. */
	events: { time: number; text: string }[];
}

/** Reads the state, it is empty before the first run of the autopilot. */
export function readAutopilot(ns: NS): AutopilotState {
	const empty = { next: null, ready: [], needed: 0, sell: false, events: [] };
	try {
		return { ...empty, ...JSON.parse(ns.read(FILE) || "{}") };
	} catch {
		return empty;
	}
}

/** Replaces a part of the state. */
export function updateAutopilot(ns: NS, change: Partial<AutopilotState>): void {
	ns.write(FILE, JSON.stringify({ ...readAutopilot(ns), ...change }), "w");
}

/** Records an event and prints it to the terminal. */
export function report(ns: NS, text: string): void {
	const events = [...readAutopilot(ns).events, { time: Date.now(), text }].slice(-MAX_EVENTS);
	updateAutopilot(ns, { events });
	ns.tprint(text);
}

import { NS } from "@ns";

/** Port with the landings. A game restart empties it and restarts all jobs. */
const PORT = 1;

/** Times at which the running preparations and batches of each target land. */
export type Landings = Map<string, number[]>;

/** Reads the landings of the manager, or returns null if there are none since the game started. */
export function readLandings(ns: NS): Landings | null {
	const saved = ns.port.peek(PORT);
	return saved === "NULL PORT DATA" ? null : new Map(JSON.parse(saved));
}

/** Replaces the saved landings. */
export function writeLandings(ns: NS, landings: Landings): void {
	ns.port.clear(PORT);
	ns.port.write(PORT, JSON.stringify([...landings]));
}

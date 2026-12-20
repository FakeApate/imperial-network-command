import { FactionName, NS } from "@ns";

/** It can be bought any number of times, so it never counts as missing. */
export const REPEATABLE = "NeuroFlux Governor";
/** Its augmentations have their own price rules and its reputation only comes from infiltrations. */
export const INFILTRATORS = "Shadows of Anarchy";

/** An augmentation that we do not have yet and a faction that sells it. */
export interface Offer {
	name: string;
	faction: FactionName;
	/** Reputation that the faction asks for. */
	reputation: number;
	/** Reputation that we have there. */
	current: number;
	/** Reputation that we still need. */
	missing: number;
}

/** Lists what our factions sell and we have not bought, each from the faction closest to selling it. */
export function listOffers(ns: NS): Offer[] {
	const { singularity } = ns;
	const owned = new Set([REPEATABLE, ...singularity.getOwnedAugmentations(true)]);
	const offers = new Map<string, Offer>();
	for (const faction of ns.getPlayer().factions) {
		const current = singularity.getFactionRep(faction);
		for (const name of singularity.getAugmentationsFromFaction(faction)) {
			if (owned.has(name)) continue;
			const reputation = singularity.getAugmentationRepReq(name);
			const missing = Math.max(0, reputation - current);
			if (missing < (offers.get(name)?.missing ?? Infinity)) {
				offers.set(name, { name, faction, reputation, current, missing });
			}
		}
	}
	return [...offers.values()];
}

import { NS } from "@ns";
import { INFILTRATORS, listOffers, Offer, REPEATABLE } from "lib/autopilot/offers";
import { report, updateAutopilot } from "lib/autopilot/state";

/** An installation resets the skills, so it waits for this many augmentations. */
const MIN_AUGMENTATIONS = 6;
/** Each purchase makes the next augmentation this much more expensive. */
const PRICE_FACTOR = 1.9;
/** Each augmentation of the infiltrators raises the price and reputation of their others. */
const INFILTRATOR_PRICE_FACTOR = 7;
const INFILTRATOR_REPUTATION_FACTOR = 1.3;
/** Started by the game after the installation. */
const START_SCRIPT = "start.js";

interface Purchase extends Offer {
	price: number;
}

/** Picks what we can afford, most expensive first because the prices rise with each purchase. */
function plan(ns: NS, offers: Offer[]): Purchase[] {
	const { singularity } = ns;
	const owned = new Set(singularity.getOwnedAugmentations(true));
	let money = ns.getServerMoneyAvailable("home");
	let factor = 1;
	let infiltrators = 0;
	const purchases: Purchase[] = [];
	const candidates = offers
		.filter(({ missing }) => missing === 0)
		.map((offer) => ({ ...offer, price: singularity.getAugmentationPrice(offer.name) }))
		.sort((a, b) => b.price - a.price);
	for (const offer of candidates) {
		const isReady = singularity.getAugmentationPrereq(offer.name).every((name) => owned.has(name));
		const isInfiltrator = offer.faction === INFILTRATORS;
		const price =
			offer.price * (isInfiltrator ? INFILTRATOR_PRICE_FACTOR ** infiltrators : factor);
		const reputation = isInfiltrator
			? offer.reputation * INFILTRATOR_REPUTATION_FACTOR ** infiltrators
			: offer.reputation;
		if (!isReady || price > money || reputation > offer.current) continue;
		money -= price;
		factor *= PRICE_FACTOR;
		if (isInfiltrator) infiltrators++;
		purchases.push(offer);
	}
	return purchases;
}

/** Spends the rest of the money on the augmentation that can be bought repeatedly. */
function buyRepeatable(ns: NS): void {
	const { singularity } = ns;
	const factions = ns
		.getPlayer()
		.factions.filter((name) => singularity.getAugmentationsFromFaction(name).includes(REPEATABLE))
		.sort((a, b) => singularity.getFactionRep(b) - singularity.getFactionRep(a));
	if (factions.length === 0) return;
	while (singularity.purchaseAugmentation(factions[0], REPEATABLE));
}

/** Buys augmentations once enough of them are affordable and installs them. */
export async function main(ns: NS): Promise<void> {
	const { singularity } = ns;
	const offers = listOffers(ns);
	const purchases = plan(ns, offers);
	const others = offers.filter(({ faction }) => faction !== INFILTRATORS);
	const isLast = others.length > 0 && others.every((offer) => {
		return purchases.some(({ name }) => name === offer.name);
	});
	const next = others
		.filter(({ missing }) => missing > 0)
		.sort((a, b) => a.missing - b.missing)
		.at(0);
	updateAutopilot(ns, {
		next: next ?? null,
		ready: purchases.map(({ name }) => name),
		needed: MIN_AUGMENTATIONS,
	});
	if (purchases.length < MIN_AUGMENTATIONS && !isLast) return;
	for (const { name, faction } of purchases) {
		if (singularity.purchaseAugmentation(faction, name)) report(ns, `Bought ${name}`);
		else report(ns, `ERROR: Could not buy ${name} from ${faction}`);
	}
	buyRepeatable(ns);
	report(ns, "Installing augmentations");
	// The monitor leaves its window open for the next monitor if it has this name.
	const { monitorWindow } = globalThis as { monitorWindow?: Window };
	if (monitorWindow) monitorWindow.name = "keep";
	singularity.installAugmentations(START_SCRIPT);
}

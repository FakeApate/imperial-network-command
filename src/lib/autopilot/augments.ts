import { NS } from "@ns";
import { INFILTRATORS, listOffers, Offer, REPEATABLE } from "lib/autopilot/offers";
import { report, updateAutopilot } from "lib/autopilot/state";
import { readPortfolio } from "lib/stocks";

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
	/** Prerequisites that we do not have yet. */
	needs: string[];
}

/** Sorts by price, because the prices rise with each purchase. Prerequisites come before. */
function order(purchases: Purchase[]): Purchase[] {
	const rest = [...purchases].sort((a, b) => b.price - a.price);
	const ordered: Purchase[] = [];
	while (rest.length > 0) {
		const index = rest.findIndex(
			({ needs }) => !rest.some((other) => needs.includes(other.name)),
		);
		ordered.push(...rest.splice(Math.max(0, index), 1));
	}
	return ordered;
}

/** Returns whether we have the money and the reputation to buy all of them in this order. */
function isAffordable(purchases: Purchase[], money: number): boolean {
	let total = 0;
	let infiltrators = 0;
	for (const [index, { faction, price, reputation, current }] of purchases.entries()) {
		if (faction !== INFILTRATORS) {
			total += price * PRICE_FACTOR ** index;
			continue;
		}
		if (reputation * INFILTRATOR_REPUTATION_FACTOR ** infiltrators > current) return false;
		total += price * INFILTRATOR_PRICE_FACTOR ** infiltrators;
		infiltrators++;
	}
	return total <= money;
}

/** Picks as many as we can afford, starting with the cheapest. Returns them in buying order. */
function plan(ns: NS, offers: Offer[], money: number): Purchase[] {
	const { singularity } = ns;
	const owned = new Set(singularity.getOwnedAugmentations(true));
	const candidates = offers
		.filter(({ missing }) => missing === 0)
		.map((offer) => ({
			...offer,
			price: singularity.getAugmentationPrice(offer.name),
			needs: singularity.getAugmentationPrereq(offer.name).filter((name) => !owned.has(name)),
		}))
		.sort((a, b) => a.price - b.price);
	let purchases: Purchase[] = [];
	for (const offer of candidates) {
		if (!offer.needs.every((name) => purchases.some((other) => other.name === name))) continue;
		const extended = order([...purchases, offer]);
		if (isAffordable(extended, money)) purchases = extended;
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
	const shares = readPortfolio(ns)?.value ?? 0;
	const purchases = plan(ns, offers, ns.getServerMoneyAvailable("home") + shares);
	const others = offers.filter(({ faction }) => faction !== INFILTRATORS);
	const isLast = others.length > 0 && others.every((offer) => {
		return purchases.some(({ name }) => name === offer.name);
	});
	const next = others
		.filter(({ missing }) => missing > 0)
		.sort((a, b) => a.missing - b.missing)
		.at(0);
	const isReady = purchases.length >= MIN_AUGMENTATIONS || isLast;
	updateAutopilot(ns, {
		next: next ?? null,
		ready: purchases.map(({ name }) => name),
		needed: MIN_AUGMENTATIONS,
		sell: isReady,
	});
	// The shares would be lost, so the next run buys once they are sold.
	if (!isReady || shares > 0) return;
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

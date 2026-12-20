import { NS } from "@ns";

const FILE = "stocks.txt";
/** Script that trades. */
const TRADER = "stocks.js";
/** Number of price changes that show the trend and whether it has turned. */
const TREND = 40;
const RECENT = 12;
/** Fewest price changes for an estimate. */
const MIN_CHANGES = 20;

/** Expected behavior of a stock. */
export interface Estimate {
	/** Chance that the price rises with the next change. */
	chance: number;
	/** Same, but only from the latest changes. */
	recent: number;
	/** Average relative size of a change. */
	volatility: number;
}

/** Prices that are needed for an estimate. */
export const HISTORY_LENGTH = TREND + 1;

function getRisingPart(prices: number[]): number {
	const rises = prices.filter((price, i) => i > 0 && price > prices[i - 1]);
	return rises.length / (prices.length - 1);
}

/** Estimates the behavior from the last prices, oldest first. Returns null if there are too few. */
export function estimate(prices: number[]): Estimate | null {
	const changes = prices.length - 1;
	if (changes < MIN_CHANGES) return null;
	const sizes = prices.slice(1).map((price, i) => Math.abs(price / prices[i] - 1));
	return {
		chance: getRisingPart(prices.slice(-TREND - 1)),
		recent: getRisingPart(prices.slice(-RECENT - 1)),
		volatility: sizes.reduce((sum, size) => sum + size, 0) / changes,
	};
}

/** What the trader owns. */
export interface Portfolio {
	/** Symbol of the biggest position, or null without shares. */
	largest: string | null;
	/** Money from selling all shares now. */
	value: number;
	/** Money paid for the shares. */
	cost: number;
	/** Profit of all sales since the trader started. */
	profit: number;
}

/** Saves the portfolio for the monitor and the autopilot. */
export function writePortfolio(ns: NS, portfolio: Portfolio): void {
	ns.write(FILE, JSON.stringify(portfolio), "w");
}

/** Reads the portfolio. Returns null if the trader is not running. */
export function readPortfolio(ns: NS): Portfolio | null {
	if (!ns.isRunning(TRADER, "home")) return null;
	try {
		return JSON.parse(ns.read(FILE));
	} catch {
		return null;
	}
}

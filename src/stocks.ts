import { NS } from "@ns";
import { readAutopilot } from "lib/autopilot/state";
import { Estimate, estimate, HISTORY_LENGTH, writePortfolio } from "lib/stocks";

/** Buy if the price rises at least this often, sell if it rises less often than that. */
const BUY_CHANCE = 0.63;
const SELL_CHANCE = 0.5;
/** The same for the latest changes, they show first that a trend has turned. */
const BUY_RECENT = 0.5;
const SELL_RECENT = 0.3;
/** The market data is exact, so a weaker trend is enough. */
const BUY_CHANCE_4S = 0.55;
/** The gain of this many changes must cover the difference between buying and selling price. */
const HOLD_CHANGES = 20;
const COMMISSION = 100e3;
/** A smaller purchase is not worth the commission. */
const MIN_PURCHASE = 20e6;
/** Money that is left for the autopilot, for example for programs and training. */
const RESERVE = 400e6;
/** The market data survives an installation. It is bought once this much is left after paying. */
const DATA_PRICE = 25e9;
const DATA_REST = 10e9;

interface Stock {
	symbol: string;
	estimate: Estimate | null;
	shares: number;
	averagePrice: number;
	ask: number;
	bid: number;
}

/** Trades shares in long positions. Follows the trend of the prices, or the market data if bought. */
export async function main(ns: NS): Promise<void> {
	ns.disableLog("ALL");
	const { stock } = ns;
	if (!stock.hasTixApiAccess()) {
		ns.tprint("The trader needs access to the TIX API of the stock exchange");
		return;
	}
	const history = new Map<string, number[]>(stock.getSymbols().map((symbol) => [symbol, []]));
	let profit = 0;

	const read = (symbol: string, hasData: boolean): Stock => {
		const prices = history.get(symbol) ?? [];
		prices.push(stock.getPrice(symbol));
		if (prices.length > HISTORY_LENGTH) prices.shift();
		const [shares, averagePrice] = stock.getPosition(symbol);
		return {
			symbol,
			estimate: hasData
				? {
						chance: stock.getForecast(symbol),
						recent: 1,
						volatility: stock.getVolatility(symbol) / 2,
					}
				: estimate(prices),
			shares,
			averagePrice,
			ask: stock.getAskPrice(symbol),
			bid: stock.getBidPrice(symbol),
		};
	};

	const sell = (item: Stock) => {
		const price = stock.sellStock(item.symbol, item.shares);
		if (price === 0) return;
		const gain = (price - item.averagePrice) * item.shares - COMMISSION;
		profit += gain;
		ns.print(`Sold ${item.symbol}: $${ns.format.number(gain)} profit`);
		item.shares = 0;
	};

	while (true) {
		let hasData = stock.has4SDataTixApi();
		const stocks = [...history.keys()].map((symbol) => read(symbol, hasData));
		const getValue = () => stocks.reduce((sum, { shares, bid }) => sum + shares * bid, 0);

		const { sell: mustSell } = readAutopilot(ns);
		const canBuyData =
			!hasData && getValue() + ns.getServerMoneyAvailable("home") > DATA_PRICE + DATA_REST;
		for (const item of stocks.filter(({ shares }) => shares > 0)) {
			const { chance = 1, recent = 1 } = item.estimate ?? {};
			const isFalling = chance < SELL_CHANCE || recent < SELL_RECENT;
			if (mustSell || canBuyData || isFalling) sell(item);
		}
		if (canBuyData) hasData = stock.purchase4SMarketDataTixApi();

		const minimum = hasData ? BUY_CHANCE_4S : BUY_CHANCE;
		const getGain = ({ estimate }: Stock) =>
			estimate ? estimate.volatility * (2 * estimate.chance - 1) : 0;
		const candidates = stocks
			.filter(({ estimate }) => estimate && estimate.chance >= minimum)
			.filter(({ estimate }) => estimate && estimate.recent >= BUY_RECENT)
			.filter((item) => getGain(item) * HOLD_CHANGES > item.ask / item.bid - 1)
			.sort((a, b) => getGain(b) - getGain(a));
		for (const { symbol, shares, ask } of mustSell ? [] : candidates) {
			const money = ns.getServerMoneyAvailable("home") - RESERVE - COMMISSION;
			const count = Math.min(stock.getMaxShares(symbol) - shares, Math.floor(money / ask));
			if (count * ask < MIN_PURCHASE) continue;
			if (stock.buyStock(symbol, count) > 0) {
				ns.print(`Bought ${symbol} for $${ns.format.number(count * ask)}`);
			}
		}

		const positions = [...history.keys()].map((symbol) => {
			const [shares, averagePrice] = stock.getPosition(symbol);
			const value = shares * stock.getBidPrice(symbol);
			return { symbol, value, cost: shares * averagePrice };
		});
		const largest = positions.reduce((a, b) => (b.value > a.value ? b : a));
		writePortfolio(ns, {
			largest: largest.value > 0 ? largest.symbol : null,
			value: positions.reduce((sum, { value }) => sum + value, 0),
			cost: positions.reduce((sum, { cost }) => sum + cost, 0),
			profit,
		});
		await stock.nextUpdate();
	}
}

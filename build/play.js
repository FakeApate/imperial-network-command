/**
 * Play what scripts in the game cannot do, next to the autopilot (src/autopilot.ts):
 * win $10b in the casino after each installation of augmentations, then infiltrate companies
 * for the reputation that the autopilot needs next, or for money if it needs none.
 * Usage: node build/play.js <minutes>
 * Needs the same as build/infiltrate.js.
 */
const { connect } = require('./gui');
const { infiltrateOnce, runInGame } = require('./infiltrate');
const { playRoulette } = require('./roulette');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const maxFailures = 10;
const casinoLimit = 1e10;
/** Enough for the flight to the casino and the first bets. */
const travelMoney = 1e6;

/** Netscript code that returns what to do next. */
const readPlan = `
  const { next } = JSON.parse(ns.read("autopilot.txt") || "{}");
  return {
    faction: next?.faction ?? null,
    money: ns.getServerMoneyAvailable("home"),
    casino: ns.getMoneySources().sinceInstall.casino,
  };`;

/** Netscript code that opens the casino. */
const openCasino = `
  const inAevum = ns.getPlayer().city === "Aevum" || ns.singularity.travelToCity("Aevum");
  return inAevum && ns.singularity.goToLocation("Iker Molina Casino");`;

async function playOnce(socket) {
  const { faction, money, casino } = runInGame(readPlan);
  if (casino < casinoLimit && money >= travelMoney) {
    if (!runInGame(openCasino)) throw new Error('Could not open the casino.');
    await sleep(500);
    await playRoulette(socket);
    return;
  }
  const isPoor = money < travelMoney;
  console.log(await infiltrateOnce(socket, isPoor ? undefined : (faction ?? undefined)));
}

async function main() {
  const minutes = Number(process.argv[2]);
  if (!(minutes > 0)) throw new Error('Usage: node build/play.js <minutes>');
  const end = Date.now() + minutes * 60_000;
  const socket = await connect();
  let failures = 0;
  try {
    while (Date.now() < end) {
      try {
        await playOnce(socket);
        failures = 0;
      } catch (err) {
        // An installation stops all scripts for a moment and closes the page.
        console.error(err.message);
        if (++failures >= maxFailures) throw new Error('Too many failures in a row.', { cause: err });
        await sleep(5000);
      }
      await sleep(300);
    }
  } finally {
    socket.onclose = null;
    socket.close();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});

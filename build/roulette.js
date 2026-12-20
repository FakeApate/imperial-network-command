/**
 * Beat the roulette table in the Aevum casino. Open the casino page first.
 * The table seeds its random numbers with the time it was opened, so the seed
 * can be found by comparing a few spins with every possible opening time.
 * Usage: node build/roulette.js
 */
const { connect, evaluate, actions } = require('./gui');

const maxBet = 1e7;
const numbers = 37;

/** The game's Wichmann-Hill generator. */
class Rng {
  constructor(s1, s2 = s1, s3 = s1) {
    Object.assign(this, { s1, s2, s3 });
  }
  spin() {
    this.s1 = (171 * this.s1) % 30269;
    this.s2 = (172 * this.s2) % 30307;
    this.s3 = (170 * this.s3) % 30323;
    return Math.floor(((this.s1 / 30269 + this.s2 / 30307 + this.s3 / 30323) % 1) * numbers);
  }
  clone() {
    return new Rng(this.s1, this.s2, this.s3);
  }
}

function fromTime(time) {
  return new Rng((time / 1000) % 30000);
}

/** Advance past a spin, returns false if this generator cannot have produced the result. */
function follow(rng, guess, result) {
  let n = rng.spin();
  if (n === result) return true;
  if (n !== guess) return false;
  // The house sometimes replaces a winning number with the next losing one.
  while (n === guess) n = rng.spin();
  return n === result;
}

/** Runs inside the game page. */
function setBet(bet) {
  const input = document.querySelector('input[type="number"], input[type="text"], input:not([type])');
  if (!input) throw new Error('The bet field is missing.');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(bet));
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Runs inside the game page. */
function readTable() {
  const buttons = [...document.querySelectorAll('td button')];
  if (buttons.length === 0) throw new Error('The roulette table is not open.');
  // The number and the status are the last headings before the table, popups come after it.
  const [number, status] = [...document.querySelectorAll('h4')]
    .filter((el) => el.compareDocumentPosition(buttons[0]) & Node.DOCUMENT_POSITION_FOLLOWING)
    .slice(-2)
    .map((el) => el.innerText.trim());
  return {
    number,
    status,
    banned: document.body.innerText.includes('Alright cheater'),
    ready: !buttons[0].disabled,
    points: Object.fromEntries(
      buttons.map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [el.innerText.trim(), [x + width / 2, y + height / 2]];
      }),
    ),
    money: document.body.innerText.match(/Money\s+\$([\d.]+)([kmbt]?)/)?.slice(1),
  };
}

function parseMoney([amount, suffix]) {
  return Number(amount) * { '': 1, k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[suffix];
}

async function spin(socket, guess, bet) {
  await evaluate(socket, setBet, bet);
  const { points } = await evaluate(socket, readTable);
  await actions.click(socket, ...points[guess]);
  for (let i = 0; i < 50; i++) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const table = await evaluate(socket, readTable);
    if (table.banned) return null;
    if (table.ready && /^(won|lost)/.test(table.status)) {
      return { ...table, result: parseInt(table.number, 10) };
    }
  }
  throw new Error('The spin did not finish.');
}

/** Plays on the open casino page until the casino throws us out. */
async function playRoulette(socket) {
  const before = await evaluate(socket, () => Date.now());
  await actions.click(socket, 'Play roulette');
  await new Promise((resolve) => setTimeout(resolve, 500));
  const after = await evaluate(socket, () => Date.now());
  let candidates = [];
  for (let time = before; time <= after; time++) candidates.push(fromTime(time));

  let confirmed = 0;
  let { money } = await evaluate(socket, readTable);
  for (;;) {
    const known = candidates.length === 1 && confirmed >= 2;
    const guess = known ? candidates[0].clone().spin() : 1;
    const bet = known ? Math.min(maxBet, Math.floor(parseMoney(money) / 2)) : 1;
    const table = await spin(socket, guess, bet);
    if (!table) {
      console.log('Reached the $10b limit, the casino threw us out.');
      return;
    }
    candidates = candidates.filter((rng) => follow(rng, guess, table.result));
    if (candidates.length === 0) throw new Error('No seed matches the results, stopping.');
    if (candidates.length === 1) confirmed++;
    money = table.money;
    console.log(
      `bet $${bet} on ${guess}: ${table.number}, ${table.status}, ` +
        `$${money.join('')}, ${candidates.length} seeds left`,
    );
  }
}

async function main() {
  const socket = await connect();
  try {
    await playRoulette(socket);
  } finally {
    socket.onclose = null;
    socket.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}

module.exports = { Rng, fromTime, follow, playRoulette };

/**
 * Infiltrate companies and win the minigames. Picks the company with the best reward in reach,
 * travels there and repeats until the time is over or a run fails five times in a row.
 * Usage: node build/infiltrate.js <minutes> [faction]
 *   Sells the information, or trades it for reputation if a faction is given.
 * Needs remote.js, the launch option of build/gui.js and the Singularity functions.
 */
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { connect, evaluate, actions, send } = require('./gui');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const maxFailures = 5;
const runTimeout = 300_000;

const arrows = { '\u2191': 'ArrowUp', '\u2193': 'ArrowDown', '\u2190': 'ArrowLeft', '\u2192': 'ArrowRight' };
const virtualKeys = { ' ': 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
const closing = { '(': ')', '[': ']', '{': '}', '<': '>' };
const compliments = new Set(
  (
    'affectionate agreeable bright charming creative determined energetic friendly funny generous ' +
    'polite likable diplomatic helpful giving kind hardworking patient dynamic loyal straightforward'
  ).split(' '),
);

/** Runs in the game as Netscript. Opens the best company and returns its name. */
function chooseCompany(byReputation) {
  return `
    const { city } = ns.getPlayer();
    const canTravel = ns.getServerMoneyAvailable("home") > 1e6;
    const best = ns.infiltration
      .getPossibleLocations()
      .map((place) => ({ ...place, ...ns.infiltration.getInfiltration(place.name) }))
      .filter((place) => place.difficulty < 3.48 && (place.city === city || canTravel))
      .sort((a, b) => b.reward.${byReputation ? 'tradeRep' : 'sellCash'} - a.reward.${byReputation ? 'tradeRep' : 'sellCash'})[0];
    if (!best) return null;
    if (best.city !== city && !ns.singularity.travelToCity(best.city)) return null;
    return ns.singularity.goToLocation(best.name) ? best.name : null;`;
}

function runInGame(code) {
  return JSON.parse(
    execFileSync(process.execPath, [path.join(__dirname, 'ns.js'), code], { encoding: 'utf8' }),
  );
}

/** Runs inside the game page. Returns null when no infiltration is on screen. */
function readGame() {
  const cancel = [...document.querySelectorAll('button')].find((b) =>
    /Cancel Infiltration/i.test(b.innerText),
  );
  if (!cancel) return null;
  let root = cancel.parentElement;
  while (root.parentElement && !/Level\s+\d+/.test(root.innerText)) root = root.parentElement;
  root = root.parentElement ?? root;

  const color = (el) => el && getComputedStyle(el).color;
  const grid = [...root.querySelectorAll('div')].find(
    (el) =>
      getComputedStyle(el).display === 'grid' &&
      el.children.length >= 4 &&
      [...el.children].every((child) => child.tagName === 'P'),
  );
  return {
    text: root.innerText.replace(/\s+/g, ' '),
    lines: root.innerText.split('\n').map((line) => line.trim()).filter(Boolean),
    grid: grid && {
      columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      cells: [...grid.children].map((el) => ({
        text: el.innerText.trim(),
        icon: !!el.querySelector('svg'),
        color: color(el),
      })),
    },
    wireRules: [...root.querySelectorAll('p')]
      .filter((el) => el.innerText.startsWith('Cut '))
      .map((el) => ({ text: el.innerText, color: color(el.querySelector('span')) })),
    symbols: [...root.querySelectorAll('h5 span')].map((el) => el.innerText.trim()).filter(Boolean),
  };
}

/** Returns the keys that close all open brackets. */
function closeBrackets(text) {
  const open = [];
  for (const char of text) {
    if (closing[char]) open.push(char);
    else if (Object.values(closing).includes(char)) open.pop();
  }
  return open.reverse().map((char) => closing[char]);
}

/** Returns the keys that select the given cells one after the other, starting at the top left. */
function selectCells(columns, cells) {
  const keys = [];
  let at = 0;
  for (const cell of cells) {
    if (cell < 0) throw new Error('A symbol is not in the grid.');
    const right = (cell % columns) - (at % columns);
    const down = Math.floor(cell / columns) - Math.floor(at / columns);
    keys.push(...Array(Math.abs(right)).fill(right > 0 ? 'ArrowRight' : 'ArrowLeft'));
    keys.push(...Array(Math.abs(down)).fill(down > 0 ? 'ArrowDown' : 'ArrowUp'), ' ');
    at = cell;
  }
  return keys;
}

/** Returns the numbers of the wires to cut. The first row of the grid holds the numbers. */
function chooseWires({ grid, wireRules }) {
  const columns = grid.cells.filter(({ text }) => /^\d+$/.test(text)).length;
  const wires = new Set();
  for (const rule of wireRules) {
    const number = /number (\d+)/.exec(rule.text);
    if (number) wires.add(Number(number[1]));
    else {
      grid.cells.forEach((cell, i) => {
        if (i >= columns && cell.color === rule.color) wires.add((i % columns) + 1);
      });
    }
  }
  return [...wires].map(String);
}

/** Returns the keys to press now. `state` is empty at the start of each minigame. */
function play(game, state) {
  const { text, lines, grid } = game;
  const after = (title) => lines.slice(lines.findIndex((line) => title.test(line)) + 1);

  if (/something nice/i.test(text)) {
    return [lines.some((line) => compliments.has(line.toLowerCase())) ? ' ' : 'ArrowUp'];
  }
  if (/Enter the Code/i.test(text)) {
    const code = text.match(/[\u2190-\u2193]/g) ?? [];
    state.entered ??= 0;
    return code.length > state.entered ? [arrows[code[state.entered++]]] : [];
  }
  if (/Remember all the mines/.test(text)) {
    state.mines = grid;
    return [];
  }
  if (state.done) return [];
  if (/sentinel/.test(text)) {
    state.done = /Distracted!/.test(text);
    return state.done ? [' '] : [];
  }
  if (/Close the brackets/.test(text)) {
    state.done = true;
    return closeBrackets(after(/Close the brackets/).join(''));
  }
  // An augmentation removes the word "backward" and shows the text in the right direction.
  if (/Type it/.test(text)) {
    state.done = true;
    return [...after(/Type it/)[0]];
  }
  if (/Cut the wires/.test(text) && grid) {
    state.done = true;
    return chooseWires(game);
  }
  if (/Match the symbols/.test(text) && grid) {
    state.done = true;
    const cells = grid.cells.map((cell) => cell.text);
    return selectCells(grid.columns, game.symbols.map((symbol) => cells.indexOf(symbol)));
  }
  if (/mines/i.test(text) && state.mines) {
    state.done = true;
    const { columns, cells } = state.mines;
    return selectCells(columns, cells.flatMap((cell, i) => (cell.icon ? [i] : [])));
  }
  return [];
}

async function press(socket, key) {
  const windowsVirtualKeyCode = virtualKeys[key] ?? key.toUpperCase().charCodeAt(0);
  const event = { key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode };
  await send(socket, 'Input.dispatchKeyEvent', { ...event, type: 'rawKeyDown' });
  await send(socket, 'Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
}

/** Plays until the infiltration on screen ends. */
async function infiltrate(socket) {
  const end = Date.now() + runTimeout;
  let state = {};
  while (Date.now() < end) {
    const game = await evaluate(socket, readGame);
    if (!game || /Infiltration successful/i.test(game.text)) return;
    if (/Get Ready/.test(game.text)) state = {};
    else for (const key of play(game, state)) await press(socket, key);
    await sleep(15);
  }
  throw new Error('The infiltration did not end in time.');
}

/** Runs inside the game page. Returns the position and text of the first matching element. */
function findElement(selector, pattern) {
  const el = [...document.querySelectorAll(selector)].find((el) =>
    new RegExp(pattern).test(el.innerText.trim()),
  );
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const { x, y, width, height } = el.getBoundingClientRect();
  return { x: x + width / 2, y: y + height / 2, text: el.innerText.replace(/\s+/g, ' ').trim() };
}

/** Clicks an element as soon as it is there and returns its text. */
async function clickElement(socket, selector, pattern) {
  for (let i = 0; i < 20; i++) {
    const found = await evaluate(socket, findElement, selector, pattern);
    if (found) {
      await actions.click(socket, found.x, found.y);
      return found.text;
    }
    await sleep(100);
  }
  throw new Error(`Nothing on screen matches ${pattern}.`);
}

/** Takes the reward and returns its description. */
async function takeReward(socket, faction) {
  await sleep(300);
  if (!(await evaluate(socket, findElement, 'button', '^Sell for'))) {
    throw new Error('The infiltration failed.');
  }
  if (!faction) return clickElement(socket, 'button', '^Sell for');
  const list = '[aria-haspopup=listbox], [role=combobox]';
  // Another faction is selected at first.
  await clickElement(socket, list, '');
  await clickElement(socket, '[role=option]', `^${faction}$`);
  await sleep(300);
  const selected = await evaluate(socket, findElement, list, '');
  if (selected?.text !== faction) throw new Error(`Could not select ${faction}.`);
  return clickElement(socket, 'button', '^Trade for');
}

/** Infiltrates the best company once. Returns the company and the reward. */
async function infiltrateOnce(socket, faction) {
  // Closes popups, for example the result of a training.
  await actions.key(socket, 'Escape');
  if (await evaluate(socket, findElement, 'button', '^Cancel$')) {
    await clickElement(socket, 'button', '^Cancel$');
  }
  const company = runInGame(chooseCompany(Boolean(faction)));
  if (!company) throw new Error('No company is in reach.');
  await clickElement(socket, 'button', '^Infiltrate Company$');
  await clickElement(socket, 'button', '^Start$');
  await sleep(300);
  await infiltrate(socket);
  return `${company}: ${await takeReward(socket, faction)}`;
}

async function main() {
  const [minutes, faction] = process.argv.slice(2);
  if (!(Number(minutes) > 0)) {
    throw new Error('Usage: node build/infiltrate.js <minutes> [faction]');
  }
  const end = Date.now() + Number(minutes) * 60_000;
  const socket = await connect();
  let failures = 0;
  try {
    while (Date.now() < end) {
      try {
        console.log(await infiltrateOnce(socket, faction));
        failures = 0;
      } catch (err) {
        console.error(err.message);
        if (++failures >= maxFailures) throw new Error('Too many failures in a row.', { cause: err });
      }
      await sleep(300);
    }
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

module.exports = { closeBrackets, infiltrateOnce, runInGame, selectCells };

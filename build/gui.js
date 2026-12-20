/**
 * Operate the game's GUI. The game must be started with --remote-debugging-port=9222.
 * Usage: node build/gui.js <action> [argument]
 *   terminal "<command>"   run a terminal command and print its output
 *   text                   print the visible text
 *   screenshot <file.png>  save a screenshot, its pixels match the click coordinates
 *   click "<label>"        click the element with exactly this text
 *   click <x> <y>          click a position
 *   type "<text>"          type into the focused field
 *   key <name>             press a key, for example Enter or Escape
 */
const fs = require('node:fs');

const port = 9222;
const keyCodes = { Backspace: 8, Tab: 9, Enter: 13, Escape: 27 };

/** Runs inside the game page. */
async function runInTerminal(command) {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const getInput = () => document.getElementById('terminal-input');
  const getLines = () =>
    [...document.querySelectorAll('#terminal > li')].map((li) => li.innerText);

  const input = getInput();
  if (!input) throw new Error('Open the Terminal tab first: click "Terminal".');
  if (input.disabled) throw new Error('The terminal is busy with another action.');

  // React ignores a plain `input.value = ...`, so use the native setter.
  const proto = Object.getPrototypeOf(input);
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, command);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

  // Done when the input is enabled again and the output stopped changing.
  let previous;
  let current;
  do {
    previous = current;
    await sleep(300);
    if (!getInput()) return '(command sent, it closed the Terminal tab)';
    current = getLines().join('\n');
  } while (getInput().disabled || current !== previous);

  const lines = getLines();
  const start = lines.findLastIndex((line) => line.endsWith(`]> ${command}`));
  return lines.slice(start + 1).join('\n');
}

/** Runs inside the game page. */
function findByLabel(label) {
  const matches = [...document.body.querySelectorAll('*')].filter(
    (el) =>
      el.checkVisibility({ visibilityProperty: true }) &&
      [el.innerText?.trim(), el.ariaLabel, el.placeholder].includes(label),
  );
  // Parents share the text of their only child, so keep the innermost elements.
  const targets = matches.filter((el) => !matches.some((m) => m !== el && el.contains(m)));
  if (targets.length === 0) throw new Error(`Nothing on screen is labelled "${label}".`);
  if (targets.length === 1) {
    if (targets[0].closest(':disabled')) throw new Error(`"${label}" is disabled.`);
    targets[0].scrollIntoView({ block: 'nearest' });
  }
  const points = targets.map((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return [Math.round(x + width / 2), Math.round(y + height / 2)];
  });
  if (points.length > 1) {
    throw new Error(`"${label}" is ambiguous, click a position: ${points.join(' | ')}`);
  }
  return points[0];
}

async function connect() {
  const response = await fetch(`http://127.0.0.1:${port}/json/list`).catch((err) => {
    throw new Error(
      `No debugging port. Start the game with --remote-debugging-port=${port}.`,
      { cause: err },
    );
  });
  const pages = await response.json();
  const page = pages.find((p) => p.type === 'page' && p.title.startsWith('Bitburner'));
  if (!page) throw new Error(`No Bitburner page found on port ${port}.`);

  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('The debugging connection failed.'));
  });
  return socket;
}

/** Send one DevTools command. Calls must not overlap. */
function send(socket, method, params = {}) {
  return new Promise((resolve, reject) => {
    socket.onmessage = ({ data }) => {
      const { result, error } = JSON.parse(data);
      if (error) reject(new Error(`${method}: ${error.message}`));
      else resolve(result);
    };
    socket.onclose = () => reject(new Error('The game closed the debugging connection.'));
    socket.send(JSON.stringify({ id: 1, method, params }));
  });
}

async function evaluate(socket, fn, ...args) {
  const { result, exceptionDetails } = await send(socket, 'Runtime.evaluate', {
    expression: `(${fn})(...${JSON.stringify(args)})`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails) {
    throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  }
  return result.value;
}

const actions = {
  terminal: (socket, command) => evaluate(socket, runInTerminal, command),
  text: (socket) => evaluate(socket, () => document.body.innerText),
  async screenshot(socket, file) {
    const [width, height, ratio] = await evaluate(socket, () => [
      innerWidth,
      innerHeight,
      devicePixelRatio,
    ]);
    const { data } = await send(socket, 'Page.captureScreenshot', {
      clip: { x: 0, y: 0, width, height, scale: 1 / ratio },
    });
    fs.writeFileSync(file, data, 'base64');
    return `Saved ${file} (${width}x${height})`;
  },
  async click(socket, label, yText) {
    const [x, y] =
      yText === undefined
        ? await evaluate(socket, findByLabel, label)
        : [Number(label), Number(yText)];
    const event = { x, y, button: 'left', clickCount: 1 };
    await send(socket, 'Input.dispatchMouseEvent', { ...event, type: 'mouseMoved', button: 'none' });
    await send(socket, 'Input.dispatchMouseEvent', { ...event, type: 'mousePressed' });
    await send(socket, 'Input.dispatchMouseEvent', { ...event, type: 'mouseReleased' });
    return `Clicked ${x},${y}`;
  },
  async type(socket, text) {
    await send(socket, 'Input.insertText', { text });
    return 'Typed';
  },
  async key(socket, key) {
    const event = { key, code: key, windowsVirtualKeyCode: keyCodes[key] };
    const text = key === 'Enter' ? '\r' : undefined;
    await send(socket, 'Input.dispatchKeyEvent', { ...event, type: 'keyDown', text });
    await send(socket, 'Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
    return `Pressed ${key}`;
  },
};

async function main() {
  const [name, ...args] = process.argv.slice(2);
  if (!Object.hasOwn(actions, name ?? '') || (name !== 'text' && !args[0])) {
    throw new Error(`Usage: node build/gui.js <${Object.keys(actions).join('|')}> [argument]`);
  }
  const socket = await connect();
  try {
    console.log(await actions[name](socket, ...args));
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

module.exports = { connect, evaluate, actions, send };

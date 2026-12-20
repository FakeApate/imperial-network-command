/**
 * Run Netscript code in the game and print the returned value as JSON.
 * Usage: node build/ns.js "return ns.getHostname()", or pass the code on stdin.
 * The game must be running remote.js (src/remote.ts).
 */
const fs = require('node:fs');
const http = require('node:http');

const port = 12526;
const url = `http://127.0.0.1:${port}`;

const code = process.argv[2] ?? fs.readFileSync(0, 'utf8');
if (!code.trim()) {
  console.error('Usage: node build/ns.js "<code>"');
  process.exit(1);
}

const script = `export async function main(ns) {
  const send = (body) => fetch("${url}", { method: "POST", body: JSON.stringify(body) });
  let finished = false;
  ns.atExit(() => {
    if (!finished) send({ error: "The script was killed." });
    finished = true;
  });
  let reply;
  try {
    reply = { value: await (async () => {
${code}
    })() };
  } catch (err) {
    reply = { error: String(err?.stack ?? err) };
  }
  if (finished) return;
  finished = true;
  await send(reply);
}
`;

let sent = false;
const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Connection', 'close');
  if (req.method !== 'POST') {
    res.end(sent ? '' : script);
    sent = true;
    clearTimeout(timeout);
    return;
  }
  let body = '';
  for await (const chunk of req) body += chunk;
  res.end();
  server.close();
  const { value, error } = JSON.parse(body);
  if (error) {
    console.error(error);
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify(value, null, 2) ?? '(no return value)');
  }
});
server.on('error', (err) => {
  console.error(`Cannot listen on port ${port}: ${err.message}`);
  process.exit(1);
});
const timeout = setTimeout(() => {
  console.error('The game did not answer. Is remote.js running on home?');
  process.exit(1);
}, 5000);
server.listen(port, '127.0.0.1');

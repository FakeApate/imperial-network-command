# Imperial Network Command

A live dashboard and automation scripts for [Bitburner](https://github.com/bitburner-official/bitburner-src),
a single-player programming game.

![The overview page with money, income, the autopilot, RAM, an IPvGO game, targets and background jobs](docs/overview.gif)

The monitor opens in its own window and updates every second. It has five pages:

- **Overview**: money, hacking income, RAM by job, the IPvGO board, the state of every target,
  the next steps and switches for the background jobs. Click the board to see the results.
- **Tasks**: RAM use of every server and all running scripts, with a filter and sorting.
- **Darknet**: servers that are not cracked yet, and a reader for all files and logs found there.
- **Stats**: number of resets, the current BitNode and all multipliers.
- **Settings**: limits for hacking, idle RAM and buying servers.

Press `Edit` to move and resize the panels on a grid. The game remembers the layout.

Everything here runs inside the game. The servers are fictional, nothing touches a real network.

## Install

Requires [Node.js](https://nodejs.org) and Bitburner 3. Tested with the Steam version only.

```sh
git clone https://github.com/FakeApate/imperial-network-command.git
cd imperial-network-command
npm install
npm run watch
```

In the game, open `Options` -> `Remote API`, enter port `12525` and press `Connect`. Save a file in
`src/` to push it to the game, or use the option below to push all files when the game connects:

```json
"pushAllOnConnection": true
```

It is in `filesync.json` and off by default. Files with the same name in the game are overwritten.

## Usage

Run this in the terminal of the game:

```sh
run start.js
```

It starts the monitor, the manager, the contract solver and `remote.js`. Together they need about
83 GB of free RAM on home. In BitNode 4 or with Source-File 4 it also starts the autopilot.
The trader and the IPvGO player start too if there is enough RAM. The manager uses all free RAM on every rooted server.

Each script also runs on its own:

| Script | RAM | Purpose |
|---|---|---|
| `monitor.js` | 42.5 GB | Shows the monitor. Run it again to apply a new version in the open window. |
| `manager.js` | 17.05 GB | Roots servers, hacks in batches, buys servers, uses idle RAM to share and train. |
| `autopilot.js` | 2.7 GB + 33.2 GB | Buys programs and home RAM, joins factions and works for them, trains, buys and installs augmentations. Needs the Singularity functions, the RAM is for BitNode 4. |
| `contracts.js` | 20 GB | Solves coding contracts. |
| `stocks.js` | 26.3 GB | Trades shares and buys the market data once it can afford it. Needs access to the TIX API ($5.2b with the account). |
| `go.js [opponent] [size]` | 9.7 GB | Plays IPvGO until stopped. |
| `darknet.js` | 3.6 GB | Cracks darknet servers, opens their caches, records files and logs and trains charisma. Promotes the stock that the trader owns. Needs `DarkscapeNavigator.exe`, started by the autopilot. |
| `deploy.js <target>` | 4.9 GB | Fills all rooted servers except home with simple hacking scripts. |
| `remote.js` | 2.7 GB | Runs code that `build/ns.js` sends from the computer. |

## Configuration

Change the settings in the monitor. They are saved as JSON in `settings.txt` on home.

| Key | Type | Default | Description |
|---|---|---|---|
| `hack` | boolean | `true` | Hack the targets. Running jobs still finish after it is turned off. |
| `root` | boolean | `true` | Gain root access on new servers. |
| `steal` | number | `0.25` | Part of the money that each batch steals. |
| `maxBatches` | number | `1500` | Limit of running batches for all targets. |
| `share` | boolean | `true` | Share RAM to raise the reputation gain. |
| `sharePart` | number | `0.1` | Part of the idle RAM that is shared. |
| `train` | boolean | `true` | Train the hacking skill with idle RAM. |
| `trainPart` | number | `0.75` | Part of the idle RAM that trains the hacking skill. |
| `buyServers` | boolean | `true` | Buy and upgrade cloud servers. |
| `buyBudget` | number | `0.1` | Largest part of the money that a single purchase may cost. |

## Development

`npm run watch` compiles `src/` to `dist/` and pushes changed files to the game. The game sends its
API types back as `NetscriptDefinitions.d.ts` when it connects.

Check a change:

```sh
npx tsc --noEmit
npx eslint src
```

There is no test suite. Verify the behavior in the game.

Three scripts control the game from the computer. `build/ns.js` needs `remote.js` running in the game:

```sh
node build/ns.js "return ns.scan()"
```

`build/gui.js` needs the launch option `--remote-debugging-port=9222`, which lets any program on the
computer control the game:

```sh
node build/gui.js screenshot game.png
```

`build/infiltrate.js` wins infiltrations for the given minutes. It sells the information, or trades
it for reputation if a faction is given. It needs both scripts above and the Singularity functions
(BitNode 4 or Source-File 4):

```sh
node build/infiltrate.js 10 "CyberSec"
```

`build/play.js` runs next to the autopilot. It wins $10b in the casino after each installation of
augmentations and infiltrates for the faction that the autopilot needs next:

```sh
node build/play.js 60
```

## License

MIT License. See [LICENSE](LICENSE).

The license does not cover third-party code. The build setup and `src/lib/react.ts` come from
[bitburner-official/typescript-template](https://github.com/bitburner-official/typescript-template),
which has no license.

import { NS } from "@ns";
import { MONITOR_STYLE } from "lib/monitorStyle";
import { findServers } from "lib/network";
import React, { ReactDOM } from "lib/react";
import { readSettings, Settings, writeSettings } from "lib/settings";

const REFRESH_MS = 1000;
/** How often clicks are checked between two refreshes. */
const CLICK_CHECK_MS = 100;
const BAR_MS = 5000;
const BAR_COUNT = 60;

/** Script and color per kind of worker. The colors are tested for color blindness on black. */
const WORKERS = {
	Hack: { script: "lib/batch/hack.js", color: "#3987e5" },
	Grow: { script: "lib/batch/grow.js", color: "#199e70" },
	Weaken: { script: "lib/batch/weaken.js", color: "#c98500" },
	Share: { script: "share.js", color: "#9085e9" },
};
type Worker = keyof typeof WORKERS;
const WORKER_NAMES = Object.keys(WORKERS) as Worker[];
const OTHER_COLOR = "#888";
const MONEY_COLOR = "#d9c3be";

const STEAL_OPTIONS = [0.1, 0.25, 0.5, 0.75, 0.9];
const RESTARTS = [
	{ name: "Manager", script: "manager.js" },
	{ name: "Contract solver", script: "contracts.js" },
];

/** Queues an action for the main loop, because ns must not be used in a click handler. */
type Act = (action: (ns: NS) => void) => void;

type Threads = Record<Worker, number>;

interface Part {
	name: string;
	value: number;
	color: string;
}

interface Target {
	host: string;
	money: number;
	maxMoney: number;
	extraSecurity: number;
	threads: Threads;
}

interface Snapshot {
	facts: [string, string][];
	/** Hacking income per second, oldest bar first. */
	income: number[];
	ram: Part[];
	maxRam: number;
	targets: Target[];
	messages: string[];
	settings: Settings;
}

function sum(values: number[]): number {
	return values.reduce((total, value) => total + value, 0);
}

function noThreads(): Threads {
	return { Hack: 0, Grow: 0, Weaken: 0, Share: 0 };
}

/** Adds up the worker threads of all servers, in total and per target. */
function countWorkers(ns: NS, hosts: string[]): { total: Threads; targets: Map<string, Threads> } {
	const total = noThreads();
	const targets = new Map<string, Threads>();
	for (const { filename, threads, args } of hosts.flatMap((host) => ns.ps(host))) {
		const worker = WORKER_NAMES.find((name) => WORKERS[name].script === filename);
		if (!worker) continue;
		total[worker] += threads;
		if (worker === "Share") continue;
		const target = String(args[0]);
		const counts = targets.get(target) ?? noThreads();
		counts[worker] += threads;
		targets.set(target, counts);
	}
	return { total, targets };
}

function takeSnapshot(ns: NS, income: number[]): Snapshot {
	const hosts = ["home", ...findServers(ns)];
	const rooted = hosts.filter((host) => ns.hasRootAccess(host));
	const { total, targets } = countWorkers(ns, rooted);
	const ram: Part[] = WORKER_NAMES.map((name) => ({
		name,
		value: total[name] * ns.getScriptRam(WORKERS[name].script),
		color: WORKERS[name].color,
	}));
	const used = sum(rooted.map((host) => ns.getServerUsedRam(host)));
	ram.push({
		name: "Other",
		value: Math.max(0, used - sum(ram.map((part) => part.value))),
		color: OTHER_COLOR,
	});
	return {
		facts: [
			["Money", `$${ns.format.number(ns.getServerMoneyAvailable("home"))}`],
			["Income", `$${ns.format.number(sum(income) / Math.max(1, income.length))}/s`],
			["Hacking", String(ns.getHackingLevel())],
			["Rooted", `${rooted.length}/${hosts.length}`],
			["Share boost", `+${ns.format.number((ns.getSharePower() - 1) * 100, 1)}%`],
		],
		income,
		ram,
		maxRam: sum(rooted.map((host) => ns.getServerMaxRam(host))),
		targets: [...targets]
			.map(([host, threads]) => ({
				host,
				money: ns.getServerMoneyAvailable(host),
				maxMoney: ns.getServerMaxMoney(host),
				extraSecurity: ns.getServerSecurityLevel(host) - ns.getServerMinSecurityLevel(host),
				threads,
			}))
			.sort((a, b) => b.maxMoney - a.maxMoney),
		messages: ns.isRunning("contracts.js", "home")
			? ns.getScriptLogs("contracts.js", "home").slice(-3)
			: ["contracts.js is not running"],
		settings: readSettings(ns),
	};
}

/** Stops a script on home and starts it again. */
function restart(ns: NS, script: string): void {
	ns.scriptKill(script, "home");
	if (ns.run(script) === 0) ns.tprint(`ERROR: Could not start ${script}`);
}

function Button(props: { label: string; active?: boolean; onClick: () => void }) {
	return (
		<button aria-pressed={props.active} onClick={props.onClick}>
			{props.label}
		</button>
	);
}

function renderControls(settings: Settings, act: Act) {
	const change = (changes: Partial<Settings>) =>
		act((ns) => writeSettings(ns, { ...readSettings(ns), ...changes }));
	return (
		<div className="panel controls">
			<div className="group">
				<span className="label">Steal per batch</span>
				{STEAL_OPTIONS.map((steal) => (
					<Button
						key={steal}
						label={`${steal * 100}%`}
						active={settings.steal === steal}
						onClick={() => change({ steal })}
					/>
				))}
			</div>
			<div className="group">
				<span className="label">Share RAM</span>
				<Button label="On" active={settings.share} onClick={() => change({ share: true })} />
				<Button
					label="Off"
					active={!settings.share}
					onClick={() => change({ share: false })}
				/>
			</div>
			<div className="group">
				<span className="label">Restart</span>
				{RESTARTS.map(({ name, script }) => (
					<Button
						key={script}
						label={name}
						onClick={() => act((ns) => restart(ns, script))}
					/>
				))}
			</div>
		</div>
	);
}

function StackedBar({ parts, max }: { parts: Part[]; max: number }) {
	return (
		<div className="bar">
			{parts
				.filter((part) => part.value > 0)
				.map(({ name, value, color }) => (
					<div
						key={name}
						title={name}
						style={{ width: `${(value / max) * 100}%`, background: color }}
					/>
				))}
		</div>
	);
}

function renderRam(ns: NS, parts: Part[], max: number) {
	const used = sum(parts.map((part) => part.value));
	return (
		<div className="panel">
			<div className="row label" style={{ marginBottom: 6 }}>
				<span>RAM</span>
				<span>
					{ns.format.ram(used, 1)} of {ns.format.ram(max, 1)} used
				</span>
			</div>
			<StackedBar parts={parts} max={max} />
			<div className="legend">
				{parts.map(({ name, value, color }) => (
					<span key={name}>
						<span style={{ color }}>&#9632;</span> {name} {ns.format.ram(value, 1)}
					</span>
				))}
			</div>
		</div>
	);
}

function renderIncome(ns: NS, income: number[]) {
	const max = Math.max(1, ...income);
	const minutes = (BAR_COUNT * BAR_MS) / 60_000;
	return (
		<div className="panel">
			<div className="row label">
				<span>Hacking income, last {minutes} minutes</span>
				<span>Peak ${ns.format.number(max)}/s</span>
			</div>
			<div className="chart">
				{income.map((value, i) => (
					<div
						key={i}
						title={`$${ns.format.number(value)}/s`}
						style={{
							flex: `0 0 calc(${100 / BAR_COUNT}% - 2px)`,
							height: `${(value / max) * 100}%`,
							background: WORKERS.Hack.color,
						}}
					/>
				))}
			</div>
		</div>
	);
}

function renderTargets(ns: NS, targets: Target[]) {
	const workers = WORKER_NAMES.filter((name) => name !== "Share");
	const countAll = (target: Target) => sum(workers.map((name) => target.threads[name]));
	const maxThreads = Math.max(1, ...targets.map(countAll));
	return (
		<div className="panel">
			<table>
				<thead>
					<tr>
						<th>Target</th>
						<th>State</th>
						<th style={{ width: "22%" }}>Money</th>
						<th className="right">Of max</th>
						<th className="right">Security</th>
						<th style={{ width: "25%" }}>Threads</th>
						<th></th>
					</tr>
				</thead>
				<tbody>
					{targets.map((target) => (
						<tr key={target.host}>
							<td>{target.host}</td>
							<td>
								{target.threads.Hack > 0 ? (
									<span className="state hacking">hacking</span>
								) : (
									<span className="state">preparing</span>
								)}
							</td>
							<td>
								<StackedBar
									parts={[{ name: "Money", value: target.money, color: MONEY_COLOR }]}
									max={target.maxMoney}
								/>
							</td>
							<td className="right">
								{ns.format.percent(target.money / target.maxMoney, 0)} of $
								{ns.format.number(target.maxMoney, 1)}
							</td>
							<td className="right">+{target.extraSecurity.toFixed(1)}</td>
							<td>
								<StackedBar
									parts={workers.map((name) => ({
										name,
										value: target.threads[name],
										color: WORKERS[name].color,
									}))}
									max={maxThreads}
								/>
							</td>
							<td className="right">
								{ns.format.number(countAll(target), 1, 1000, true)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function render(ns: NS, snapshot: Snapshot, act: Act) {
	const { facts, income, ram, maxRam, targets, messages, settings } = snapshot;
	const hacking = targets.filter((target) => target.threads.Hack > 0).length;
	return (
		<>
			<header>
				<b>Imperial Network Command</b>
				<span>
					{hacking} targets under attack, {targets.length - hacking} in preparation
				</span>
			</header>
			<div className="panel row">
				{facts.map(([name, value]) => (
					<div key={name}>
						<div className="label">{name}</div>
						<div className="value">{value}</div>
					</div>
				))}
			</div>
			{renderControls(settings, act)}
			{renderIncome(ns, income)}
			{renderRam(ns, ram, maxRam)}
			{renderTargets(ns, targets)}
			<div className="panel">
				<div className="label">Latest coding contracts</div>
				{messages.length === 0 && <div>None yet</div>}
				{messages.map((message, i) => (
					<div key={i}>{message}</div>
				))}
			</div>
		</>
	);
}

/** Copies the font rules of the game, a new window does not have them. */
function getGameFonts(): string {
	return [...globalThis.document.styleSheets]
		.flatMap((sheet) => [...sheet.cssRules])
		.filter((rule) => rule instanceof CSSFontFaceRule)
		.map((rule) => rule.cssText)
		.join("\n");
}

/** Opens an empty game window. Returns null if the game blocks it or it does not load. */
async function openWindow(ns: NS): Promise<Window | null> {
	// The game only allows windows for its own files, so this opens a small one and replaces it.
	const address = new URL("dist/OFL.txt", globalThis.location.href).href;
	const popup = globalThis.open(address, "monitor", "popup,width=1020,height=900");
	for (let i = 0; popup && i < 50; i++) {
		await ns.sleep(100);
		if (popup.location.href !== address || popup.document.readyState !== "complete") continue;
		popup.document.title = "Monitor";
		popup.document.body.textContent = "";
		const style = popup.document.createElement("style");
		style.textContent = getGameFonts() + MONITOR_STYLE;
		popup.document.head.append(style);
		return popup;
	}
	popup?.close();
	return null;
}

/** Shows all running work live in a separate window and changes the settings, until it is closed. */
export async function main(ns: NS): Promise<void> {
	ns.disableLog("ALL");
	const popup = await openWindow(ns);
	if (!popup) {
		ns.tprint("ERROR: Could not open the monitor window");
		return;
	}
	ns.atExit(() => popup.close());

	const earned = () => ns.getMoneySources().sinceInstall.hacking;
	const income: number[] = [];
	const actions: ((ns: NS) => void)[] = [];
	let barMoney = earned();
	let barTime = Date.now();
	while (!popup.closed) {
		const snapshot = takeSnapshot(ns, income);
		ReactDOM.render(
			render(ns, snapshot, (action) => actions.push(action)),
			popup.document.body,
		);
		const refreshAt = Date.now() + REFRESH_MS;
		while (Date.now() < refreshAt && actions.length === 0) await ns.sleep(CLICK_CHECK_MS);
		for (const action of actions.splice(0)) action(ns);
		const elapsed = Date.now() - barTime;
		if (elapsed < BAR_MS) continue;
		const now = earned();
		income.push(((now - barMoney) / elapsed) * 1000);
		if (income.length > BAR_COUNT) income.shift();
		barMoney = now;
		barTime = Date.now();
	}
}

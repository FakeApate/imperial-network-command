import { NS } from "@ns";
import { findServers } from "lib/network";
import React, { ReactDOM } from "lib/react";

const REFRESH_MS = 1000;
/** Income is summed over this many refreshes per bar. */
const BAR_REFRESHES = 5;
const BAR_COUNT = 60;
const CHART_HEIGHT = 70;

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
const TRACK_COLOR = "#222";
const MUTED_COLOR = "#aaa";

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
	};
}

function StackedBar({ parts, max }: { parts: Part[]; max: number }) {
	return (
		<div style={{ display: "flex", gap: 2, height: 10, background: TRACK_COLOR }}>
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

function renderLegend(ns: NS, parts: Part[]) {
	return (
		<div style={{ display: "flex", gap: 16, margin: "4px 0 12px", color: MUTED_COLOR }}>
			{parts.map(({ name, value, color }) => (
				<span key={name}>
					<span style={{ color }}>&#9632;</span> {name} {ns.format.ram(value, 1)}
				</span>
			))}
		</div>
	);
}

function renderIncome(ns: NS, income: number[]) {
	const max = Math.max(1, ...income);
	const minutes = (BAR_COUNT * BAR_REFRESHES * REFRESH_MS) / 60_000;
	return (
		<div style={{ marginBottom: 12 }}>
			<div style={{ display: "flex", justifyContent: "space-between", color: MUTED_COLOR }}>
				<span>Hacking income, last {minutes} minutes</span>
				<span>peak ${ns.format.number(max)}/s</span>
			</div>
			<div
				style={{
					display: "flex",
					justifyContent: "flex-end",
					alignItems: "flex-end",
					gap: 2,
					height: CHART_HEIGHT,
					borderBottom: `1px solid ${MUTED_COLOR}`,
				}}
			>
				{income.map((value, i) => (
					<div
						key={i}
						title={`$${ns.format.number(value)}/s`}
						style={{
							flex: `0 0 calc(${100 / BAR_COUNT}% - 2px)`,
							height: `${(value / max) * 100}%`,
							background: WORKERS.Hack.color,
							borderRadius: "3px 3px 0 0",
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
	const cell = { padding: "1px 12px 1px 0", whiteSpace: "nowrap" } as const;
	const right = { ...cell, textAlign: "right" } as const;
	return (
		<table style={{ width: "100%", borderCollapse: "collapse" }}>
			<thead>
				<tr style={{ color: MUTED_COLOR, textAlign: "left" }}>
					<th style={cell}>Target</th>
					<th style={cell}>State</th>
					<th style={{ ...cell, width: "22%" }}>Money</th>
					<th style={right}>of max</th>
					<th style={right}>Security</th>
					<th style={{ ...cell, width: "25%" }}>Threads</th>
					<th style={right}></th>
				</tr>
			</thead>
			<tbody>
				{targets.map((target) => (
					<tr key={target.host}>
						<td style={cell}>{target.host}</td>
						<td style={{ ...cell, color: MUTED_COLOR }}>
							{target.threads.Hack > 0 ? "hacking" : "preparing"}
						</td>
						<td style={cell}>
							<StackedBar
								parts={[{ name: "Money", value: target.money, color: MUTED_COLOR }]}
								max={target.maxMoney}
							/>
						</td>
						<td style={right}>
							{ns.format.percent(target.money / target.maxMoney, 0)} of $
							{ns.format.number(target.maxMoney, 1)}
						</td>
						<td style={right}>+{target.extraSecurity.toFixed(1)}</td>
						<td style={cell}>
							<StackedBar
								parts={workers.map((name) => ({
									name,
									value: target.threads[name],
									color: WORKERS[name].color,
								}))}
								max={maxThreads}
							/>
						</td>
						<td style={right}>{ns.format.number(countAll(target), 1, 1000, true)}</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}

function render(ns: NS, snapshot: Snapshot) {
	const { facts, income, ram, maxRam, targets, messages } = snapshot;
	const used = sum(ram.map((part) => part.value));
	return (
		<div style={{ fontSize: 13, lineHeight: 1.4, color: "#ddd" }}>
			<div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
				{facts.map(([name, value]) => (
					<div key={name}>
						<div style={{ color: MUTED_COLOR }}>{name}</div>
						<div style={{ fontSize: 20, color: "#fff" }}>{value}</div>
					</div>
				))}
			</div>
			{renderIncome(ns, income)}
			<div style={{ color: MUTED_COLOR }}>
				RAM, {ns.format.ram(used, 1)} of {ns.format.ram(maxRam, 1)} used
			</div>
			<StackedBar parts={ram} max={maxRam} />
			{renderLegend(ns, ram)}
			{renderTargets(ns, targets)}
			<div style={{ color: MUTED_COLOR, marginTop: 12 }}>Latest coding contracts</div>
			{messages.length === 0 && <div>None yet</div>}
			{messages.map((message, i) => (
				<div key={i}>{message}</div>
			))}
		</div>
	);
}

/** Opens an empty game window. Returns null if the game blocks it or it does not load. */
async function openWindow(ns: NS): Promise<Window | null> {
	// The game only allows windows for its own files, so this opens a small one and replaces it.
	const address = new URL("dist/OFL.txt", globalThis.location.href).href;
	const popup = globalThis.open(address, "monitor", "popup,width=900,height=680");
	for (let i = 0; popup && i < 50; i++) {
		await ns.sleep(100);
		if (popup.location.href !== address || popup.document.readyState !== "complete") continue;
		popup.document.title = "Monitor";
		popup.document.body.textContent = "";
		popup.document.body.style.cssText =
			"margin: 0; padding: 16px; background: #000; font-family: 'JetBrains Mono', monospace";
		return popup;
	}
	popup?.close();
	return null;
}

/** Shows income, RAM use and all hacking targets live in a separate window, until it is closed. */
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
	let barStart = earned();
	for (let refresh = 1; !popup.closed; refresh++) {
		ReactDOM.render(render(ns, takeSnapshot(ns, income)), popup.document.body);
		await ns.sleep(REFRESH_MS);
		if (refresh % BAR_REFRESHES > 0) continue;
		const now = earned();
		income.push((now - barStart) / ((BAR_REFRESHES * REFRESH_MS) / 1000));
		if (income.length > BAR_COUNT) income.shift();
		barStart = now;
	}
}

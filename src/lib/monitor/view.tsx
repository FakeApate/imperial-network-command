import { NS } from "@ns";
import { BAR_COUNT, BAR_MS } from "lib/income";
import { Snapshot, sum, Target, WORKERS } from "lib/monitor/model";
import React from "lib/react";
import { Settings } from "lib/settings";

/** The colors are tested for color blindness on the dark background. */
const COLORS = {
	Hack: "#dc3024",
	Grow: "#d08f25",
	Weaken: "#a83f78",
	Share: "#8a7fd0",
	Other: "#8c7a76",
};
const MONEY_COLOR = "#d9c3be";
const STEAL_OPTIONS = [0.1, 0.25, 0.5, 0.75, 0.9];
const RESTARTS = [
	{ name: "Manager", script: "manager.js" },
	{ name: "Contract solver", script: "contracts.js" },
];

/** What the user asked for by clicking a button. */
export type Action =
	| { type: "change"; settings: Partial<Settings> }
	| { type: "restart"; script: string };

type Dispatch = (action: Action) => void;
type Format = NS["format"];

interface Part {
	name: string;
	value: number;
	color: string;
}

function getState({ threads }: Target): "hacking" | "preparing" | "waiting" {
	if (threads.Hack > 0) return "hacking";
	return threads.Grow + threads.Weaken > 0 ? "preparing" : "waiting";
}

function Button(props: { label: string; active?: boolean; onClick: () => void }) {
	return (
		<button aria-pressed={props.active} onClick={props.onClick}>
			{props.label}
		</button>
	);
}

function Controls({ settings, dispatch }: { settings: Settings; dispatch: Dispatch }) {
	const change = (settings: Partial<Settings>) => dispatch({ type: "change", settings });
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
						onClick={() => dispatch({ type: "restart", script })}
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
						style={{
							// Whole cells only, and at least one to show that there is something.
							width: `max(var(--cell), round(${(value / max) * 100}%, var(--cell)))`,
							background: color,
						}}
					/>
				))}
		</div>
	);
}

function Ram({ snapshot, format }: { snapshot: Snapshot; format: Format }) {
	const { ram, maxRam: max } = snapshot;
	const parts = ([...WORKERS, "Other"] as const).map((name) => ({
		name,
		value: ram[name],
		color: COLORS[name],
	}));
	const used = sum(parts.map((part) => part.value));
	return (
		<div className="panel">
			<div className="row label" style={{ marginBottom: 6 }}>
				<span>RAM</span>
				<span>
					{format.ram(used, 1)} of {format.ram(max, 1)} used
				</span>
			</div>
			<StackedBar parts={parts} max={max} />
			<div className="legend">
				{parts.map(({ name, value, color }) => (
					<span key={name}>
						<span style={{ color }}>&#9632;</span> {name} {format.ram(value, 1)}
					</span>
				))}
			</div>
		</div>
	);
}

function Income({ income, format }: { income: number[]; format: Format }) {
	const max = Math.max(1, ...income);
	const columns = [...Array<number>(BAR_COUNT - income.length).fill(0), ...income];
	const minutes = (BAR_COUNT * BAR_MS) / 60_000;
	return (
		<div className="panel">
			<div className="row label">
				<span>Hacking income, last {minutes} minutes</span>
				<span>Peak ${format.number(max)}/s</span>
			</div>
			<div className="chart">
				{columns.map((value, i) => (
					<div key={i} title={`$${format.number(value)}/s`}>
						<div style={{ height: `round(${(value / max) * 100}%, var(--cell))` }} />
					</div>
				))}
			</div>
		</div>
	);
}

function Targets({ targets, format }: { targets: Target[]; format: Format }) {
	const workers = WORKERS.filter((name) => name !== "Share");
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
								<span className={`state ${getState(target)}`}>{getState(target)}</span>
							</td>
							<td>
								<StackedBar
									parts={[{ name: "Money", value: target.money, color: MONEY_COLOR }]}
									max={target.maxMoney}
								/>
							</td>
							<td className="right">
								{format.percent(target.money / target.maxMoney, 0)} of $
								{format.number(target.maxMoney, 1)}
							</td>
							<td className="right">+{target.extraSecurity.toFixed(1)}</td>
							<td>
								<StackedBar
									parts={workers.map((name) => ({
										name,
										value: target.threads[name],
										color: COLORS[name],
									}))}
									max={maxThreads}
								/>
							</td>
							<td className="right">
								{format.number(countAll(target), 1, 1000, true)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

/** The whole monitor window. It only knows the snapshot and reports clicks to dispatch. */
export function MonitorView(props: { snapshot: Snapshot; format: Format; dispatch: Dispatch }) {
	const { snapshot, format, dispatch } = props;
	const { income, targets, contracts } = snapshot;
	const hacking = targets.filter((target) => getState(target) === "hacking").length;
	const preparing = targets.filter((target) => getState(target) === "preparing").length;
	const averageIncome = sum(income) / Math.max(1, income.length);
	const facts = [
		["Money", `$${format.number(snapshot.money)}`],
		["Income", `$${format.number(averageIncome)}/s`],
		["Hacking", String(snapshot.hackingLevel)],
		["Rooted", `${snapshot.rootedServers}/${snapshot.allServers}`],
		["Share boost", `+${format.number((snapshot.sharePower - 1) * 100, 1)}%`],
	];
	return (
		<>
			<header>
				<b>Imperial Network Command</b>
				<span>
					{hacking} targets under attack, {preparing} in preparation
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
			<Controls settings={snapshot.settings} dispatch={dispatch} />
			<Income income={income} format={format} />
			<Ram snapshot={snapshot} format={format} />
			<Targets targets={targets} format={format} />
			<div className="panel">
				<div className="label">Latest coding contracts</div>
				{!contracts && <div>The solver is not running</div>}
				{contracts?.length === 0 && <div>None yet</div>}
				{contracts?.map((message, i) => (
					<div key={i}>{message}</div>
				))}
			</div>
		</>
	);
}

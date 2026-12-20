import { formatCount, formatNumber, formatPercent, formatRam, formatTime } from "lib/format";
import { BAR_COUNT, BAR_MS } from "lib/income";
import { AutopilotPanel } from "lib/monitor/autopilot";
import { DarknetPage } from "lib/monitor/darknet";
import { GoPanel } from "lib/monitor/go";
import { JobsPanel } from "lib/monitor/jobs";
import { LayoutContext, useLayoutStore } from "lib/monitor/layout";
import { mergeServers, Snapshot, sum, Target, WORKERS } from "lib/monitor/model";
import {
	Button,
	Choice,
	COLORS,
	Dispatch,
	getRamParts,
	StackedBar,
	STEAL_OPTIONS,
} from "lib/monitor/parts";
import { Section } from "lib/monitor/section";
import { SettingsPage } from "lib/monitor/settings";
import { StatsPage } from "lib/monitor/stats";
import { TasksPage } from "lib/monitor/tasks";
import React from "lib/react";
import { Settings } from "lib/settings";

const MONEY_COLOR = "#d9c3be";
const RESTARTS = [
	{ name: "Manager", script: "manager.js" },
	{ name: "Contract solver", script: "contracts.js" },
];

function getState({ threads }: Target): "hacking" | "preparing" | "waiting" {
	if (threads.Hack > 0) return "hacking";
	return threads.Grow + threads.Weaken > 0 ? "preparing" : "waiting";
}

function Controls({ settings, dispatch }: { settings: Settings; dispatch: Dispatch }) {
	const change = (settings: Partial<Settings>) => dispatch({ type: "change", settings });
	return (
		<Section id="controls" title="Controls" className="controls">
			<Choice
				label="Steal per batch"
				options={STEAL_OPTIONS}
				value={settings.steal}
				format={formatPercent}
				onChange={(steal) => change({ steal })}
			/>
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
		</Section>
	);
}

function Ram({ snapshot }: { snapshot: Snapshot }) {
	const { ram, maxRam: max } = mergeServers("all", snapshot.servers);
	const parts = getRamParts(ram);
	const used = sum(parts.map((part) => part.value));
	return (
		<Section
			id="ram"
			title="RAM"
			note={`${formatRam(used, 1)} of ${formatRam(max, 1)} used`}
		>
			<StackedBar parts={parts} max={max} />
			<div className="legend">
				{parts.map(({ name, value, color }) => (
					<span key={name}>
						<span style={{ color }}>&#9632;</span> {name} {formatRam(value, 1)}
					</span>
				))}
			</div>
		</Section>
	);
}

function Income({ income }: { income: number[] }) {
	const max = Math.max(1, ...income);
	const columns = [...Array<number>(BAR_COUNT - income.length).fill(0), ...income];
	const minutes = (BAR_COUNT * BAR_MS) / 60_000;
	return (
		<Section
			id="income"
			title={`Hacking income, last ${minutes} minutes`}
			note={`Peak $${formatNumber(max)}/s`}
		>
			<div className="chart">
				{columns.map((value, i) => (
					<div key={i} title={`$${formatNumber(value)}/s`}>
						<div style={{ height: `round(${(value / max) * 100}%, var(--cell))` }} />
					</div>
				))}
			</div>
		</Section>
	);
}

function Targets({ targets }: { targets: Target[] }) {
	const workers = WORKERS.filter((name) => name !== "Share" && name !== "Train");
	const countAll = (target: Target) => sum(workers.map((name) => target.threads[name]));
	const maxThreads = Math.max(1, ...targets.map(countAll));
	return (
		<Section id="targets" title="Targets">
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
								{getState(target) === "preparing" && (
									<span className="countdown">{formatTime(target.remaining / 1000)}</span>
								)}
							</td>
							<td>
								<StackedBar
									parts={[{ name: "Money", value: target.money, color: MONEY_COLOR }]}
									max={target.maxMoney}
								/>
							</td>
							<td className="right">
								{formatPercent(target.money / target.maxMoney)} of $
								{formatNumber(target.maxMoney, 1)}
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
								{formatCount(countAll(target))}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</Section>
	);
}

/** Price of a flight to another city. */
const TRAVEL_COST = 200e3;

function NextSteps({ snapshot }: { snapshot: Snapshot }) {
	const { backdoors, lockedTargets, hackingLevel, money, casinoLeft, noodles } = snapshot;
	const canTravel = money >= TRAVEL_COST;
	return (
		<Section id="steps" title="Next steps">
			{casinoLeft > 0 && (
				<div className="step">
					<span className={`state ${canTravel ? "hacking" : "waiting"}`}>
						{canTravel ? "ready" : `$${formatNumber(TRAVEL_COST, 0)}`}
					</span>
					<span>
						Win ${formatNumber(casinoLeft, 1)} in the Aevum casino
						{canTravel && <code>node build/roulette.js</code>}
					</span>
				</div>
			)}
			{noodles && (
				<div className="step">
					<span className="state hacking">ready</span>
					<span>Eat noodles once in New Tokyo for a permanent bonus</span>
				</div>
			)}
			{backdoors.map(({ host, faction, level, command }) => (
				<div className="step" key={host}>
					<span className={`state ${level <= hackingLevel ? "hacking" : "waiting"}`}>
						{level <= hackingLevel ? "ready" : `level ${level}`}
					</span>
					<span>
						Backdoor {host} to join {faction}
						{level <= hackingLevel && <code>{command}</code>}
					</span>
				</div>
			))}
			{lockedTargets.map(({ host, level, maxMoney }) => (
				<div className="step" key={host}>
					<span className="state waiting">level {level}</span>
					<span>
						New target {host} with ${formatNumber(maxMoney, 1)}
					</span>
				</div>
			))}
		</Section>
	);
}

interface PageProps {
	snapshot: Snapshot;
	dispatch: Dispatch;
}

function OverviewPage(props: PageProps) {
	const { snapshot, dispatch } = props;
	const { income, targets, contracts, portfolio } = snapshot;
	const averageIncome = sum(income) / Math.max(1, income.length);
	const facts = [
		["Money", `$${formatNumber(snapshot.money)}`],
		["Shares", portfolio ? `$${formatNumber(portfolio.value)}` : "-"],
		["Income", `$${formatNumber(averageIncome)}/s`],
		["Hacking", String(snapshot.hackingLevel)],
		["Rooted", `${snapshot.rootedServers}/${snapshot.allServers}`],
		["Share boost", `+${formatNumber((snapshot.sharePower - 1) * 100, 1)}%`],
	];
	return (
		<>
			<Section id="status" title="Status" className="facts">
				{facts.map(([name, value]) => (
					<div key={name}>
						<div className="label">{name}</div>
						<div className="value">{value}</div>
					</div>
				))}
			</Section>
			<JobsPanel snapshot={snapshot} dispatch={dispatch} />
			<AutopilotPanel snapshot={snapshot} />
			<Controls settings={snapshot.settings} dispatch={dispatch} />
			<Income income={income} />
			<Ram snapshot={snapshot} />
			<Targets targets={targets} />
			<GoPanel
				go={snapshot.go}
				isPlaying={snapshot.tasks.some((task) => task.script === "go.js")}
			/>
			<NextSteps snapshot={snapshot} />
			<Section id="contracts" title="Latest coding contracts">
				{!contracts && <div>The solver is not running</div>}
				{contracts?.length === 0 && <div>None yet</div>}
				{contracts?.map((message, i) => (
					<div key={i}>{message}</div>
				))}
			</Section>
		</>
	);
}

const PAGES = {
	Overview: OverviewPage,
	Tasks: TasksPage,
	Darknet: DarknetPage,
	Stats: StatsPage,
	Settings: SettingsPage,
};

/** The whole monitor window. It only knows the snapshot and reports clicks to dispatch. */
export function MonitorView(props: PageProps) {
	const [page, setPage] = React.useState<keyof typeof PAGES>("Overview");
	const Page = PAGES[page];
	const layout = useLayoutStore();
	const { isEditing, setIsEditing } = layout;
	const states = props.snapshot.targets.map(getState);
	const count = (state: string) => states.filter((other) => other === state).length;
	return (
		<LayoutContext.Provider value={layout}>
			<header>
				<b>Imperial Network Command</b>
				<nav>
					{(Object.keys(PAGES) as (keyof typeof PAGES)[]).map((name) => (
						<Button
							key={name}
							label={name}
							active={name === page}
							onClick={() => setPage(name)}
						/>
					))}
					<span className="divider" />
					<Button
						label="Edit"
						active={isEditing}
						onClick={() => setIsEditing(!isEditing)}
					/>
				</nav>
				{isEditing ? (
					<Button label="Reset this page" onClick={layout.reset} />
				) : (
					<span>
						{count("hacking")} targets under attack, {count("preparing")} in preparation
					</span>
				)}
			</header>
			{/* The key starts every page at the top. */}
			<main key={page}>
				<div className={isEditing ? "grid editing" : "grid"}>
					<Page {...props} />
				</div>
			</main>
		</LayoutContext.Provider>
	);
}

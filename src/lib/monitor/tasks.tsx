import { formatCount, formatPercent, formatRam } from "lib/format";
import { mergeServers, Snapshot, sum, Task } from "lib/monitor/model";
import { Button, COLORS, Dispatch, getRamParts, StackedBar } from "lib/monitor/parts";
import React from "lib/react";

/** Servers with their own meter, home and the cloud servers. The others share one. */
const METER_COUNT = 26;

interface Column {
	name: string;
	getValue: (task: Task) => string | number;
	isNumber: boolean;
}

const COLUMNS: Column[] = [
	{ name: "Script", getValue: (task) => task.script, isNumber: false },
	{ name: "Target / arguments", getValue: (task) => task.detail, isNumber: false },
	{ name: "Server", getValue: (task) => task.host, isNumber: false },
	{ name: "Count", getValue: (task) => task.pids.length, isNumber: true },
	{ name: "Threads", getValue: (task) => task.threads, isNumber: true },
	{ name: "RAM", getValue: (task) => task.ram, isNumber: true },
	{ name: "Time", getValue: (task) => task.seconds ?? -1, isNumber: true },
];

function formatTime(seconds: number): string {
	const pad = (value: number) => String(Math.floor(value)).padStart(2, "0");
	return `${pad(seconds / 3600)}:${pad((seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

function Meters({ snapshot }: { snapshot: Snapshot }) {
	const rest = snapshot.servers.slice(METER_COUNT);
	const meters = snapshot.servers.slice(0, METER_COUNT);
	if (rest.length > 0) meters.push(mergeServers(`${rest.length} more`, rest));
	return (
		<div className="panel meters">
			{meters.map(({ host, ram, maxRam }) => (
				<div className="meter" key={host}>
					<span>{host}</span>
					<StackedBar parts={getRamParts(ram)} max={maxRam} />
					<span>
						{formatPercent(sum(Object.values(ram)) / maxRam)} of {formatRam(maxRam, 0)}
					</span>
				</div>
			))}
		</div>
	);
}

/** Kills on the second click, so that a wrong click does no harm. */
function KillButton({ task, dispatch }: { task: Task; dispatch: Dispatch }) {
	const [isSure, setIsSure] = React.useState(false);
	return (
		<span onMouseLeave={() => setIsSure(false)}>
			<Button
				label={isSure ? "Sure?" : "Kill"}
				active={isSure}
				onClick={() => {
					if (isSure) dispatch({ type: "kill", pids: task.pids });
					setIsSure(!isSure);
				}}
			/>
		</span>
	);
}

/** Shows the RAM of the servers and all running scripts, similar to htop. */
export function TasksPage(props: { snapshot: Snapshot; dispatch: Dispatch }) {
	const { snapshot, dispatch } = props;
	const [sort, setSort] = React.useState({ column: "RAM", isDescending: true });
	const [filter, setFilter] = React.useState("");
	const column = COLUMNS.find((column) => column.name === sort.column) ?? COLUMNS[0];
	const tasks = snapshot.tasks
		.filter((task) => `${task.script} ${task.detail} ${task.host}`.includes(filter.trim()))
		.sort((a, b) => {
			const [x, y] = [column.getValue(a), column.getValue(b)];
			return (x < y ? -1 : x > y ? 1 : 0) * (sort.isDescending ? -1 : 1);
		});
	return (
		<>
			<Meters snapshot={snapshot} />
			<div className="panel row">
				<input
					type="search"
					aria-label="Filter tasks"
					placeholder="Filter by script, target or server"
					value={filter}
					onChange={(event) => setFilter(event.target.value)}
				/>
				<span className="label">
					{formatCount(sum(tasks.map((task) => task.pids.length)))} scripts,{" "}
					{formatCount(sum(tasks.map((task) => task.threads)))} threads,{" "}
					{formatRam(sum(tasks.map((task) => task.ram)), 1)}
				</span>
			</div>
			<div className="panel tasks">
				<table>
					<thead>
						<tr>
							{COLUMNS.map(({ name, isNumber }) => (
								<th key={name} className={isNumber ? "right" : ""}>
									<Button
										label={name}
										active={sort.column === name}
										onClick={() =>
											setSort({
												column: name,
												isDescending:
													sort.column === name ? !sort.isDescending : isNumber,
											})
										}
									/>
								</th>
							))}
							<th></th>
						</tr>
					</thead>
					<tbody>
						{tasks.map((task) => (
							<tr key={task.seconds === null ? task.script + task.detail : task.pids[0]}>
								<td>
									<span style={{ color: COLORS[task.worker] }}>&#9632;</span> {task.script}
								</td>
								<td title={task.detail}>{task.detail}</td>
								<td>{task.host}</td>
								<td className="right">{task.pids.length}</td>
								<td className="right">{formatCount(task.threads)}</td>
								<td className="right">{formatRam(task.ram, 1)}</td>
								<td className="right">
									{task.seconds === null ? "-" : formatTime(task.seconds)}
								</td>
								<td className="right">
									<KillButton task={task} dispatch={dispatch} />
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</>
	);
}

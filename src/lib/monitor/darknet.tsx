import { ArchiveEntry } from "lib/darknet/archive";
import { formatCount } from "lib/format";
import { LockedServer, Snapshot } from "lib/monitor/model";
import { Button } from "lib/monitor/parts";
import { Section } from "lib/monitor/section";
import React from "lib/react";

/** More lines make the window slow, the filter finds the others. */
const MAX_SHOWN_LINES = 200;
/** Types of lines with the text of their button. */
const LINE_KINDS = { log: "Server logs", event: "Crawler" } as const;

function getStatus({ isCracking, charisma, hasCharisma }: LockedServer): string {
	if (isCracking) return "Cracking";
	return hasCharisma ? "Not solved" : `Needs charisma ${charisma}`;
}

/** The servers that are in reach of the crawler but not cracked yet. */
function LockedServers({ servers }: { servers: LockedServer[] | null }) {
	return (
		<Section
			id="darknet-locked"
			title="Locked servers"
			note={String(servers?.length ?? "Off")}
		>
			{servers === null ? (
				<div>Start darknet.js to crack the darknet.</div>
			) : servers.length === 0 ? (
				<div>Every server in reach is cracked.</div>
			) : (
				<table>
					<thead>
						<tr>
							<th>Server</th>
							<th>Depth</th>
							<th>Next to</th>
							<th>Model</th>
							<th>Password</th>
							<th>Hint</th>
							<th>Status</th>
						</tr>
					</thead>
					<tbody>
						{servers.map((server) => (
							<tr key={server.host}>
								<td>{server.host}</td>
								<td>{server.depth}</td>
								<td>{server.foundFrom}</td>
								<td>{server.model}</td>
								<td>
									{server.length} {server.format}
								</td>
								<td>
									{server.hint} {server.data}
								</td>
								<td>{getStatus(server)}</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</Section>
	);
}

function matches({ name, text, hosts }: ArchiveEntry, filter: string): boolean {
	return `${name}\n${text}\n${hosts.join(" ")}`
		.toLowerCase()
		.includes(filter.trim().toLowerCase());
}

/** All files with a reader for the selected one. */
function Files({ entries }: { entries: ArchiveEntry[] }) {
	const [filter, setFilter] = React.useState("");
	const [selected, setSelected] = React.useState("");
	const getKey = (entry: ArchiveEntry) => `${entry.name}\n${entry.text}`;
	const files = entries.filter((entry) => entry.kind === "file");
	const shown = files
		.filter((entry) => matches(entry, filter))
		.sort((a, b) => a.name.localeCompare(b.name) || b.lastAt - a.lastAt);
	const file = shown.find((entry) => getKey(entry) === selected) ?? shown[0];
	return (
		<Section id="darknet-files" title="Files" note={`${shown.length} of ${files.length}`}>
			<div className="row filter">
				<input
					type="search"
					aria-label="Filter files"
					placeholder="Filter by name, content or server"
					value={filter}
					onChange={(event) => setFilter(event.target.value)}
				/>
			</div>
			<div className="files">
				<div className="list">
					{shown.map((entry) => (
						<button
							key={getKey(entry)}
							aria-pressed={entry === file}
							onClick={() => setSelected(getKey(entry))}
						>
							<span>{entry.name}</span>
							<span>{entry.text}</span>
						</button>
					))}
				</div>
				{file && (
					<article>
						<div className="label">{file.name}</div>
						<div className="label">On {file.hosts.join(", ")}</div>
						<pre>{file.text}</pre>
					</article>
				)}
			</div>
		</Section>
	);
}

/** Lines from the server logs or what the crawler did. */
function Lines({ entries }: { entries: ArchiveEntry[] }) {
	const [kind, setKind] = React.useState<keyof typeof LINE_KINDS>("log");
	const [filter, setFilter] = React.useState("");
	const lines = entries.filter((entry) => entry.kind === kind);
	const shown = lines.filter((entry) => matches(entry, filter));
	return (
		<Section id="darknet-logs" title="Logs" note={`${shown.length} of ${lines.length}`}>
			<div className="row filter">
				<input
					type="search"
					aria-label="Filter logs"
					placeholder="Filter by text or server"
					value={filter}
					onChange={(event) => setFilter(event.target.value)}
				/>
				<div className="group">
					{(Object.keys(LINE_KINDS) as (keyof typeof LINE_KINDS)[]).map((name) => (
						<Button
							key={name}
							label={LINE_KINDS[name]}
							active={name === kind}
							onClick={() => setKind(name)}
						/>
					))}
				</div>
			</div>
			<table className="lines">
				<thead>
					<tr>
						<th>Last seen</th>
						<th className="right">Count</th>
						<th>Server</th>
						<th>Text</th>
					</tr>
				</thead>
				<tbody>
					{shown.slice(0, MAX_SHOWN_LINES).map(({ text, hosts, count, lastAt }) => (
						<tr key={text}>
							<td>{new Date(lastAt).toLocaleTimeString("en-GB")}</td>
							<td className="right">{formatCount(count)}</td>
							<td title={hosts.join(", ")}>
								{hosts.length === 1 ? hosts[0] : `${hosts.length} servers`}
							</td>
							<td>{text}</td>
						</tr>
					))}
				</tbody>
			</table>
		</Section>
	);
}

/** What the crawler found on the darknet. */
export function DarknetPage({ snapshot }: { snapshot: Snapshot }) {
	return (
		<>
			<LockedServers servers={snapshot.lockedServers} />
			<Files entries={snapshot.archive} />
			<Lines entries={snapshot.archive} />
		</>
	);
}

import { BITNODES } from "lib/bitnodes";
import { formatTime } from "lib/format";
import { Snapshot } from "lib/monitor/model";
import { Section } from "lib/monitor/section";
import React from "lib/react";

/** Turns hacking_exp into "hacking exp". Names of skills alone stand for their level. */
function getLabel(name: string): string {
	return name.includes("_") ? name.replaceAll("_", " ") : `${name} level`;
}

/** Shows the BitNode, the resets and the multipliers of the player. */
export function StatsPage({ snapshot }: { snapshot: Snapshot }) {
	const { node, sourceFiles, installs, nodeInstalls, sinceInstall, sinceNode, mults } =
		snapshot.stats;
	const bitNode = BITNODES[node];
	const owned = sourceFiles.map(([number, level]) => `${number}.${level}`).join(", ");
	const facts = [
		["BitNode", String(node)],
		["Source-Files", owned || "None"],
		["Installs here", String(nodeInstalls)],
		["Installs in total", String(installs)],
		["Since install", formatTime(sinceInstall)],
		["In this BitNode", formatTime(sinceNode)],
	];
	return (
		<>
			<Section id="resets" title="Resets" className="facts">
				{facts.map(([name, value]) => (
					<div key={name}>
						<div className="label">{name}</div>
						<div className="value">{value}</div>
					</div>
				))}
			</Section>
			<Section id="bitnode" title={`BitNode ${node}${bitNode ? `: ${bitNode.name}` : ""}`}>
				{bitNode ? (
					<>
						<p>{bitNode.feature}</p>
						<div className="label">Source-File {node}, level 1 / 2 / 3</div>
						<p>{bitNode.reward}</p>
					</>
				) : (
					<p>No description for this BitNode yet</p>
				)}
			</Section>
			<Section id="mults" title="Multipliers" className="mults">
				{Object.entries(mults).map(([name, value]) => (
					<div className={value === 1 ? "row unchanged" : "row"} key={name}>
						<span>{getLabel(name)}</span>
						<span>{(value * 100).toFixed(1)}%</span>
					</div>
				))}
			</Section>
		</>
	);
}

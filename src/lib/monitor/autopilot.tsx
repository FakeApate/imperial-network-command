import { formatNumber } from "lib/format";
import { Snapshot } from "lib/monitor/model";
import { StackedBar } from "lib/monitor/parts";
import { Section } from "lib/monitor/section";
import React from "lib/react";

const EVENT_COUNT = 4;
const PROGRESS_COLOR = "#d08f25";

/** Shows the goal of the autopilot, the way to the next installation and the latest events. */
export function AutopilotPanel({ snapshot }: { snapshot: Snapshot }) {
	const { next, ready, needed, events } = snapshot.autopilot;
	const isRunning = snapshot.tasks.some((task) => task.script === "autopilot.js");
	return (
		<Section
			id="autopilot"
			title="Autopilot"
			note={
				isRunning ? `${ready.length} of ${needed} augments ready to install` : "Not running"
			}
		>
			{next && (
				<>
					<div>
						{next.name} from {next.faction}, {formatNumber(next.current)} of{" "}
						{formatNumber(next.reputation)} reputation
					</div>
					<StackedBar
						parts={[{ name: "Reputation", value: next.current, color: PROGRESS_COLOR }]}
						max={next.reputation}
					/>
				</>
			)}
			{ready.length > 0 && <div>Ready: {ready.join(", ")}</div>}
			{events
				.slice(-EVENT_COUNT)
				.reverse()
				.map(({ time, text }, i) => (
					<div key={i}>
						<span className="label">{new Date(time).toLocaleTimeString("en-GB")}</span>{" "}
						{text}
					</div>
				))}
		</Section>
	);
}

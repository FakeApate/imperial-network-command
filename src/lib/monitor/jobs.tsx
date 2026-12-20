import { Snapshot } from "lib/monitor/model";
import { Choice, Dispatch, formatSwitch } from "lib/monitor/parts";
import { Section } from "lib/monitor/section";
import React from "lib/react";
import { Settings } from "lib/settings";

const MANAGER = "manager.js";

/** Jobs that are scripts of their own. */
const SCRIPTS = [
	{ name: "Manager", script: MANAGER, text: "Does all jobs marked with *" },
	{ name: "Autopilot", script: "autopilot.js", text: "Works for factions and installs augments" },
	{ name: "Contract solver", script: "contracts.js", text: "Solves coding contracts" },
	{ name: "Trader", script: "stocks.js", text: "Buys and sells shares" },
	{ name: "IPvGO player", script: "go.js", text: "Plays Go for bonuses" },
];

type Switch = { [Name in keyof Settings]: Settings[Name] extends boolean ? Name : never }[keyof Settings];

/** Jobs that the manager does. */
const SWITCHES: { name: string; setting: Switch; text: string }[] = [
	{ name: "Hacking", setting: "hack", text: "Steals money, running jobs still finish" },
	{ name: "Rooting", setting: "root", text: "Gains root access on new servers" },
	{ name: "Server buying", setting: "buyServers", text: "Buys and upgrades cloud servers" },
	{ name: "Sharing", setting: "share", text: "Raises the reputation gain" },
	{ name: "Training", setting: "train", text: "Raises the hacking level with idle RAM" },
];

function Job(props: {
	name: string;
	text: string;
	isOn: boolean;
	onChange: (isOn: boolean) => void;
}) {
	return (
		<div className="job">
			<Choice
				label={props.name}
				options={[true, false]}
				value={props.isOn}
				format={formatSwitch}
				onChange={props.onChange}
			/>
			<p>{props.text}</p>
		</div>
	);
}

/** Turns the background jobs on and off. */
export function JobsPanel({ snapshot, dispatch }: { snapshot: Snapshot; dispatch: Dispatch }) {
	const { tasks, settings } = snapshot;
	const isRunning = (script: string) =>
		tasks.some((task) => task.script === script && task.host === "home");
	return (
		<Section
			id="jobs"
			title="Background jobs"
			note={isRunning(MANAGER) ? "" : "The manager is off, jobs with * do not run"}
			className="jobs"
		>
			{SCRIPTS.map(({ name, script, text }) => (
				<Job
					key={script}
					name={name}
					text={text}
					isOn={isRunning(script)}
					onChange={(isOn) => {
						// Clicking the pressed button must not restart the script.
						if (isOn === isRunning(script)) return;
						dispatch({ type: isOn ? "restart" : "stop", script });
					}}
				/>
			))}
			{SWITCHES.map(({ name, setting, text }) => (
				<Job
					key={setting}
					name={`${name} *`}
					text={text}
					isOn={settings[setting]}
					onChange={(isOn) =>
						dispatch({ type: "change", settings: { [setting]: isOn } })
					}
				/>
			))}
		</Section>
	);
}

import { RamUse, WORKERS } from "lib/monitor/model";
import React from "lib/react";
import { Settings } from "lib/settings";

/** The colors are tested for color blindness on the dark background. */
export const COLORS = {
	Hack: "#dc3024",
	Grow: "#d08f25",
	Weaken: "#a83f78",
	Share: "#8a7fd0",
	Train: "#3f9b7a",
	Other: "#8c7a76",
};

/** What the user asked for by clicking a button. */
export type Action =
	| { type: "change"; settings: Partial<Settings> }
	| { type: "restart" | "stop"; script: string };

/** Receives the clicks of the user. */
export type Dispatch = (action: Action) => void;

/** One colored part of a bar. */
export interface Part {
	name: string;
	value: number;
	color: string;
}

/** Turns the RAM use into the parts of a bar. */
export function getRamParts(ram: RamUse): Part[] {
	return ([...WORKERS, "Other"] as const).map((name) => ({
		name,
		value: ram[name],
		color: COLORS[name],
	}));
}

/** A button, pressed if active is true. */
export function Button(props: { label: string; active?: boolean; onClick: () => void }) {
	return (
		<button aria-pressed={props.active} onClick={props.onClick}>
			{props.label}
		</button>
	);
}

/** A row of buttons to choose one value. */
export function Choice<T extends number | boolean>(props: {
	label: string;
	options: T[];
	value: T;
	format: (value: T) => string;
	onChange: (value: T) => void;
}) {
	return (
		<div className="group" role="group" aria-label={props.label}>
			<span className="label">{props.label}</span>
			{props.options.map((option) => (
				<Button
					key={String(option)}
					label={props.format(option)}
					active={option === props.value}
					onClick={() => props.onChange(option)}
				/>
			))}
		</div>
	);
}

/** Text of a switch. */
export function formatSwitch(value: boolean): string {
	return value ? "On" : "Off";
}

/** Choices for the part of the money that a batch steals. */
export const STEAL_OPTIONS = [0.1, 0.25, 0.5, 0.75, 0.9];

/** A bar of whole cells with one color per part. */
export function StackedBar({ parts, max }: { parts: Part[]; max: number }) {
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

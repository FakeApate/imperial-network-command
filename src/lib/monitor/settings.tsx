import { formatPercent } from "lib/format";
import { Snapshot } from "lib/monitor/model";
import { Choice, Dispatch, formatSwitch, STEAL_OPTIONS } from "lib/monitor/parts";
import { Section } from "lib/monitor/section";
import React from "lib/react";
import { Settings } from "lib/settings";

const BATCH_OPTIONS = [500, 1000, 1500, 2500, 4000];
const SHARE_OPTIONS = [0.1, 0.25, 0.5, 0.75, 1];
const TRAIN_OPTIONS = [0, 0.25, 0.5, 0.75, 0.9];
const BUDGET_OPTIONS = [0.01, 0.05, 0.1, 0.25, 0.5];

/** Changes all settings of the manager. */
export function SettingsPage(props: { snapshot: Snapshot; dispatch: Dispatch }) {
	const { settings } = props.snapshot;
	const change = (settings: Partial<Settings>) => props.dispatch({ type: "change", settings });
	return (
		<>
			<Section id="settings-hacking" title="Hacking">
				<div className="setting">
					<p>Part of the money that one batch takes. More pays more, but needs more RAM.</p>
					<Choice
						label="Steal per batch"
						options={STEAL_OPTIONS}
						value={settings.steal}
						format={formatPercent}
						onChange={(steal) => change({ steal })}
					/>
				</div>
				<div className="setting">
					<p>Running batches of all targets. Lower it if the game gets slow.</p>
					<Choice
						label="Batch cap"
						options={BATCH_OPTIONS}
						value={settings.maxBatches}
						format={String}
						onChange={(maxBatches) => change({ maxBatches })}
					/>
				</div>
			</Section>
			<Section id="settings-idle" title="Idle RAM">
				<div className="setting">
					<p>Raises the reputation gain from faction work.</p>
					<Choice
						label="Share RAM"
						options={[true, false]}
						value={settings.share}
						format={formatSwitch}
						onChange={(share) => change({ share })}
					/>
				</div>
				<div className="setting">
					<p>Part of the idle RAM that is shared. The rest stays free for new batches.</p>
					<Choice
						label="Idle RAM to share"
						options={SHARE_OPTIONS}
						value={settings.sharePart}
						format={formatPercent}
						onChange={(sharePart) => change({ sharePart })}
					/>
				</div>
				<div className="setting">
					<p>Raises our hacking level with the idle RAM.</p>
					<Choice
						label="Train hacking"
						options={[true, false]}
						value={settings.train}
						format={formatSwitch}
						onChange={(train) => change({ train })}
					/>
				</div>
				<div className="setting">
					<p>Part of the idle RAM that raises our hacking level. Sharing comes first.</p>
					<Choice
						label="Idle RAM to train"
						options={TRAIN_OPTIONS}
						value={settings.trainPart}
						format={formatPercent}
						onChange={(trainPart) => change({ trainPart })}
					/>
				</div>
			</Section>
			<Section id="settings-cloud" title="Cloud servers">
				<div className="setting">
					<p>Buys and upgrades servers when the jobs use more than 80% of the RAM.</p>
					<Choice
						label="Buy servers"
						options={[true, false]}
						value={settings.buyServers}
						format={formatSwitch}
						onChange={(buyServers) => change({ buyServers })}
					/>
				</div>
				<div className="setting">
					<p>Largest part of our money that a single purchase may cost.</p>
					<Choice
						label="Budget per purchase"
						options={BUDGET_OPTIONS}
						value={settings.buyBudget}
						format={formatPercent}
						onChange={(buyBudget) => change({ buyBudget })}
					/>
				</div>
			</Section>
		</>
	);
}

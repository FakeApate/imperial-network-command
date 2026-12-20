import { NS } from "@ns";
import { takeSnapshot } from "lib/monitor/model";
import { Action } from "lib/monitor/parts";
import { MONITOR_STYLE } from "lib/monitor/style";
import { MonitorView } from "lib/monitor/view";
import React, { ReactDOM } from "lib/react";
import { readSettings, writeSettings } from "lib/settings";

const REFRESH_MS = 1000;
/** How often clicks are checked between two refreshes. */
const CLICK_CHECK_MS = 100;

/** Copies the font rules of the game, a new window does not have them. */
function getGameFonts(): string {
	return [...globalThis.document.styleSheets]
		.flatMap((sheet) => [...sheet.cssRules])
		.filter((rule) => rule instanceof CSSFontFaceRule)
		.map((rule) => rule.cssText)
		.join("\n");
}

/** The open window, shared with the next monitor so that it can take the window over. */
const shared = globalThis as { monitorWindow?: Window };

/**
 * Returns the window of an earlier monitor or opens a new one.
 * Returns null if the game blocks it or it does not load.
 */
async function openWindow(ns: NS): Promise<Window | null> {
	if (shared.monitorWindow && !shared.monitorWindow.closed) return shared.monitorWindow;
	// The game only allows windows for its own files, so this opens a small one and replaces it.
	const address = new URL("dist/OFL.txt", globalThis.location.href).href;
	const popup = globalThis.open(address, "monitor", "popup,width=1020,height=980");
	for (let i = 0; popup && i < 50; i++) {
		await ns.sleep(100);
		if (popup.location.href !== address || popup.document.readyState !== "complete") continue;
		popup.document.title = "Monitor";
		popup.document.body.textContent = "";
		popup.document.head.append(popup.document.createElement("style"));
		shared.monitorWindow = popup;
		return popup;
	}
	popup?.close();
	return null;
}

function handle(ns: NS, action: Action): void {
	if (action.type === "change") {
		writeSettings(ns, { ...readSettings(ns), ...action.settings });
		return;
	}
	ns.scriptKill(action.script, "home");
	if (action.type === "stop") return;
	if (ns.run(action.script) === 0) ns.tprint(`ERROR: Could not start ${action.script}`);
}

/**
 * Shows all running work live in a separate window and changes the settings, until it is closed.
 * Run it again to apply a new version, it takes over the window and the old monitor stops.
 */
export async function main(ns: NS): Promise<void> {
	ns.disableLog("ALL");
	const popup = await openWindow(ns);
	if (!popup) {
		ns.tprint("ERROR: Could not open the monitor window");
		return;
	}
	const { body, head } = popup.document;
	const pid = String(ns.pid);
	body.dataset.pid = pid;
	popup.name = "monitor";
	const isOwner = () => body.dataset.pid === pid;
	ns.atExit(() => {
		// The autopilot sets this name before an installation, which stops all scripts.
		if (isOwner() && popup.name !== "keep") popup.close();
	});
	const style = head.querySelector("style");
	if (style) style.textContent = getGameFonts() + MONITOR_STYLE;

	// Clicks wait here for the main loop, because ns must not be used in a click handler.
	const actions: Action[] = [];
	while (!popup.closed && isOwner()) {
		ReactDOM.render(
			<MonitorView
				snapshot={takeSnapshot(ns)}
				dispatch={(action) => actions.push(action)}
			/>,
			body,
		);
		const refreshAt = Date.now() + REFRESH_MS;
		while (Date.now() < refreshAt && actions.length === 0) await ns.sleep(CLICK_CHECK_MS);
		for (const action of actions.splice(0)) handle(ns, action);
	}
}

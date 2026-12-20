/** Style sheet of the monitor window. */
export const MONITOR_STYLE = `
:root {
	--accent: #ff4a3d;
	--ink: #ffe9e4;
	--muted: #b9938c;
	--line: #4a1c18;
	--track: #211110;
	--surface: #0a0607;
	/* Size of a display cell with the dark line after it. */
	--cell: 7px;
	color-scheme: dark;
}
* { box-sizing: border-box; }
/* Cells like in the bars. The clear border keeps the content away from them. */
::-webkit-scrollbar { width: 12px; height: 12px; }
::-webkit-scrollbar-button { display: none; }
::-webkit-scrollbar-corner { background: none; }
::-webkit-scrollbar-track, ::-webkit-scrollbar-thumb {
	border: 0 solid transparent;
	background: repeating-linear-gradient(var(--cells) 0 6px, transparent 6px var(--cell))
		padding-box;
}
::-webkit-scrollbar-track { --cells: var(--track); }
::-webkit-scrollbar-thumb { --cells: #8f2c24; }
::-webkit-scrollbar-thumb:hover, ::-webkit-scrollbar-thumb:active { --cells: var(--accent); }
::-webkit-scrollbar-track:vertical, ::-webkit-scrollbar-thumb:vertical { border-left-width: 8px; }
::-webkit-scrollbar-track:horizontal, ::-webkit-scrollbar-thumb:horizontal {
	border-top-width: 8px;
	background-image: repeating-linear-gradient(
		90deg, var(--cells) 0 6px, transparent 6px var(--cell)
	);
}
body {
	display: flex;
	flex-direction: column;
	height: 100vh;
	margin: 0;
	padding: 16px 16px 0;
	overflow: hidden;
	color: var(--ink);
	font: 13px/1.4 JetBrainsMono, monospace;
	background:
		repeating-linear-gradient(0deg, #ff4a3d0d 0 1px, transparent 1px 24px),
		repeating-linear-gradient(90deg, #ff4a3d0d 0 1px, transparent 1px 24px),
		var(--surface);
}
header, .label, th, button {
	text-transform: uppercase;
	letter-spacing: 0.1em;
	font-size: 11px;
}
header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-bottom: 12px;
	padding-bottom: 8px;
	border-bottom: 1px solid var(--accent);
	color: var(--accent);
}
nav { display: flex; gap: 4px; }
header b { letter-spacing: 0.3em; }
.label, th { color: var(--muted); font-weight: normal; }
.row { display: flex; justify-content: space-between; align-items: center; }

/* The corners are drawn as backgrounds, two lines each. */
.panel {
	--corner: linear-gradient(var(--accent), var(--accent));
	position: relative;
	padding: 12px;
	border: 1px solid var(--line);
	background:
		var(--corner) 0 0 / 14px 2px, var(--corner) 0 0 / 2px 14px,
		var(--corner) 100% 0 / 14px 2px, var(--corner) 100% 0 / 2px 14px,
		var(--corner) 0 100% / 14px 2px, var(--corner) 0 100% / 2px 14px,
		var(--corner) 100% 100% / 14px 2px, var(--corner) 100% 100% / 2px 14px,
		#120a0acc;
	background-repeat: no-repeat;
}
/* Only this part scrolls, the header stays in place. */
main { flex: 1; min-height: 0; overflow: hidden auto; scrollbar-gutter: stable; }
.grid {
	/* The space between rows is the margin of the sections, so that all rows are 24px high. */
	--column: calc((100% + 12px) / 12);
	display: grid;
	grid-template-columns: repeat(12, 1fr);
	grid-auto-rows: 24px;
	column-gap: 12px;
	min-height: 100%;
	align-content: start;
}
.section { display: flex; min-width: 0; margin-bottom: 12px; }
.scroll { flex: 1; min-width: 0; overflow: auto; }
/* Keeps the margins of the content inside, so that they count for the height. */
.scroll > div { display: flow-root; }
.facts { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 24px; }
.filter { margin-bottom: 12px; }
.divider { width: 12px; }

/* Covers the decorative grid of the window and shows the real cells with the space between them. */
.editing { position: relative; background: var(--surface); }
.editing::before {
	content: "";
	position: absolute;
	inset: 0;
	pointer-events: none;
	background: repeating-linear-gradient(90deg, #ff4a3d30 0 calc(var(--column) - 12px), transparent 0 var(--column));
	mask: repeating-linear-gradient(180deg, #000 0 12px, transparent 12px 24px);
}
.editing .section { cursor: grab; background-color: #120a0a; border-style: dashed; border-color: var(--muted); touch-action: none; user-select: none; }
.editing .section:active { cursor: grabbing; opacity: 0.6; }
.editing .section:focus-visible { outline: 2px solid var(--ink); }
.editing .scroll { pointer-events: none; }
button.handle {
	position: absolute;
	right: 4px;
	bottom: 4px;
	width: 18px;
	height: 18px;
	padding: 0;
	border: 0;
	cursor: nwse-resize;
	touch-action: none;
	/* Three steps of a stair in the corner. */
	background: var(--accent);
	clip-path: polygon(66% 0, 100% 0, 100% 100%, 0 100%, 0 66%, 33% 66%, 33% 33%, 66% 33%);
}
button.handle:hover, button.handle:focus-visible { background: var(--ink); }
summary { display: flex; align-items: center; gap: 8px; cursor: pointer; }
summary::before { content: "+"; width: 1ch; color: var(--accent); }
[open] > summary::before { content: "-"; }
[open] > summary { margin-bottom: 8px; }
summary:focus-visible { outline: 1px solid var(--accent); }
summary .note { margin-left: auto; }
.value { font-size: 22px; text-shadow: 0 0 12px #ff4a3d99; }

.controls { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 12px 24px; }
/* Our stones are filled and the others are only outlines, so it also works without colors. */
.go button, .go button:hover, .go button:active {
	display: grid;
	width: 100%;
	padding: 0;
	border: 0;
	background: none;
	clip-path: none;
	color: inherit;
	font: inherit;
	letter-spacing: normal;
	text-transform: none;
}
.go button > span { grid-area: 1 / 1; }
.go .hidden { visibility: hidden; }
.results { display: flex; flex-direction: column; gap: 4px; padding: 8px 4px; }
.market { flex: 1; display: flex; flex-direction: column; gap: 6px; min-height: 60px; margin-top: 8px; }
.plot { position: relative; flex: 1; }
/* Out of the layout, so that it only takes the space that is left. */
.plot svg { position: absolute; width: 100%; height: 100%; left: 0; overflow: visible; }
.market line { stroke: var(--line); vector-effect: non-scaling-stroke; }
.market rect { stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.market .won { fill: var(--accent); stroke: var(--accent); }
.market .lost { fill: var(--surface); stroke: var(--ink); }
.go .board { display: block; width: 100%; max-width: 480px; margin: auto; }
/* With a height set by the user the board fits below the title instead of scrolling. */
.fixed .scroll { container-type: size; }
.fixed .go .board { max-height: calc(100cqh - 26px); }
.section[data-id="go"] .scroll { overflow: hidden; }
.go .board { overflow: hidden; }
.go .board line { stroke: var(--line); stroke-width: 0.4; }
.go .board line.own { stroke: var(--accent); stroke-width: 0.5; }
.go .board line.enemy { stroke: var(--muted); stroke-width: 0.5; }
/* Short pulses that run along our links. */
.go .board line.packet {
	stroke: var(--ink);
	stroke-width: 0.9;
	stroke-dasharray: 2 18;
	animation: packet 1.6s linear infinite;
}
.go .board text { fill: var(--muted); font-size: 3.6px; text-anchor: middle; }
.go circle { fill: var(--muted); }
.go circle.own { fill: #7d241e; stroke: var(--accent); stroke-width: 0.6; }
.go circle.enemy { fill: var(--surface); stroke: var(--muted); stroke-width: 0.6; }
.go .dead { stroke: var(--line); stroke-width: 0.5; }
.go .target {
	fill: none;
	stroke: var(--ink);
	stroke-width: 0.6;
	animation: pulse 1.6s ease-in-out infinite;
}
/* The same sweep as over the income chart, here it lights up the grid that it passes. */
.go .scan { animation: scan 6s linear infinite; }
.go .board line.scan { stroke: #ff4a3daa; }
.go .board .lit line { stroke: var(--accent); stroke-width: 0.7; }
.go .lit circle { fill: var(--accent); }
.go .lit circle.own { fill: var(--accent); stroke: var(--ink); }
.go .lit circle.enemy { fill: var(--surface); stroke: var(--ink); stroke-width: 1; }

.jobs { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 12px 24px; }
.job { padding-left: 12px; border-left: 2px solid var(--line); }
.job .label { flex: 1; color: var(--ink); }
.job p { margin: 2px 0 0; color: var(--muted); }
.group { display: flex; align-items: center; gap: 4px; }
.group .label { margin-right: 6px; }
.controls .group { flex-wrap: wrap; align-content: start; padding-left: 12px; border-left: 2px solid var(--line); }
.controls .label { flex-basis: 100%; margin: 0 0 2px; }
button {
	padding: 5px 10px;
	font-family: inherit;
	cursor: pointer;
	color: var(--ink);
	background: var(--track);
	border: 1px solid var(--line);
	clip-path: polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px);
}
button:hover { background: #4a1c18; }
button:active { background: var(--accent); color: #000; }
button:focus-visible { outline: 2px solid var(--ink); outline-offset: -3px; }
button[aria-pressed="true"] { background: var(--accent); color: #000; font-weight: bold; }

/* One column per bar. The lines of ::before cut them into cells, lit and unlit ones. */
.chart {
	position: relative;
	display: flex;
	gap: 3px;
	height: calc(14 * var(--cell));
	overflow: hidden;
}
.chart > div { flex: 1; display: flex; align-items: flex-end; background: var(--track); }
.chart > div > div {
	width: 100%;
	background: linear-gradient(0deg, #8f1d15, var(--accent)) 0 100% / 100% calc(14 * var(--cell)) no-repeat;
}
.chart > div:hover { filter: brightness(1.5); }
.chart::before {
	content: "";
	position: absolute;
	inset: 0;
	z-index: 1;
	pointer-events: none;
	background: repeating-linear-gradient(0deg, #120a0a 0 2px, transparent 2px var(--cell));
}
.chart::after {
	content: "";
	position: absolute;
	inset: 0 auto 0 0;
	width: 90px;
	pointer-events: none;
	border-right: 1px solid #ff4a3daa;
	background: linear-gradient(90deg, transparent, #ff4a3d26);
	animation: sweep 6s linear infinite;
}

/* Bars are whole cells long, the dark lines over them separate the cells. */
.bar {
	position: relative;
	display: flex;
	width: round(down, 100%, var(--cell));
	height: 10px;
	overflow: hidden;
	background: var(--track);
}
.bar > div { flex-shrink: 0; }
.bar::after {
	content: "";
	position: absolute;
	inset: 0;
	pointer-events: none;
	background: repeating-linear-gradient(90deg, transparent 0 6px, #120a0a 6px var(--cell));
}
.legend { display: flex; flex-wrap: wrap; gap: 4px 18px; margin-top: 6px; color: var(--muted); }

table { width: 100%; border-collapse: collapse; }
th, td { padding: 2px 12px 2px 0; text-align: left; white-space: nowrap; }
th:last-child, td:last-child { padding-right: 0; }
.right { text-align: right; }
tbody tr:hover { background: #ff4a3d1f; }
.state::before {
	content: "";
	display: inline-block;
	width: 7px;
	height: 7px;
	margin-right: 8px;
	border: 1px solid var(--accent);
}
.state { color: var(--muted); }
.state.waiting::before { border-color: var(--line); }
.countdown { margin-left: 8px; }
.step { display: grid; grid-template-columns: 110px 1fr; padding: 2px 0; }
.step code { display: block; color: var(--muted); font: inherit; user-select: all; }
.state.hacking { color: var(--ink); }
.state.hacking::before {
	background: var(--accent);
	box-shadow: 0 0 8px var(--accent);
	animation: pulse 1.6s ease-in-out infinite;
}

.meters { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 4px 24px; }
.meter { display: grid; grid-template-columns: 70px 1fr 120px; align-items: center; gap: 8px; }
.meter > span:last-child { text-align: right; color: var(--muted); }
input {
	flex: 1;
	max-width: 320px;
	padding: 5px 10px;
	font: inherit;
	color: var(--ink);
	background: var(--track);
	border: 1px solid var(--line);
}
input::placeholder { color: var(--muted); }
input:focus-visible { outline: 1px solid var(--accent); }
.tasks th { padding-bottom: 6px; }
.tasks th button { padding: 2px 6px; margin-left: -6px; border-color: transparent; background: none; color: var(--muted); }
.tasks th.right button { margin: 0 -6px 0 0; }
.tasks th button[aria-pressed="true"] { background: var(--accent); color: #000; }
.tasks td:nth-child(2) { max-width: 260px; overflow: hidden; text-overflow: ellipsis; }

/* Both halves scroll on their own, so the text stays in view. */
.files { display: grid; grid-template-columns: minmax(200px, 2fr) 3fr; gap: 12px; height: 360px; }
.files > * { min-width: 0; overflow: auto; }
.files .list button {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 12px;
	width: 100%;
	padding: 2px 8px;
	border: 0;
	background: none;
	clip-path: none;
	font-size: 13px;
	letter-spacing: normal;
	text-align: left;
	text-transform: none;
}
.files .list button:hover { background: #ff4a3d1f; }
.files .list button[aria-pressed="true"] { background: var(--accent); font-weight: normal; }
.files .list span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.files .list span + span { color: var(--muted); }
.files .list button[aria-pressed="true"] span { color: #000; }
.files article { padding-left: 12px; border-left: 2px solid var(--line); }
.files pre { margin: 8px 0 0; font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; }
.lines td { vertical-align: top; }
.lines td:last-child { width: 100%; white-space: pre-wrap; overflow-wrap: anywhere; }
.lines td:nth-child(3) { max-width: 180px; overflow: hidden; text-overflow: ellipsis; }

.mults { columns: 3 260px; column-gap: 32px; }
.mults .row { break-inside: avoid; padding: 2px 0; }
.mults .unchanged { color: var(--muted); }

.setting { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 24px; padding: 12px 0; }
.setting + .setting { border-top: 1px solid var(--line); }
.setting p { flex: 1 1 320px; margin: 0; color: var(--muted); }

@keyframes sweep { from { transform: translateX(-100%); } to { transform: translateX(100vw); } }
@keyframes packet { to { stroke-dashoffset: -20; } }
/* Goes on until the light behind the line has left the board as well. */
@keyframes scan { to { transform: translateX(130%); } }
@keyframes pulse { 50% { opacity: 0.35; } }
@media (prefers-reduced-motion: reduce) {
	.chart::after, .go .scan { display: none; }
	* { animation: none !important; transition: none !important; }
}
`;

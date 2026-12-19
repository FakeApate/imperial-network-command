const NUMBER_UNITS = ["", "k", "m", "b", "t", "q", "Q"];
const RAM_UNITS = ["GB", "TB", "PB", "EB"];

function scale(value: number, digits: number, units: string[]): string {
	let unit = 0;
	// Compares the rounded value, so that 999.99 becomes 1.0k and not 1000.0.
	while (unit < units.length - 1 && Math.abs(Number(value.toFixed(digits))) >= 1000) {
		value /= 1000;
		unit++;
	}
	return value.toFixed(digits) + units[unit];
}

/** Formats a number like ns.format.number, but also works while the script is waiting. */
export function formatNumber(value: number, digits = 3): string {
	return scale(value, digits, NUMBER_UNITS);
}

/** Formats a whole number. Digits after the point are only shown with a unit. */
export function formatCount(value: number): string {
	return value < 1000 ? value.toFixed(0) : formatNumber(value, 1);
}

/** Formats an amount of RAM in GB. */
export function formatRam(value: number, digits = 1): string {
	return scale(value, digits, RAM_UNITS);
}

/** Formats a part of 1 as a whole percentage. */
export function formatPercent(value: number): string {
	return `${(value * 100).toFixed(0)}%`;
}

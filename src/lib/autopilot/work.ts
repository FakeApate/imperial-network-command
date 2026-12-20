import { CityName, GymLocationName, GymType, NS, UniversityLocationName } from "@ns";
import { readAutopilot, report } from "lib/autopilot/state";

const UNIVERSITIES: Partial<Record<CityName, UniversityLocationName>> = {
	"Sector-12": "Rothman University",
	Aevum: "Summit University",
	Volhaven: "ZB Institute of Technology",
};

const GYMS: Partial<Record<CityName, GymLocationName>> = {
	"Sector-12": "Powerhouse Gym",
	Aevum: "Snap Fitness Gym",
	Volhaven: "Millenium Fitness Gym",
};
/** Combat skills are trained up to this level first, they open better companies to infiltrate. */
const MIN_COMBAT = 100;
/** Courses and gyms cost money every second, so they wait until we have this much. */
const MIN_MONEY = 50e6;

/** Trains the lowest combat skill. Returns false if that is not needed or not possible. */
function train(ns: NS, city: CityName): boolean {
	const { strength, defense, dexterity, agility } = ns.getPlayer().skills;
	const skills: [GymType, number][] = [
		["str", strength],
		["def", defense],
		["dex", dexterity],
		["agi", agility],
	];
	const [skill, level] = skills.sort((a, b) => a[1] - b[1])[0];
	const gym = GYMS[city];
	if (!gym || level >= MIN_COMBAT || ns.getServerMoneyAvailable("home") < MIN_MONEY) return false;
	return ns.singularity.gymWorkout(gym, skill, false);
}

/** Trains combat, then works for the faction whose next augmentation is closest, or studies. */
export async function main(ns: NS): Promise<void> {
	const { singularity } = ns;
	const { city } = ns.getPlayer();
	if (train(ns, city)) return;
	const work = singularity.getCurrentWork();
	const { next } = readAutopilot(ns);
	if (next) {
		if (work?.type === "FACTION" && work.factionName === next.faction) return;
		const types = singularity.getFactionWorkTypes(next.faction);
		const type = types.includes("hacking") ? "hacking" : types[0];
		if (singularity.workForFaction(next.faction, type, false)) {
			report(ns, `Working for ${next.faction} to get ${next.name}`);
		}
		return;
	}
	const university = UNIVERSITIES[city];
	if (!university) return;
	// Computer Science is free.
	const isRich = ns.getServerMoneyAvailable("home") >= MIN_MONEY;
	const course = isRich ? "Algorithms" : "Computer Science";
	if (work?.type === "CLASS" && work.classType === course) return;
	singularity.universityCourse(university, course, false);
}

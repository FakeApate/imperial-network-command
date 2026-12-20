/** Description of a BitNode, shortened from the texts of the game. */
export interface BitNode {
	name: string;
	/** What is different in this BitNode. */
	feature: string;
	/** What its Source-File gives, with the values of level 1 / 2 / 3. */
	reward: string;
}

/** All BitNodes by their number. */
export const BITNODES: Record<number, BitNode> = {
	1: {
		name: "Source Genesis",
		feature: "The first BitNode. It has no special modifications or mechanics.",
		reward: "Start with 32GB of RAM on home, all multipliers +16% / 24% / 28%.",
	},
	2: {
		name: "Rise of the Underworld",
		feature: "Certain factions let you form a gang, which earns money and reputation. The gang faction offers more augmentations and The Red Pill.",
		reward: "Form gangs in other BitNodes once your karma is low enough. Crime success, crime money and charisma +24% / 36% / 42%.",
	},
	3: {
		name: "Corporatocracy",
		feature: "You can create and manage your own corporation, with the potential for massive profits.",
		reward: "Create corporations in other BitNodes, level 3 unlocks the full API. Charisma and salary +8% / 12% / 14%.",
	},
	4: {
		name: "The Singularity",
		feature: "Scripts can use the Singularity functions: work for factions and companies, buy and install augmentations, create programs.",
		reward: "Use the Singularity functions in other BitNodes, at 16x / 4x / 1x of their RAM cost.",
	},
	5: {
		name: "Artificial Intelligence",
		feature: "Unlocks Intelligence, a permanent stat that boosts many actions.",
		reward: "Intelligence, ns.getBitNodeMultipliers() and permanent access to Formulas.exe. Hacking multipliers +8% / 12% / 14%.",
	},
	6: {
		name: "Bladeburners",
		feature: "You can join the Bladeburner division, a new way to progress.",
		reward: "Join the Bladeburners in other BitNodes. Level and experience of combat stats +8% / 12% / 14%.",
	},
	7: {
		name: "Bladeburners 2079",
		feature: "You can join the Bladeburner division, a new way to progress.",
		reward: "Join the Bladeburners in other BitNodes. Bladeburner multipliers +8% / 12% / 14%, level 3 adds The Blade's Simulacrum.",
	},
	8: {
		name: "Ghost of Wall Street",
		feature: "Money comes from the stock market. You start with $250m, a WSE membership and the TIX API, and can short stocks and place limit and stop orders.",
		reward: "WSE and TIX API / short stocks / limit and stop orders in other BitNodes. Grow power +12% / 18% / 21%.",
	},
	9: {
		name: "Hacktocracy",
		feature: "Hacknet Servers replace the Hacknet Nodes. They generate hashes to spend on upgrades.",
		reward: "Hacknet Servers in other BitNodes / start with 128GB of RAM on home / start with an upgraded Hacknet Server. Hacknet production up and costs down by 12% / 18% / 21%.",
	},
	10: {
		name: "Digital Carbon",
		feature: "Unlocks Sleeves, which do other tasks at the same time, and Grafting, another way to install augmentations.",
		reward: "The Sleeve and Grafting API in other BitNodes, and one Sleeve per level.",
	},
	11: {
		name: "The Big Crash",
		feature: "The world is in its biggest economic crisis.",
		reward: "Company favor also raises the salary. Salary and company reputation +32% / 48% / 56%, augmentation prices rise 4% / 6% / 7% less.",
	},
	12: {
		name: "The Recursion",
		feature: "It gets slightly harder every time it is destroyed.",
		reward: "Start every BitNode with NeuroFlux Governor at the level of this Source-File. It has no maximum level.",
	},
	13: {
		name: "They're lunatics",
		feature: "Allison \"Mother\" Stanek in Chongqing offers an augmentation whose power goes beyond any other.",
		reward: "The Church of the Machine God appears in other BitNodes. Every level makes Stanek's Gift larger.",
	},
	14: {
		name: "IPvGO Subnet Takeover",
		feature: "IPvGO subnets are very valuable here, but the other factions fight over them.",
		reward: "+100% stat multipliers from Node Power / the go.cheat API / +25% success rate for it. More favor from win streaks.",
	},
	15: {
		name: "The Secrets of the Dark Net",
		feature: "Daedalus does not have The Red Pill. It is hidden somewhere in the darknet, whose servers move and disappear.",
		reward: "Start with the TOR router and the full dark web / charisma raises salary and company reputation / charisma raises faction reputation.",
	},
};

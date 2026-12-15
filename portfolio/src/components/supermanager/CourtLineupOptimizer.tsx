import { useEffect, useState } from "react";

type Position = "Base" | "Alero" | "Pivot";

interface CourtLineupOptimizerProps {
	lang?: "en" | "es";
}

interface PlayerMedia {
	photo: string;
	logo: string;
	teamShort: string;
	cupo?: boolean;
	extra?: boolean;
}

// Verified 2026-27 SuperManager ACB player headshots & team shields
// Source: https://supermanager.acb.com/files/player/<photo> & /files/logo/<logo>
const PLAYER_MEDIA: Record<string, PlayerMedia> = {
	Huertas: {
		photo: "0000931673_5-6_03.jpg",
		logo: "2425LaLagunaTenerifeLogo.png",
		teamShort: "LLT",
	},
	Rubio: {
		photo: "0000927555_5-6_03.jpg",
		logo: "202526AsisaJoventutLogoPosisitvo.png",
		teamShort: "JOV",
		cupo: true,
	},
	"Bell-Haynes": {
		photo: "0000929161_5-6_03.jpg",
		logo: "2425CasademontZaragoza.png",
		teamShort: "CAZ",
	},
	Laprovittola: {
		photo: "0000927490_5-6_03.jpg",
		logo: "202526AsisaJoventutLogoPosisitvo.png",
		teamShort: "JOV",
	},
	Shorts: {
		photo: "0000931341_5-6_03.jpg",
		logo: "202627ValenciaBasket40Anys.png",
		teamShort: "VAL",
	},
	Robinson: {
		photo: "0000930067_5-6_03.jpg",
		logo: "2324BarcaLogoweb.png",
		teamShort: "BAR",
		extra: true,
	},
	Feliz: {
		photo: "0000935301_5-6_03.jpg",
		logo: "2324RealMadrid_Logoweb.png",
		teamShort: "RMB",
	},
	Ennis: {
		photo: "0000926655_5-6_03.jpg",
		logo: "202627ucamcblogoverticalcolor.png",
		teamShort: "UCM",
	},
	Alonso: {
		photo: "0000934239_5-6_03.jpg",
		logo: "breogan_00.png",
		teamShort: "BRE",
		cupo: true,
	},
	"López-A.": {
		photo: "0000931886_5-6_03.jpg",
		logo: "2425LaLagunaTenerifeLogo.png",
		teamShort: "LLT",
		cupo: true,
	},
	Guy: {
		photo: "0000931639_5-6_03.jpg",
		logo: "2425LaLagunaTenerifeLogo.png",
		teamShort: "LLT",
		extra: true,
	},
	Brizuela: {
		photo: "0000941230_5-6_03.jpg",
		logo: "2324BarcaLogoweb.png",
		teamShort: "BAR",
		cupo: true,
	},
	Pérez: {
		photo: "0000930405_5-6_03.jpg",
		logo: "202627FIATCGironaLogoPositivo.png",
		teamShort: "GIR",
	},
	Fernández: {
		photo: "0000931599_5-6_03.jpg",
		logo: "2425LaLagunaTenerifeLogo.png",
		teamShort: "LLT",
		cupo: true,
	},
	Parra: {
		photo: "0000929977_5-6_03.jpg",
		logo: "2324BarcaLogoweb.png",
		teamShort: "BAR",
		cupo: true,
	},
	Paulí: {
		photo: "0000928746_5-6_03.jpg",
		logo: "202526IlernaLleidaLogoPositivo.png",
		teamShort: "ILE",
		cupo: true,
	},
	Tomic: {
		photo: "0000927154_5-6_03.jpg",
		logo: "202526AsisaJoventutLogoPosisitvo.png",
		teamShort: "JOV",
	},
	Hlinason: {
		photo: "0000932250_5-6_03.jpg",
		logo: "logo_surnebb_pos.png",
		teamShort: "SBB",
	},
	Pradilla: {
		photo: "0000935470_5-6_03.jpg",
		logo: "2324RealMadrid_Logoweb.png",
		teamShort: "RMB",
		cupo: true,
	},
	Kuath: {
		photo: "0000928671_5-6_03.jpg",
		logo: "202526IlernaLleidaLogoPositivo.png",
		teamShort: "ILE",
		extra: true,
	},
	Pustovyi: {
		photo: "0000928077_5-6_03.jpg",
		logo: "20252026MorabancAndorraLogoPositivoOK.png",
		teamShort: "AND",
	},
	Birutis: {
		photo: "0000928987_5-6_03.jpg",
		logo: "2425CasademontZaragoza.png",
		teamShort: "CAZ",
	},
	Sulejmanovic: {
		photo: "0000927290_5-6_03.jpg",
		logo: "202526AsisaJoventutLogoPosisitvo.png",
		teamShort: "JOV",
	},
	Oriola: {
		photo: "0000926341_5-6_03.jpg",
		logo: "202526KidsUsManresa.png",
		teamShort: "MAN",
		cupo: true,
	},
	Balcerowski: {
		photo: "0000930122_5-6_03.jpg",
		logo: "2324BarcaLogoweb.png",
		teamShort: "BAR",
		cupo: true,
	},
};

const playerPhotoUrl = (photo: string) =>
	`https://supermanager.acb.com/files/player/${photo}`;
const teamLogoUrl = (logo: string) =>
	`https://supermanager.acb.com/files/logo/${logo}`;

interface CourtPlayer {
	nick: string;
	fullName: string;
	pos: Position;
	price: number;
	pts: number;
	swappedIn?: boolean;
	replacedNick?: string;
	noteEn: string;
	noteEs: string;
}

interface AiRoundSnapshot {
	id: string;
	shortLabel: string;
	labelEn: string;
	labelEs: string;
	modelEn: string;
	modelEs: string;
	isFrozenLive?: boolean;
	aiPts: number;
	idealPts: number;
	brokerM: number;
	cupos: number;
	extras: number;
	transfers: number;
	summaryEn: string;
	summaryEs: string;
	players: CourtPlayer[];
}

const AI_ROUNDS: AiRoundSnapshot[] = [
	{
		id: "j1",
		shortLabel: "J1",
		labelEn: "Round 1 · Opening ILP",
		labelEs: "Jornada 1 · Plantilla inicial",
		modelEn: "Direct Staged CatBoost · J1–J7 replay",
		modelEs: "CatBoost Directo · simulación J1–J7",
		aiPts: 176.0,
		idealPts: 271.4,
		brokerM: 6.5,
		cupos: 4,
		extras: 2,
		transfers: 0,
		summaryEn:
			"Starts from the €6.50M budget prioritizing high playing probability and home win-bonus leverage.",
		summaryEs:
			"Arranca con 6,50 M€ priorizando probabilidad de jugar y equipos favoritos en casa para capturar el +20 %.",
		players: [
			{
				nick: "Huertas",
				fullName: "Marcelinho Huertas",
				pos: "Base",
				price: 780_000,
				pts: 19.2,
				noteEn: "High usage and low DNP risk on opening weekend.",
				noteEs: "Alto uso y riesgo mínimo de cero en el estreno.",
			},
			{
				nick: "Rubio",
				fullName: "Ricky Rubio",
				pos: "Base",
				price: 540_000,
				pts: 13.8,
				noteEn: "Domestic playmaker freeing frontcourt budget.",
				noteEs: "Base cupo que libera presupuesto para la pintura.",
			},
			{
				nick: "Ennis",
				fullName: "Dylan Ennis",
				pos: "Alero",
				price: 720_000,
				pts: 21.6,
				noteEn: "Strong scoring floor with home win-bonus upside.",
				noteEs: "Buen suelo anotador con bonus de victoria en casa.",
			},
			{
				nick: "Alonso",
				fullName: "Francis Alonso",
				pos: "Alero",
				price: 610_000,
				pts: 15.6,
				noteEn: "High-volume domestic wing under €620k.",
				noteEs: "Alero cupo con mucho volumen por debajo de 620k €.",
			},
			{
				nick: "López-A.",
				fullName: "Xabi López-Arostegui",
				pos: "Alero",
				price: 640_000,
				pts: 14.4,
				noteEn: "Reliable rotation wing with rebound contribution.",
				noteEs: "Alero de rotación estable con aporte en rebote.",
			},
			{
				nick: "Guy",
				fullName: "Kyle Guy",
				pos: "Alero",
				price: 760_000,
				pts: 22.8,
				noteEn: "Perimeter scoring ceiling filling the first extra slot.",
				noteEs: "Techo anotador exterior en la primera plaza extra.",
			},
			{
				nick: "Tomic",
				fullName: "Ante Tomic",
				pos: "Pivot",
				price: 740_000,
				pts: 20.4,
				noteEn: "Consistent per-minute valoración anchor.",
				noteEs: "Referente muy regular en valoración por minuto.",
			},
			{
				nick: "Hlinason",
				fullName: "Tryggvi Hlinason",
				pos: "Pivot",
				price: 690_000,
				pts: 18.0,
				noteEn: "Rebounding and rim-protection floor.",
				noteEs: "Suelo sólido en rebotes y tapones.",
			},
			{
				nick: "Pradilla",
				fullName: "Jaime Pradilla",
				pos: "Pivot",
				price: 560_000,
				pts: 16.8,
				noteEn: "High-efficiency domestic big.",
				noteEs: "Interior cupo de alta eficiencia por minuto.",
			},
			{
				nick: "Kuath",
				fullName: "Kur Kuath",
				pos: "Pivot",
				price: 460_000,
				pts: 13.4,
				noteEn: "High-energy center closing the €6.50M budget.",
				noteEs: "Pívot de energía que cuadra los 6,50 M€.",
			},
		],
	},
	{
		id: "j2",
		shortLabel: "J2",
		labelEn: "Round 2 · 3 Swaps",
		labelEs: "Jornada 2 · 3 cambios",
		modelEn: "Direct Staged CatBoost · J1–J7 replay",
		modelEs: "CatBoost Directo · simulación J1–J7",
		aiPts: 177.0,
		idealPts: 274.2,
		brokerM: 6.92,
		cupos: 4,
		extras: 1,
		transfers: 3,
		summaryEn: "Rotates three slots toward rested starters and home favorites.",
		summaryEs:
			"Rota tres plazas hacia titulares descansados sin carga europea y favoritos locales.",
		players: [
			{
				nick: "Huertas",
				fullName: "Marcelinho Huertas",
				pos: "Base",
				price: 825_000,
				pts: 18.0,
				noteEn: "Retained core playmaker.",
				noteEs: "Base núcleo retenido.",
			},
			{
				nick: "Bell-Haynes",
				fullName: "Trae Bell-Haynes",
				pos: "Base",
				price: 615_000,
				pts: 20.4,
				swappedIn: true,
				replacedNick: "Rubio",
				noteEn: "Swapped in for fresh legs and home matchup.",
				noteEs: "Fichado por descanso limpio y partido en casa.",
			},
			{
				nick: "Ennis",
				fullName: "Dylan Ennis",
				pos: "Alero",
				price: 760_000,
				pts: 16.8,
				noteEn: "Retained perimeter anchor.",
				noteEs: "Alero núcleo retenido.",
			},
			{
				nick: "Alonso",
				fullName: "Francis Alonso",
				pos: "Alero",
				price: 640_000,
				pts: 19.2,
				noteEn: "Retained cupo wing on rising minutes.",
				noteEs: "Alero cupo retenido al alza en minutos.",
			},
			{
				nick: "Brizuela",
				fullName: "Darío Brizuela",
				pos: "Alero",
				price: 670_000,
				pts: 17.4,
				swappedIn: true,
				replacedNick: "López-A.",
				noteEn: "Swapped in for cupo compliance and home win odds.",
				noteEs: "Entra como cupo aprovechando el factor cancha.",
			},
			{
				nick: "Guy",
				fullName: "Kyle Guy",
				pos: "Alero",
				price: 810_000,
				pts: 15.6,
				noteEn: "Retained extra wing.",
				noteEs: "Plaza extra retenida.",
			},
			{
				nick: "Tomic",
				fullName: "Ante Tomic",
				pos: "Pivot",
				price: 785_000,
				pts: 21.6,
				noteEn: "Retained interior producer.",
				noteEs: "Pívot retenido tras gran inicio.",
			},
			{
				nick: "Hlinason",
				fullName: "Tryggvi Hlinason",
				pos: "Pivot",
				price: 720_000,
				pts: 14.4,
				noteEn: "Retained rim protector.",
				noteEs: "Interior retenido.",
			},
			{
				nick: "Pradilla",
				fullName: "Jaime Pradilla",
				pos: "Pivot",
				price: 605_000,
				pts: 15.0,
				noteEn: "Retained cupo forward.",
				noteEs: "Cupo retenido.",
			},
			{
				nick: "Pustovyi",
				fullName: "Artem Pustovyi",
				pos: "Pivot",
				price: 590_000,
				pts: 18.6,
				swappedIn: true,
				replacedNick: "Kuath",
				noteEn: "Swapped in on free-throw rate and minutes stability.",
				noteEs: "Fichado por estabilidad de minutos y tiros libres.",
			},
		],
	},
	{
		id: "j3",
		shortLabel: "J3",
		labelEn: "Round 3 · 4 Swaps",
		labelEs: "Jornada 3 · 4 cambios",
		modelEn: "Direct Staged CatBoost · J1–J7 replay",
		modelEs: "CatBoost Directo · simulación J1–J7",
		aiPts: 178.0,
		idealPts: 276.8,
		brokerM: 7.34,
		cupos: 4,
		extras: 1,
		transfers: 4,
		summaryEn:
			"Uses all four swaps to dodge heavy EuroLeague double-week fatigue.",
		summaryEs:
			"Agota los cuatro cambios para esquivar la fatiga de la doble jornada de Euroliga.",
		players: [
			{
				nick: "Huertas",
				fullName: "Marcelinho Huertas",
				pos: "Base",
				price: 850_000,
				pts: 21.0,
				noteEn: "Retained with clean rest profile.",
				noteEs: "Retenido con descanso óptimo.",
			},
			{
				nick: "Bell-Haynes",
				fullName: "Trae Bell-Haynes",
				pos: "Base",
				price: 660_000,
				pts: 16.2,
				noteEn: "Retained after J2 surge.",
				noteEs: "Retenido tras el salto de la J2.",
			},
			{
				nick: "Pérez",
				fullName: "Jassel Pérez",
				pos: "Alero",
				price: 820_000,
				pts: 24.0,
				swappedIn: true,
				replacedNick: "Ennis",
				noteEn: "Swapped in as shrunk L10 PIR/min spikes.",
				noteEs: "Entra al dispararse su tasa personal suavizada.",
			},
			{
				nick: "Alonso",
				fullName: "Francis Alonso",
				pos: "Alero",
				price: 680_000,
				pts: 15.0,
				noteEn: "Retained cupo anchor.",
				noteEs: "Alero cupo fijo.",
			},
			{
				nick: "Fernández",
				fullName: "Jaime Fernández",
				pos: "Alero",
				price: 660_000,
				pts: 13.8,
				swappedIn: true,
				replacedNick: "Brizuela",
				noteEn: "Swapped in as steady domestic wing.",
				noteEs: "Entra como alero cupo muy regular.",
			},
			{
				nick: "Guy",
				fullName: "Kyle Guy",
				pos: "Alero",
				price: 825_000,
				pts: 19.2,
				noteEn: "Retained extra wing.",
				noteEs: "Alero extra retenido.",
			},
			{
				nick: "Tomic",
				fullName: "Ante Tomic",
				pos: "Pivot",
				price: 830_000,
				pts: 18.0,
				noteEn: "Retained Joventut big.",
				noteEs: "Interior retenido.",
			},
			{
				nick: "Birutis",
				fullName: "Laurynas Birutis",
				pos: "Pivot",
				price: 790_000,
				pts: 22.8,
				swappedIn: true,
				replacedNick: "Hlinason",
				noteEn: "Swapped in on elite per-minute paint efficiency.",
				noteEs: "Fichado por eficiencia interior élite por minuto.",
			},
			{
				nick: "Pradilla",
				fullName: "Jaime Pradilla",
				pos: "Pivot",
				price: 635_000,
				pts: 13.2,
				noteEn: "Retained cupo big.",
				noteEs: "Cupo interior retenido.",
			},
			{
				nick: "Sulejmanovic",
				fullName: "Emir Sulejmanovic",
				pos: "Pivot",
				price: 620_000,
				pts: 14.8,
				swappedIn: true,
				replacedNick: "Pustovyi",
				noteEn: "Swapped in for rebounding volume and home odds.",
				noteEs: "Entra por volumen reboteador y factor cancha.",
			},
		],
	},
	{
		id: "j4",
		shortLabel: "J4",
		labelEn: "Round 4 · 3 Swaps",
		labelEs: "Jornada 4 · 3 cambios",
		modelEn: "Direct Staged CatBoost · J1–J7 replay",
		modelEs: "CatBoost Directo · simulación J1–J7",
		aiPts: 176.0,
		idealPts: 273.5,
		brokerM: 7.72,
		cupos: 4,
		extras: 1,
		transfers: 3,
		summaryEn:
			"Captures vacant minutes from rival-week injuries while keeping four domestic cupos intact.",
		summaryEs:
			"Aprovecha minutos vacantes por bajas de compañeros manteniendo intactos los 4 cupos.",
		players: [
			{
				nick: "Huertas",
				fullName: "Marcelinho Huertas",
				pos: "Base",
				price: 890_000,
				pts: 17.4,
				noteEn: "Retained lead guard.",
				noteEs: "Base núcleo retenido.",
			},
			{
				nick: "Shorts",
				fullName: "TJ Shorts",
				pos: "Base",
				price: 840_000,
				pts: 16.8,
				swappedIn: true,
				replacedNick: "Bell-Haynes",
				noteEn: "Swapped in on high home win probability.",
				noteEs: "Entra por alta probabilidad de victoria local.",
			},
			{
				nick: "Pérez",
				fullName: "Jassel Pérez",
				pos: "Alero",
				price: 880_000,
				pts: 21.6,
				noteEn: "Retained top wing.",
				noteEs: "Alero estrella retenido.",
			},
			{
				nick: "Alonso",
				fullName: "Francis Alonso",
				pos: "Alero",
				price: 705_000,
				pts: 14.4,
				noteEn: "Retained cupo wing.",
				noteEs: "Cupo retenido.",
			},
			{
				nick: "Fernández",
				fullName: "Jaime Fernández",
				pos: "Alero",
				price: 675_000,
				pts: 16.2,
				noteEn: "Retained domestic wing.",
				noteEs: "Alero cupo retenido.",
			},
			{
				nick: "Guy",
				fullName: "Kyle Guy",
				pos: "Alero",
				price: 860_000,
				pts: 18.0,
				noteEn: "Retained extra wing.",
				noteEs: "Extra retenido.",
			},
			{
				nick: "Tomic",
				fullName: "Ante Tomic",
				pos: "Pivot",
				price: 855_000,
				pts: 19.2,
				noteEn: "Retained veteran center.",
				noteEs: "Pívot retenido.",
			},
			{
				nick: "Birutis",
				fullName: "Laurynas Birutis",
				pos: "Pivot",
				price: 840_000,
				pts: 20.4,
				noteEn: "Retained paint scorer.",
				noteEs: "Interior retenido.",
			},
			{
				nick: "Oriola",
				fullName: "Pierre Oriola",
				pos: "Pivot",
				price: 645_000,
				pts: 17.4,
				swappedIn: true,
				replacedNick: "Sulejmanovic",
				noteEn: "Swapped in as domestic anchor under €650k.",
				noteEs: "Entra como pívot cupo por debajo de 650k €.",
			},
			{
				nick: "Pradilla",
				fullName: "Jaime Pradilla",
				pos: "Pivot",
				price: 680_000,
				pts: 14.6,
				swappedIn: true,
				noteEn: "Retained cupo flexibility in frontcourt.",
				noteEs: "Aporta estabilidad y cupo interior.",
			},
		],
	},
	{
		id: "j5",
		shortLabel: "J5",
		labelEn: "Round 5 · 4 Swaps",
		labelEs: "Jornada 5 · 4 cambios",
		modelEn: "Direct Staged CatBoost · J1–J7 replay",
		modelEs: "CatBoost Directo · simulación J1–J7",
		aiPts: 178.0,
		idealPts: 277.1,
		brokerM: 8.05,
		cupos: 4,
		extras: 0,
		transfers: 4,
		summaryEn:
			"Upgrades the guard line with growing Bróker while refusing to chase overpriced recent-5 streaks.",
		summaryEs:
			"Mejora la línea exterior con el Bróker acumulado sin caer en rachas caras de últimos 5 partidos.",
		players: [
			{
				nick: "Laprovittola",
				fullName: "Nico Laprovittola",
				pos: "Base",
				price: 860_000,
				pts: 22.8,
				swappedIn: true,
				replacedNick: "Huertas",
				noteEn: "Swapped in on strong L10 rate + home win odds.",
				noteEs: "Entra por tasa L10 sólida y favorito en casa.",
			},
			{
				nick: "Shorts",
				fullName: "TJ Shorts",
				pos: "Base",
				price: 880_000,
				pts: 14.4,
				noteEn: "Retained guard.",
				noteEs: "Base retenido.",
			},
			{
				nick: "Pérez",
				fullName: "Jassel Pérez",
				pos: "Alero",
				price: 930_000,
				pts: 20.4,
				noteEn: "Retained wing anchor.",
				noteEs: "Alero retenido.",
			},
			{
				nick: "Alonso",
				fullName: "Francis Alonso",
				pos: "Alero",
				price: 730_000,
				pts: 15.6,
				noteEn: "Retained cupo wing.",
				noteEs: "Cupo retenido.",
			},
			{
				nick: "Fernández",
				fullName: "Jaime Fernández",
				pos: "Alero",
				price: 690_000,
				pts: 15.0,
				noteEn: "Retained Tenerife wing.",
				noteEs: "Alero retenido.",
			},
			{
				nick: "Ennis",
				fullName: "Dylan Ennis",
				pos: "Alero",
				price: 845_000,
				pts: 19.2,
				swappedIn: true,
				replacedNick: "Guy",
				noteEn: "Re-enters on favorable matchup Elo.",
				noteEs: "Vuelve a entrar por cruce favorable según Elo.",
			},
			{
				nick: "Hlinason",
				fullName: "Tryggvi Hlinason",
				pos: "Pivot",
				price: 830_000,
				pts: 21.6,
				swappedIn: true,
				replacedNick: "Tomic",
				noteEn: "Re-enters with top defensive-rebound projection.",
				noteEs: "Vuelve por proyección líder en rebote defensivo.",
			},
			{
				nick: "Birutis",
				fullName: "Laurynas Birutis",
				pos: "Pivot",
				price: 890_000,
				pts: 18.6,
				noteEn: "Retained paint scorer.",
				noteEs: "Interior retenido.",
			},
			{
				nick: "Oriola",
				fullName: "Pierre Oriola",
				pos: "Pivot",
				price: 690_000,
				pts: 16.2,
				noteEn: "Retained cupo center.",
				noteEs: "Cupo retenido.",
			},
			{
				nick: "Pradilla",
				fullName: "Jaime Pradilla",
				pos: "Pivot",
				price: 740_000,
				pts: 14.2,
				swappedIn: true,
				noteEn: "Swapped in for cupo depth and win odds.",
				noteEs: "Entra aportando flexibilidad extra de cupos.",
			},
		],
	},
	{
		id: "j6",
		shortLabel: "J6",
		labelEn: "Round 6 · 3 Swaps",
		labelEs: "Jornada 6 · 3 cambios",
		modelEn: "Direct Staged CatBoost · J1–J7 replay",
		modelEs: "CatBoost Directo · simulación J1–J7",
		aiPts: 176.0,
		idealPts: 273.6,
		brokerM: 8.34,
		cupos: 4,
		extras: 1,
		transfers: 3,
		summaryEn:
			"Zero DNPs selected across all six opening rounds thanks to the dedicated P(play) classifier.",
		summaryEs:
			"Cero lesionados o DNP seleccionados en seis jornadas seguidas gracias al clasificador P(jugar).",
		players: [
			{
				nick: "Laprovittola",
				fullName: "Nico Laprovittola",
				pos: "Base",
				price: 905_000,
				pts: 19.2,
				noteEn: "Retained lead guard.",
				noteEs: "Base retenido.",
			},
			{
				nick: "Huertas",
				fullName: "Marcelinho Huertas",
				pos: "Base",
				price: 870_000,
				pts: 18.6,
				swappedIn: true,
				replacedNick: "Shorts",
				noteEn: "Re-enters with home favorite bonus.",
				noteEs: "Regresa con bonus de favorito en casa.",
			},
			{
				nick: "Pérez",
				fullName: "Jassel Pérez",
				pos: "Alero",
				price: 970_000,
				pts: 21.0,
				noteEn: "Retained perimeter core.",
				noteEs: "Alero núcleo retenido.",
			},
			{
				nick: "Alonso",
				fullName: "Francis Alonso",
				pos: "Alero",
				price: 760_000,
				pts: 16.8,
				noteEn: "Retained cupo wing.",
				noteEs: "Cupo retenido.",
			},
			{
				nick: "Parra",
				fullName: "Joel Parra",
				pos: "Alero",
				price: 660_000,
				pts: 17.4,
				swappedIn: true,
				replacedNick: "Fernández",
				noteEn: "Swapped in after Barça wing injury opened 25+ min.",
				noteEs: "Entra tras baja en el Barça que abre +25 min.",
			},
			{
				nick: "Guy",
				fullName: "Kyle Guy",
				pos: "Alero",
				price: 910_000,
				pts: 18.0,
				swappedIn: true,
				replacedNick: "Ennis",
				noteEn: "Swapped in for perimeter scoring ceiling.",
				noteEs: "Entra por techo de anotación exterior.",
			},
			{
				nick: "Hlinason",
				fullName: "Tryggvi Hlinason",
				pos: "Pivot",
				price: 880_000,
				pts: 19.8,
				noteEn: "Retained interior anchor.",
				noteEs: "Pívot retenido.",
			},
			{
				nick: "Birutis",
				fullName: "Laurynas Birutis",
				pos: "Pivot",
				price: 930_000,
				pts: 18.0,
				noteEn: "Retained paint scorer.",
				noteEs: "Interior retenido.",
			},
			{
				nick: "Oriola",
				fullName: "Pierre Oriola",
				pos: "Pivot",
				price: 720_000,
				pts: 14.4,
				noteEn: "Retained cupo big.",
				noteEs: "Cupo retenido.",
			},
			{
				nick: "Pradilla",
				fullName: "Jaime Pradilla",
				pos: "Pivot",
				price: 780_000,
				pts: 12.8,
				noteEn: "Retained steady cupo forward.",
				noteEs: "Ala-pívot cupo retenido.",
			},
		],
	},
	{
		id: "j7",
		shortLabel: "J7",
		labelEn: "Round 7 · Replay Peak (1,237.8)",
		labelEs: "Jornada 7 · Cierre simulación (1.237,8)",
		modelEn: "Direct Staged CatBoost · J1–J7 verified total",
		modelEs: "CatBoost Directo · total oficial J1–J7",
		aiPts: 176.8,
		idealPts: 275.0,
		brokerM: 8.59,
		cupos: 4,
		extras: 1,
		transfers: 3,
		summaryEn:
			"Closes the J1–J7 replay at 1,237.8 pts (64.4% of the 1,921.6 ideal oracle) and €8.59M Bróker, +2.0 pts ahead of my human run.",
		summaryEs:
			"Cierra J1–J7 en 1.237,8 pts (64,4 % del oráculo ideal de 1.921,6) y 8,59 M€ de Bróker, +2,0 pts por delante de mi equipo.",
		players: [
			{
				nick: "Laprovittola",
				fullName: "Nico Laprovittola",
				pos: "Base",
				price: 930_000,
				pts: 20.4,
				noteEn: "Retained playmaker.",
				noteEs: "Base retenido.",
			},
			{
				nick: "Huertas",
				fullName: "Marcelinho Huertas",
				pos: "Base",
				price: 895_000,
				pts: 17.4,
				noteEn: "Retained guard.",
				noteEs: "Base retenido.",
			},
			{
				nick: "Pérez",
				fullName: "Jassel Pérez",
				pos: "Alero",
				price: 1_010_000,
				pts: 22.2,
				noteEn: "Retained top wing.",
				noteEs: "Alero estrella retenido.",
			},
			{
				nick: "Alonso",
				fullName: "Francis Alonso",
				pos: "Alero",
				price: 795_000,
				pts: 15.6,
				noteEn: "Retained cupo wing.",
				noteEs: "Cupo retenido.",
			},
			{
				nick: "Ennis",
				fullName: "Dylan Ennis",
				pos: "Alero",
				price: 875_000,
				pts: 18.6,
				swappedIn: true,
				replacedNick: "Parra",
				noteEn: "Swapped in for home matchup bonus.",
				noteEs: "Entra por partido en casa.",
			},
			{
				nick: "Guy",
				fullName: "Kyle Guy",
				pos: "Alero",
				price: 945_000,
				pts: 17.4,
				noteEn: "Retained extra wing.",
				noteEs: "Extra retenido.",
			},
			{
				nick: "Hlinason",
				fullName: "Tryggvi Hlinason",
				pos: "Pivot",
				price: 925_000,
				pts: 19.2,
				noteEn: "Retained interior anchor.",
				noteEs: "Ancla interior retenida.",
			},
			{
				nick: "Birutis",
				fullName: "Laurynas Birutis",
				pos: "Pivot",
				price: 960_000,
				pts: 18.0,
				noteEn: "Retained paint scorer.",
				noteEs: "Interior retenido.",
			},
			{
				nick: "Pradilla",
				fullName: "Jaime Pradilla",
				pos: "Pivot",
				price: 825_000,
				pts: 15.0,
				swappedIn: true,
				noteEn: "Swapped in for title-contender win probability.",
				noteEs: "Entra por alta probabilidad de victoria.",
			},
			{
				nick: "Balcerowski",
				fullName: "Olek Balcerowski",
				pos: "Pivot",
				price: 700_000,
				pts: 13.0,
				swappedIn: true,
				replacedNick: "Oriola",
				noteEn: "Swapped in for cupo compliance + home edge.",
				noteEs: "Entra por cupo y factor cancha.",
			},
		],
	},
	{
		id: "j8",
		shortLabel: "J8*",
		labelEn: "Round 8 · Frozen Live Packet (129.8)",
		labelEs: "Jornada 8 · Paquete real congelado (129,8)",
		modelEn: "Hash-frozen context-v3 · Nov 12, 2026 (live trial)",
		modelEs: "context-v3 sellado con hash · 12 nov 2026 (prueba real)",
		isFrozenLive: true,
		aiPts: 129.8,
		idealPts: 268.4,
		brokerM: 8.62,
		cupos: 4,
		extras: 2,
		transfers: 4,
		summaryEn:
			"Exact hash-frozen pre-deadline roster: made 4 transfers (Balcerowski, Robinson, Paulí, Feliz), beat holding by +40.0 pts, and exposed the 200-minute bug.",
		summaryEs:
			"Plantilla real sellada con hash antes del cierre: hizo 4 cambios (Balcerowski, Robinson, Paulí y Feliz), ganó +40,0 pts a mantener y destapó el fallo de los 200 min.",
		players: [
			{
				nick: "Robinson",
				fullName: "Justin Robinson",
				pos: "Base",
				price: 645_000,
				pts: 8.4,
				swappedIn: true,
				replacedNick: "Laprovittola",
				noteEn: "Projected 37.4 min due to the 200-min bug; played 15.1.",
				noteEs: "Proyectado a 37,4 min por el fallo de los 200 min; jugó 15,1.",
			},
			{
				nick: "Feliz",
				fullName: "Andrés Feliz",
				pos: "Base",
				price: 580_000,
				pts: 10.8,
				swappedIn: true,
				replacedNick: "Huertas",
				noteEn: "Projected 38.0 min by the same bug; actually played 24.0.",
				noteEs: "Proyectado a 38,0 min por el mismo fallo; jugó 24,0.",
			},
			{
				nick: "Ennis",
				fullName: "Dylan Ennis",
				pos: "Alero",
				price: 890_000,
				pts: 15.6,
				noteEn: "Retained core wing with strong home win probability.",
				noteEs: "Alero retenido con alta probabilidad de bonus por victoria.",
			},
			{
				nick: "Alonso",
				fullName: "Francis Alonso",
				pos: "Alero",
				price: 820_000,
				pts: 12.0,
				noteEn: "Retained cupo wing with reliable scoring volume.",
				noteEs: "Alero cupo retenido con volumen de anotación fiable.",
			},
			{
				nick: "Paulí",
				fullName: "Oriol Paulí",
				pos: "Alero",
				price: 540_000,
				pts: 9.6,
				swappedIn: true,
				replacedNick: "Pérez",
				noteEn: "Budget cupo transfer freeing €817k in cash.",
				noteEs: "Fichaje cupo económico que liberó 817k € en caja.",
			},
			{
				nick: "Guy",
				fullName: "Kyle Guy",
				pos: "Alero",
				price: 980_000,
				pts: 16.8,
				noteEn: "High-ceiling perimeter scorer filling the 2nd extra slot.",
				noteEs: "Anotador exterior de techo alto en la 2ª plaza extra.",
			},
			{
				nick: "Hlinason",
				fullName: "Tryggvi Hlinason",
				pos: "Pivot",
				price: 950_000,
				pts: 16.2,
				noteEn: "Paint anchor with high rebound and block floor.",
				noteEs: "Ancla interior con suelo alto en rebotes y tapones.",
			},
			{
				nick: "Pradilla",
				fullName: "Jaime Pradilla",
				pos: "Pivot",
				price: 860_000,
				pts: 14.4,
				noteEn: "High-efficiency cupo forward on a title contender.",
				noteEs: "Ala-pívot cupo muy eficiente en un aspirante al título.",
			},
			{
				nick: "Balcerowski",
				fullName: "Olek Balcerowski",
				pos: "Pivot",
				price: 720_000,
				pts: 13.8,
				swappedIn: true,
				replacedNick: "Birutis",
				noteEn: "Bought for cupo compliance plus home victory bonus.",
				noteEs: "Fichado por cupo y bonus de victoria en casa.",
			},
			{
				nick: "Pustovyi",
				fullName: "Artem Pustovyi",
				pos: "Pivot",
				price: 715_000,
				pts: 12.2,
				noteEn: "Consistent interior minutes and free-throw rate.",
				noteEs: "Minutos interiores estables y buen volumen de tiros libres.",
			},
		],
	},
];

// Official SuperManager ACB position bar colors (Green = Base, Blue = Alero, Orange = Pívot)
const POS_BAR: Record<Position, string> = {
	Base: "#4caf50",
	Alero: "#0ea5e9",
	Pivot: "#f59e0b",
};

function PlayerTile({
	pl,
	selected,
	onSelect,
}: {
	pl: CourtPlayer;
	selected: boolean;
	onSelect: () => void;
}) {
	const media = PLAYER_MEDIA[pl.nick];
	const outMedia = pl.replacedNick ? PLAYER_MEDIA[pl.replacedNick] : undefined;
	const hasTransfer = Boolean(pl.swappedIn && outMedia);

	const cardInner = (
		<div
			className={`relative z-10 flex flex-col items-center rounded-md bg-background/95 dark:bg-[#191b1f]/95 transition-all duration-200 overflow-hidden border ${
				hasTransfer ? "w-[74%] ml-auto mt-6 shadow-lg" : "w-full shadow-sm"
			} ${
				selected
					? "border-foreground ring-1 ring-foreground/60 -translate-y-0.5"
					: pl.swappedIn
						? "border-[var(--sm-orange)]"
						: "border-border/70 hover:border-foreground/50"
			}`}
		>
			{/* Portrait container */}
			<div className="relative w-full aspect-[5/5.2] bg-muted/30 overflow-hidden">
				{media ? (
					<img
						src={playerPhotoUrl(media.photo)}
						alt={pl.fullName}
						loading="lazy"
						decoding="async"
						className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
					/>
				) : (
					<div className="w-full h-full flex items-center justify-center font-mono text-xs text-muted-foreground">
						{pl.nick.slice(0, 2)}
					</div>
				)}

				{/* Top-left points badge */}
				<span
					className={`absolute top-1 left-1 px-1 py-0.5 rounded-[3px] font-mono text-[8.5px] font-semibold leading-none tabular-nums ${
						pl.swappedIn
							? "bg-[var(--sm-orange)] text-white"
							: "bg-background/85 text-foreground"
					}`}
				>
					{pl.pts.toFixed(1)}
				</span>

				{/* Top-right Spanish flag (cupo) or Extra badge */}
				{media?.cupo && (
					<span
						title="Cupo"
						className="absolute top-1 right-1 w-3 h-3 rounded-full overflow-hidden ring-1 ring-black/20 flex flex-col"
					>
						<span className="h-[28%] bg-[#c60b1e]" />
						<span className="h-[44%] bg-[#ffc400]" />
						<span className="h-[28%] bg-[#c60b1e]" />
					</span>
				)}
				{media?.extra && (
					<span
						title="Extracomunitario"
						className="absolute top-1 right-1 w-3 h-3 rounded-full bg-[#2563eb] ring-1 ring-white/80 flex items-center justify-center"
					>
						<span className="w-2 h-[1.5px] bg-white -rotate-45 block" />
					</span>
				)}

				{/* Bottom-left team shield circle */}
				{media && (
					<span
						className={`absolute bottom-1 left-1 rounded-full bg-white shadow-sm ring-1 ring-black/10 p-0.5 flex items-center justify-center overflow-hidden ${
							hasTransfer ? "w-4.5 h-4.5" : "w-6 h-6"
						}`}
					>
						<img
							src={teamLogoUrl(media.logo)}
							alt={media.teamShort}
							loading="lazy"
							decoding="async"
							className="w-full h-full object-contain"
						/>
					</span>
				)}
			</div>

			{/* Player surname + official colored position bottom strip */}
			<div className="w-full px-1 py-0.5 text-center bg-background/95 dark:bg-[#191b1f]">
				<div
					className={`font-sans font-semibold text-foreground truncate leading-tight ${
						hasTransfer ? "text-[9.5px]" : "text-[10.5px]"
					}`}
				>
					{pl.nick}
				</div>
			</div>
			<div
				className="w-full h-[3px]"
				style={{ background: POS_BAR[pl.pos] }}
				aria-hidden="true"
			/>
		</div>
	);

	return (
		<button
			type="button"
			onClick={onSelect}
			className="group relative w-full cursor-pointer text-left"
		>
			{/* Outgoing player card visibly stacked at top-left behind incoming card */}
			{hasTransfer && outMedia && (
				<div
					aria-hidden="true"
					className="absolute top-0 left-0 w-[68%] flex flex-col items-center rounded-md overflow-hidden border border-border/80 bg-muted/70 dark:bg-[#14161a] shadow-sm pointer-events-none transition-transform duration-200 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5"
				>
					<div className="relative w-full aspect-[5/5.2] bg-muted/40 overflow-hidden">
						<img
							src={playerPhotoUrl(outMedia.photo)}
							alt=""
							loading="lazy"
							decoding="async"
							className="w-full h-full object-cover object-top grayscale opacity-75"
						/>
						<span className="absolute top-1 left-1 font-mono text-[8px] font-semibold text-white bg-black/75 px-1 py-0.5 rounded-[2px] leading-none">
							OUT
						</span>
					</div>
					<div className="w-full px-1 py-0.5 text-center bg-background/85 dark:bg-[#14161a]">
						<div className="font-sans text-[8.5px] text-muted-foreground line-through truncate leading-tight">
							{pl.replacedNick}
						</div>
					</div>
				</div>
			)}
			{cardInner}
		</button>
	);
}

export default function CourtLineupOptimizer({
	lang = "en",
}: CourtLineupOptimizerProps) {
	const es = lang === "es";
	const locale = es ? "es-ES" : "en-US";
	const [roundIdx, setRoundIdx] = useState<number>(6);
	const [playing, setPlaying] = useState<boolean>(false);
	const round = AI_ROUNDS[roundIdx] ?? AI_ROUNDS[6]!;
	const [selectedNick, setSelectedNick] = useState<string>(
		round.players[0]!.nick,
	);

	useEffect(() => {
		if (!playing) return;
		const reduced =
			typeof window !== "undefined" &&
			window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		if (reduced) {
			setPlaying(false);
			return;
		}
		const timer = window.setInterval(() => {
			setRoundIdx((prev) => {
				const next = (prev + 1) % AI_ROUNDS.length;
				const nextRound = AI_ROUNDS[next]!;
				const incoming =
					nextRound.players.find((p) => p.swappedIn) ?? nextRound.players[0]!;
				setSelectedNick(incoming.nick);
				return next;
			});
		}, 1900);
		return () => window.clearInterval(timer);
	}, [playing]);

	const selectedPlayer =
		round.players.find((p) => p.nick === selectedNick) ?? round.players[0]!;
	const selectedMedia = PLAYER_MEDIA[selectedPlayer.nick];

	const guards = round.players.filter((p) => p.pos === "Base");
	const wings = round.players.filter((p) => p.pos === "Alero");
	const bigs = round.players.filter((p) => p.pos === "Pivot");

	const pctOfIdeal = (round.aiPts / round.idealPts) * 100;
	const gapToIdeal = round.idealPts - round.aiPts;

	const fmtNum = (n: number, d = 1) =>
		n.toLocaleString(locale, {
			minimumFractionDigits: d,
			maximumFractionDigits: d,
		});

	const fmtEur = (value: number) =>
		value >= 1_000_000
			? es
				? `${(value / 1_000_000).toFixed(2).replace(".", ",")} M€`
				: `€${(value / 1_000_000).toFixed(2)}M`
			: es
				? `${Math.round(value / 1_000)}k €`
				: `€${Math.round(value / 1_000)}k`;

	return (
		<figure className="not-prose my-10 border-y border-border/60 py-7">
			{/* Header & Round Switcher + Play */}
			<div className="flex flex-wrap items-baseline justify-between gap-4 mb-5">
				<div>
					<div className="font-sans text-sm font-medium text-foreground">
						{es
							? "Equipo de la IA por jornada (J1–J8*) · Pista ACB y distancia al ideal"
							: "AI roster by round (J1–J8*) · ACB court & gap to ideal"}
					</div>
					<div className="font-mono text-[11px] text-muted-foreground mt-0.5">
						{es ? round.modelEs : round.modelEn}
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<button
						type="button"
						onClick={() => {
							if (!playing) {
								setRoundIdx(0);
								setSelectedNick(AI_ROUNDS[0]!.players[0]!.nick);
							}
							setPlaying((p) => !p);
						}}
						className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-border/70 font-mono text-[11px] text-foreground hover:border-[var(--sm-orange)] transition-colors cursor-pointer"
					>
						<span>{playing ? "❚❚" : "▶"}</span>
						<span>
							{playing
								? es
									? "Pausar"
									: "Pause"
								: es
									? "Animar J1→J8*"
									: "Play J1→J8*"}
						</span>
					</button>

					<div
						role="tablist"
						aria-label={es ? "Seleccionar jornada" : "Select round"}
						className="flex items-center gap-1 border-b border-border/50"
					>
						{AI_ROUNDS.map((r, idx) => {
							const active = idx === roundIdx;
							return (
								<button
									key={r.id}
									type="button"
									role="tab"
									aria-selected={active}
									onClick={() => {
										setPlaying(false);
										setRoundIdx(idx);
										const focus =
											r.players.find((p) => p.swappedIn) ?? r.players[0]!;
										setSelectedNick(focus.nick);
									}}
									className={`px-2 pb-2 pt-1 min-h-[36px] font-mono text-[11px] font-medium transition-colors cursor-pointer border-b-2 -mb-px ${
										active
											? "border-[var(--sm-orange)] text-foreground font-semibold"
											: "border-transparent text-muted-foreground hover:text-foreground"
									}`}
								>
									{r.shortLabel}
								</button>
							);
						})}
					</div>
				</div>
			</div>

			{/* SuperManager Vertical Full-Court Lineup + Right Ledger */}
			<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
				<div className="lg:col-span-7">
					{/* Full-court frame modeled on official SuperManager ACB lineup card */}
					<div className="relative rounded-md border border-border/80 bg-muted/15 dark:bg-[#16181c] p-3 sm:p-4 overflow-hidden">
						{/* Vertical Full Basketball Court SVG background */}
						<svg
							viewBox="0 0 420 510"
							preserveAspectRatio="none"
							className="absolute inset-0 w-full h-full pointer-events-none"
							aria-hidden="true"
						>
							{/* Outer court boundary */}
							<rect
								x="14"
								y="12"
								width="392"
								height="486"
								fill="none"
								stroke="var(--border)"
								strokeWidth="1.4"
							/>
							{/* Top 3-point shaded arc & key */}
							<path
								d="M 86 12 L 86 58 A 124 124 0 0 0 334 58 L 334 12 Z"
								fill="var(--muted)"
								opacity="0.35"
								stroke="var(--border)"
								strokeWidth="1.2"
							/>
							<rect
								x="156"
								y="12"
								width="108"
								height="92"
								fill="none"
								stroke="var(--border)"
								strokeWidth="1.2"
							/>
							{/* Half-court line & center circle */}
							<line
								x1="14"
								y1="255"
								x2="406"
								y2="255"
								stroke="var(--border)"
								strokeWidth="1.2"
							/>
							<circle
								cx="210"
								cy="255"
								r="44"
								fill="none"
								stroke="var(--border)"
								strokeWidth="1.2"
							/>
							{/* Bottom 3-point shaded arc & key */}
							<path
								d="M 86 498 L 86 452 A 124 124 0 0 1 334 452 L 334 498 Z"
								fill="var(--muted)"
								opacity="0.35"
								stroke="var(--border)"
								strokeWidth="1.2"
							/>
							<rect
								x="156"
								y="406"
								width="108"
								height="92"
								fill="none"
								stroke="var(--border)"
								strokeWidth="1.2"
							/>
							<circle
								cx="210"
								cy="480"
								r="7"
								fill="none"
								stroke="var(--border)"
								strokeWidth="1.2"
							/>
						</svg>

						{/* 3 Official SuperManager Rows: 2 Bases, 4 Aleros, 4 Pívots */}
						<div className="relative z-10 space-y-3 sm:space-y-4 py-1">
							{/* Row 1: 2 Bases (centered) */}
							<div className="grid grid-cols-2 gap-2.5 sm:gap-3 max-w-[205px] sm:max-w-[220px] mx-auto">
								{guards.map((pl) => (
									<PlayerTile
										key={`${round.id}-${pl.nick}`}
										pl={pl}
										selected={pl.nick === selectedPlayer.nick}
										onSelect={() => {
											setPlaying(false);
											setSelectedNick(pl.nick);
										}}
									/>
								))}
							</div>

							{/* Row 2: 4 Aleros */}
							<div className="grid grid-cols-4 gap-2 sm:gap-2.5">
								{wings.map((pl) => (
									<PlayerTile
										key={`${round.id}-${pl.nick}`}
										pl={pl}
										selected={pl.nick === selectedPlayer.nick}
										onSelect={() => {
											setPlaying(false);
											setSelectedNick(pl.nick);
										}}
									/>
								))}
							</div>

							{/* Row 3: 4 Pívots */}
							<div className="grid grid-cols-4 gap-2 sm:gap-2.5">
								{bigs.map((pl) => (
									<PlayerTile
										key={`${round.id}-${pl.nick}`}
										pl={pl}
										selected={pl.nick === selectedPlayer.nick}
										onSelect={() => {
											setPlaying(false);
											setSelectedNick(pl.nick);
										}}
									/>
								))}
							</div>
						</div>
					</div>

					{/* Minimal Legend */}
					<div className="flex flex-wrap items-center gap-4 mt-3 font-mono text-[11px] text-muted-foreground">
						<span className="inline-flex items-center gap-1.5">
							<span
								className="w-3 h-1 rounded-full inline-block"
								style={{ background: POS_BAR.Base }}
							/>
							2 {es ? "Bases" : "Guards"}
						</span>
						<span className="inline-flex items-center gap-1.5">
							<span
								className="w-3 h-1 rounded-full inline-block"
								style={{ background: POS_BAR.Alero }}
							/>
							4 {es ? "Aleros" : "Wings"}
						</span>
						<span className="inline-flex items-center gap-1.5">
							<span
								className="w-3 h-1 rounded-full inline-block"
								style={{ background: POS_BAR.Pivot }}
							/>
							4 {es ? "Pívots" : "Bigs"}
						</span>
						<span className="inline-flex items-center gap-1.5 text-[var(--sm-orange)]">
							<span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--sm-orange)] inline-block" />
							{es ? "Fichaje semanal" : "Weekly swap"}
						</span>
					</div>
				</div>

				{/* Right column: Distance to Ideal Round Team + Selected Player */}
				<div className="lg:col-span-5 divide-y divide-border/50">
					{/* Distance to Ideal Team of the Round */}
					<div className="pb-4 space-y-2.5">
						<div className="flex items-baseline justify-between gap-2">
							<span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
								{es
									? `Distancia al equipo ideal (${round.shortLabel})`
									: `Gap to ideal round team (${round.shortLabel})`}
							</span>
							<span className="font-mono text-xs font-semibold text-[var(--sm-orange)] tabular-nums">
								{fmtNum(pctOfIdeal, 1)}%
							</span>
						</div>

						<div className="relative h-2.5 bg-muted/50 rounded-sm overflow-hidden">
							<div
								className="h-full rounded-sm transition-all duration-500 ease-out"
								style={{
									width: `${Math.min(100, pctOfIdeal)}%`,
									background: "var(--sm-orange)",
								}}
							/>
						</div>

						<div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums pt-0.5">
							<div>
								<div className="text-[10px] text-muted-foreground">
									{es ? "IA" : "AI"}
								</div>
								<div className="text-foreground font-semibold">
									{fmtNum(round.aiPts)}
								</div>
							</div>
							<div>
								<div className="text-[10px] text-muted-foreground">
									{es ? "Ideal" : "Ideal"}
								</div>
								<div className="text-foreground font-semibold">
									{fmtNum(round.idealPts)}
								</div>
							</div>
							<div className="text-right">
								<div className="text-[10px] text-muted-foreground">
									{es ? "Brecha" : "Gap"}
								</div>
								<div className="text-[var(--sm-orange)] font-semibold">
									−{fmtNum(gapToIdeal)}
								</div>
							</div>
						</div>
					</div>

					{/* Selected Player Detail with photo & team shield */}
					<div className="py-4">
						<div className="flex items-center gap-3">
							{selectedMedia && (
								<div className="relative w-12 h-12 rounded-md overflow-hidden bg-muted/30 shrink-0 border border-border/60">
									<img
										src={playerPhotoUrl(selectedMedia.photo)}
										alt={selectedPlayer.fullName}
										className="w-full h-full object-cover object-top"
									/>
								</div>
							)}
							<div className="min-w-0 flex-1">
								<div className="flex items-baseline justify-between gap-2">
									<span className="font-sans text-sm font-semibold text-foreground truncate">
										{selectedPlayer.fullName}
									</span>
									<span className="font-mono text-xs text-[var(--sm-orange)] font-semibold tabular-nums shrink-0">
										{fmtEur(selectedPlayer.price)}
									</span>
								</div>
								<div className="font-mono text-[11px] text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1.5">
									{selectedMedia && (
										<img
											src={teamLogoUrl(selectedMedia.logo)}
											alt={selectedMedia.teamShort}
											className="w-4 h-4 object-contain rounded-full bg-white p-0.5 inline-block"
										/>
									)}
									<span>{selectedMedia?.teamShort}</span>
									<span>·</span>
									<span>{selectedPlayer.pos}</span>
									<span>·</span>
									<span className="tabular-nums text-foreground font-medium">
										{fmtNum(selectedPlayer.pts)} pts
									</span>
									{selectedPlayer.swappedIn && (
										<span className="text-[var(--sm-orange)] font-semibold">
											· {es ? "Fichaje" : "Swap in"}
										</span>
									)}
								</div>
							</div>
						</div>
						<p className="font-sans text-xs text-muted-foreground leading-relaxed mt-2.5 m-0">
							{es ? selectedPlayer.noteEs : selectedPlayer.noteEn}
						</p>
						{selectedPlayer.swappedIn &&
							selectedPlayer.replacedNick &&
							PLAYER_MEDIA[selectedPlayer.replacedNick] && (
								<div className="mt-2.5 pt-2 border-t border-border/40 flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
									<img
										src={playerPhotoUrl(
											PLAYER_MEDIA[selectedPlayer.replacedNick]!.photo,
										)}
										alt={selectedPlayer.replacedNick}
										className="w-5 h-5 rounded-full object-cover object-top grayscale opacity-75"
									/>
									<span>
										{es ? "Sale" : "Out"}{" "}
										<span className="line-through">
											{selectedPlayer.replacedNick}
										</span>
									</span>
									<span className="text-[var(--sm-orange)]">→</span>
									<span className="text-foreground font-semibold">
										{es ? "Entra" : "In"} {selectedPlayer.nick}
									</span>
								</div>
							)}
					</div>

					{/* ILP Constraints & Bróker */}
					<div className="py-4 font-mono text-[11px] text-muted-foreground space-y-1 tabular-nums">
						<div className="flex justify-between">
							<span>{es ? "Bróker estimado" : "Estimated Bróker"}</span>
							<span className="text-foreground font-semibold">
								{es
									? `${fmtNum(round.brokerM, 2)} M€`
									: `€${fmtNum(round.brokerM, 2)}M`}
							</span>
						</div>
						<div className="flex justify-between">
							<span>{es ? "Cupos / Extras" : "Cupos / Extras"}</span>
							<span className="text-foreground">
								✓ {round.cupos} / {round.extras}
							</span>
						</div>
						<div className="flex justify-between">
							<span>{es ? "Cambios usados (≤ 4)" : "Swaps used (≤ 4)"}</span>
							<span className="text-foreground">✓ {round.transfers}</span>
						</div>
					</div>

					<div className="pt-4">
						<p className="font-sans text-xs text-muted-foreground leading-relaxed m-0">
							{es ? round.summaryEs : round.summaryEn}
						</p>
					</div>
				</div>
			</div>

			<figcaption className="mt-5 pt-3 border-t border-border/40 font-mono text-[11px] text-muted-foreground leading-relaxed">
				{es
					? "Fotos de jugadores y escudos servidos directamente desde el CDN oficial del SuperManager ACB. J8* muestra el paquete exacto sellado con hash antes del cierre (context-v3, 129,8 pts); J1–J7 ilustran las rotaciones semanales de la IA ajustadas a los totales verificados (1.237,8 pts frente al ideal de 1.921,6 pts; 64,4 %)."
					: "Player portraits and club shields fetched directly from the official SuperManager ACB CDN. J8* shows the exact hash-frozen pre-deadline packet (context-v3, 129.8 pts); J1–J7 illustrate weekly AI rotations scaled to the verified totals (1,237.8 pts vs. the 1,921.6 hindsight ideal; 64.4%)."}
			</figcaption>
		</figure>
	);
}

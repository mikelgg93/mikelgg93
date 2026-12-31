import { useEffect, useRef, useState } from "react";
import {
	AI_V1_CUM_TOP_PCT,
	type Position,
	REAL_AI_ROUNDS_J1_J12,
	REAL_AI_ROUNDS_V1_J1_J14,
	REAL_IDEAL_ROUNDS_J1_J15,
	type RealCourtPlayer,
} from "./j12Data";

interface CourtLineupOptimizerProps {
	lang?: "en" | "es";
	onlyRound?: number;
}

// Exact legal Ideal 10 nicks per completed round (J1–J13) from official ACB box scores
const IDEAL_10_BY_ROUND: Record<number, Set<string>> = {
	1: new Set([
		"Alonso",
		"Balcerowski",
		"Batemon",
		"Brankovic",
		"Hernangómez",
		"Hilliard",
		"Hlinason",
		"McGhee",
		"Pérez",
		"Rubio",
	]),
	2: new Set([
		"Allen",
		"Audige",
		"Brown",
		"Duarte",
		"Maledon",
		"Mavra",
		"Mirotic",
		"Pradilla",
		"Puerto",
		"Sedekerskis",
	]),
	3: new Set([
		"Akinjo",
		"Alonso",
		"Birutis",
		"Brazdeikis",
		"Brown",
		"Kurucs",
		"Pantzar",
		"Sanz",
		"Sarr",
		"Soriano",
	]),
	4: new Set([
		"Alonso",
		"Birutis",
		"Hunt",
		"Kuric",
		"N'Guessan",
		"Ndiaye",
		"Pérez",
		"Rivero",
		"Rubio",
		"Vives",
	]),
	5: new Set([
		"Cate",
		"Ennis",
		"Fernández",
		"Krampelj",
		"Luwawu",
		"Maledon",
		"Noua",
		"Pluta",
		"Reyes",
		"Sako",
	]),
	6: new Set([
		"Alonso",
		"Andric",
		"Birutis",
		"Hlinason",
		"Joksimovic",
		"Pradilla",
		"Sant-Roos",
		"Uleckas",
		"Verge",
		"Vives",
	]),
	7: new Set([
		"Balcerowski",
		"Batemon",
		"Brussino",
		"Notae",
		"Oriola",
		"Parra",
		"Pradilla",
		"Simmons",
		"Soriano",
		"Uleckas",
	]),
	8: new Set([
		"Birutis",
		"Bolton",
		"Brizuela",
		"García",
		"Hernangómez",
		"Laprovittola",
		"Lobaco",
		"Martin",
		"Sulejmanovic",
		"Ubal",
	]),
	9: new Set([
		"Balcerowski",
		"Diaz",
		"Guy",
		"Kamenjas",
		"Normantas",
		"Noua",
		"Paulí",
		"Pustovyi",
		"Rubio",
		"Verge",
	]),
	10: new Set([
		"Brooks",
		"Duarte",
		"Forrest",
		"Guy",
		"Llull",
		"Ndiaye",
		"Oriola",
		"Pansa",
		"Pradilla",
		"Simmons",
	]),
	11: new Set([
		"Audige",
		"Bell-Haynes",
		"Birgander",
		"Duarte",
		"Fernández",
		"Hlinason",
		"Oriola",
		"Parra",
		"Robinson",
		"Tavares",
	]),
	12: new Set([
		"Alonso",
		"Birutis",
		"Cate",
		"Duarte",
		"Hilliard",
		"Parra",
		"Perry",
		"Shorts",
		"Soriano",
		"Tavares",
	]),
	13: new Set([
		"Dibba",
		"Ennis",
		"Kurucs",
		"Meindl",
		"Oriola",
		"Pluta",
		"Punter",
		"Tavares",
		"Van Beck",
		"Verge",
	]),
	14: new Set([
		"Conditt",
		"Kuric",
		"López-A.",
		"Parra",
		"Perry",
		"Pérez",
		"Shermadini",
		"Simmons",
		"Soriano",
		"Sulejmanovic",
	]),
	15: new Set([
		"Cate",
		"Diaz",
		"Ennis",
		"Glas",
		"Hilliard",
		"Hlinason",
		"Maric",
		"N'Guessan",
		"Somogyi",
		"Verge",
	]),
};

const playerPhotoUrl = (photo: string) =>
	`https://supermanager.acb.com/files/player/${photo}`;
const teamLogoUrl = (logo: string) =>
	`https://supermanager.acb.com/files/logo/${logo}`;

// Official SuperManager ACB position bar colors (Green = Base, Blue = Alero, Orange = Pívot)
const POS_BAR: Record<Position, string> = {
	Base: "#4caf50",
	Alero: "#0ea5e9",
	Pivot: "#f59e0b",
};

function PlayerTile({
	pl,
	selected,
	isForecast,
	isIdeal,
	es,
	onSelect,
}: {
	pl: RealCourtPlayer;
	selected: boolean;
	isForecast?: boolean;
	isIdeal?: boolean;
	es?: boolean;
	onSelect: () => void;
}) {
	const hasTransfer = Boolean(pl.swappedIn && pl.replacedNick);

	const cardInner = (
		<div
			className={`relative z-10 flex flex-col items-center rounded-md bg-background/95 dark:bg-[#191b1f]/95 transition-all duration-200 overflow-hidden border ${
				hasTransfer ? "w-[74%] ml-auto mt-6 shadow-lg" : "w-full shadow-sm"
			} ${
				selected
					? "border-foreground ring-1 ring-foreground/60 -translate-y-0.5"
					: pl.swappedIn || pl.pickedByAi
						? "border-[var(--sm-orange)]"
						: "border-border/70 hover:border-foreground/50"
			}`}
		>
			<div className="relative w-full aspect-[5/5.2] bg-muted/30 overflow-hidden">
				{pl.photo ? (
					<img
						src={playerPhotoUrl(pl.photo)}
						alt={pl.fullName}
						loading="lazy"
						decoding="async"
						className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
					/>
				) : (
					<div className="w-full h-full flex items-center justify-center font-sans text-xs text-muted-foreground">
						{pl.nick.slice(0, 2)}
					</div>
				)}

				<span
					className={`absolute top-1 left-1 px-1 py-0.5 rounded-[3px] font-sans text-[7.5px] sm:text-[8.5px] font-semibold leading-none tabular-nums ${
						pl.swappedIn || pl.pickedByAi
							? "bg-[var(--sm-orange)] text-white"
							: "bg-background/85 text-foreground"
					}`}
				>
					{isForecast ? `~${pl.pred.toFixed(1)}` : pl.pts.toFixed(1)}
				</span>

				{pl.cupo && (
					<span
						title="Cupo"
						className="absolute top-1 right-1 w-3 h-3 rounded-full overflow-hidden ring-1 ring-black/20 flex flex-col"
					>
						<span className="h-[28%] bg-[#c60b1e]" />
						<span className="h-[44%] bg-[#ffc400]" />
						<span className="h-[28%] bg-[#c60b1e]" />
					</span>
				)}
				{pl.extra && (
					<span
						title="Extracomunitario"
						className="absolute top-1 right-1 w-3 h-3 rounded-full bg-[#2563eb] ring-1 ring-white/80 flex items-center justify-center"
					>
						<span className="w-2 h-[1.5px] bg-white -rotate-45 block" />
					</span>
				)}

				{pl.logo && (
					<span
						className={`absolute bottom-1 left-1 rounded-full bg-white shadow-sm ring-1 ring-black/10 p-0.5 flex items-center justify-center overflow-hidden ${
							hasTransfer
								? "w-3.5 h-3.5 sm:w-4.5 sm:h-4.5"
								: "w-4.5 h-4.5 sm:w-6 sm:h-6"
						}`}
					>
						<img
							src={teamLogoUrl(pl.logo)}
							alt={pl.teamShort}
							loading="lazy"
							decoding="async"
							className="w-full h-full object-contain"
						/>
					</span>
				)}

				{isIdeal && (
					<span
						title={
							es
								? "En el 10 ideal de la jornada"
								: "Finished in the round's Ideal 10"
						}
						className="absolute bottom-1 right-1 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-amber-400/95 text-amber-950 shadow-sm ring-1 ring-amber-950/20 flex items-center justify-center"
					>
						<svg
							viewBox="0 0 20 20"
							fill="currentColor"
							className="w-2.5 h-2.5 sm:w-3 sm:h-3"
							aria-hidden="true"
						>
							<path d="M2.5 15h15v1.5h-15V15zm1-1.5L2 6.5l4.2 3L10 4.5l3.8 5L18 6.5l-1.5 7h-13z" />
						</svg>
					</span>
				)}
			</div>

			<div className="w-full px-1 py-0.5 text-center bg-background/95 dark:bg-[#191b1f]">
				<div
					className={`font-sans font-semibold text-foreground truncate leading-tight ${
						hasTransfer ? "text-[9.5px]" : "text-[10.5px]"
					}`}
				>
					{pl.nick}
				</div>
				<div
					className="font-sans text-[7.5px] sm:text-[8.5px] text-muted-foreground tabular-nums truncate leading-tight"
					title={
						pl.q10 !== undefined && pl.q90 !== undefined
							? `${es ? "Media estimada" : "Est. mean"}: ${pl.pred.toFixed(1)} (P10 ${pl.q10.toFixed(1)} – P90 ${pl.q90.toFixed(1)})`
							: `${es ? "Media estimada" : "Est. mean"}: ${pl.pred.toFixed(1)}`
					}
				>
					{isForecast
						? pl.q10 !== undefined && pl.q90 !== undefined
							? `${pl.q10.toFixed(0)}–${pl.q90.toFixed(0)}`
							: `~${pl.pred.toFixed(1)}`
						: `${es ? "est" : "est"} ${pl.pred.toFixed(1)}${pl.q10 !== undefined && pl.q90 !== undefined ? ` (${pl.q10.toFixed(0)}–${pl.q90.toFixed(0)})` : ""}`}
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
			{hasTransfer && (
				<div
					aria-hidden="true"
					className="absolute top-0 left-0 w-[68%] flex flex-col items-center rounded-md overflow-hidden border border-border/80 bg-muted/70 dark:bg-[#14161a] shadow-sm pointer-events-none transition-transform duration-200 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5"
				>
					<div className="relative w-full aspect-[5/5.2] bg-muted/40 overflow-hidden">
						{pl.replacedPhoto ? (
							<img
								src={playerPhotoUrl(pl.replacedPhoto)}
								alt=""
								loading="lazy"
								decoding="async"
								className="w-full h-full object-cover object-top grayscale opacity-75"
							/>
						) : (
							<div className="w-full h-full flex items-center justify-center font-sans text-[10px] text-muted-foreground">
								{pl.replacedNick?.slice(0, 2)}
							</div>
						)}
						<span className="absolute top-1 left-1 font-sans text-[8px] font-semibold text-white bg-black/75 px-1 py-0.5 rounded-[2px] leading-none">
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

const AI_CUM_TOP_PCT = [
	5.0, 37.6, 24.6, 19.4, 16.2, 13.4, 12.3, 18.4, 19.4, 11.5, 13.0, 12.8, 16.2,
	14.4, 12.5,
];

export default function CourtLineupOptimizer({
	lang = "en",
	onlyRound,
}: CourtLineupOptimizerProps) {
	const es = lang === "es";
	const locale = es ? "es-ES" : "en-US";
	const isLocked = typeof onlyRound === "number";
	const lockedIdx = isLocked ? Math.max(0, onlyRound - 1) : 0;
	const figRef = useRef<HTMLElement>(null);
	const userInteractedRef = useRef<boolean>(isLocked);
	const [modelKey, setModelKey] = useState<"v2" | "v1" | "ideal">("v2");
	const defaultIdx = isLocked
		? lockedIdx
		: Math.max(0, REAL_AI_ROUNDS_J1_J12.length - 1);
	const [roundIdx, setRoundIdx] = useState<number>(defaultIdx);
	const [playing, setPlaying] = useState<boolean>(false);
	const roundsList =
		modelKey === "v2"
			? REAL_AI_ROUNDS_J1_J12
			: modelKey === "v1"
				? REAL_AI_ROUNDS_V1_J1_J14
				: REAL_IDEAL_ROUNDS_J1_J15;
	const round = roundsList[roundIdx] ?? roundsList[roundsList.length - 1]!;
	const [selectedNick, setSelectedNick] = useState<string>(
		round.players[0]!.nick,
	);

	// Animation is disabled by default; only runs when user explicitly clicks Play.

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
				const next = (prev + 1) % roundsList.length;
				const nextRound = roundsList[next]!;
				const incoming =
					nextRound.players.find((p) => p.swappedIn) ?? nextRound.players[0]!;
				setSelectedNick(incoming.nick);
				return next;
			});
		}, 2200);
		return () => window.clearInterval(timer);
	}, [playing, modelKey, roundsList]);

	const selectedPlayer =
		round.players.find((p) => p.nick === selectedNick) ?? round.players[0]!;

	const guards = round.players.filter((p) => p.pos === "Base");
	const wings = round.players.filter((p) => p.pos === "Alero");
	const bigs = round.players.filter((p) => p.pos === "Pivot");

	const isForecast = Boolean(round.isForecast);
	const roundIdeal10 = !isForecast
		? REAL_IDEAL_ROUNDS_J1_J15.find((r) => r.round === round.round)
		: undefined;
	const pctOfIdeal =
		!isForecast && round.idealPts > 0
			? (round.aiPts / round.idealPts) * 100
			: 0;
	const gapToIdeal = !isForecast ? round.idealPts - round.aiPts : 0;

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

	const activeTopPctArr =
		modelKey === "v2" ? AI_CUM_TOP_PCT : AI_V1_CUM_TOP_PCT;
	const cumTopPct =
		activeTopPctArr[roundIdx] ?? (modelKey === "v2" ? 12.5 : 8.9);

	return (
		<figure
			ref={figRef}
			className="not-prose my-10 border-y border-border/60 py-7"
		>
			{/* Model Switcher: Full CatBoost (v2) vs ACB-only (v1) vs Ideal 10 */}
			{!isLocked && (
				<div className="flex flex-wrap items-center gap-2 mb-4">
					{(
						[
							[
								"v2",
								es
									? "CatBoost completo · Menor error (2.478,4 pts · Top 12,5 %)"
									: "Full CatBoost · Lowest error (2,478.4 pts · Top 12.5%)",
							],
							[
								"v1",
								es
									? "CatBoost solo ACB · Mayor puntuación (2.525,4 pts · Top 8,9 %)"
									: "ACB-only CatBoost · Highest score (2,525.4 pts · Top 8.9%)",
							],
							[
								"ideal",
								es
									? "Equipo ideal de la jornada (con estimaciones IA)"
									: "Round Ideal 10 (with AI pre-game forecasts)",
							],
						] as const
					).map(([id, label]) => {
						const active = modelKey === id;
						return (
							<button
								key={id}
								type="button"
								onClick={() => {
									userInteractedRef.current = true;
									setPlaying(false);
									setModelKey(id);
									const targetList =
										id === "v2"
											? REAL_AI_ROUNDS_J1_J12
											: id === "v1"
												? REAL_AI_ROUNDS_V1_J1_J14
												: REAL_IDEAL_ROUNDS_J1_J15;
									const nextIdx = Math.min(roundIdx, targetList.length - 1);
									setRoundIdx(nextIdx);
									const r = targetList[nextIdx] ?? targetList[0]!;
									const focus =
										r.players.find((p) => p.swappedIn || p.pickedByAi) ??
										r.players[0]!;
									setSelectedNick(focus.nick);
								}}
								className={`px-2.5 py-1.5 rounded-sm border font-sans text-[11px] transition-colors cursor-pointer ${
									active
										? "border-[var(--sm-orange)] bg-[var(--sm-orange)]/10 text-foreground font-semibold"
										: "border-border/60 text-muted-foreground hover:text-foreground hover:border-border"
								}`}
							>
								{label}
							</button>
						);
					})}
				</div>
			)}

			{/* Header & J1–J16 Round Switcher + Play */}
			<div className="flex flex-wrap items-baseline justify-between gap-4 mb-5">
				<div>
					<div className="font-sans text-sm font-medium text-foreground">
						{isLocked
							? es
								? `Plantilla inicial real de la IA en la Jornada ${round.round} (5,00 M€)`
								: `Actual AI starting ten-man roster in Round ${round.round} (€5.00M)`
							: modelKey === "ideal"
								? es
									? `Equipo ideal de la Jornada ${round.round} · Valoración real vs. estimación previa de la IA`
									: `Round ${round.round} Ideal 10 · Actual score vs. AI pre-game forecast`
								: es
									? "Equipo real de la IA por jornada (J1–J15 + predicción en vivo J16★)"
									: "Real AI roster by round (J1–J15 + live J16★ forecast)"}
					</div>
					<div className="font-sans text-[11px] text-muted-foreground mt-0.5">
						{modelKey === "ideal"
							? es
								? `10 ideal J${round.round}: ${fmtNum(round.aiPts)} pts reales (la IA estimaba ${fmtNum(round.predPts)} pts · ${round.players.filter((p) => p.pickedByAi).length}/10 fichados por la IA)`
								: `Round ${round.round} Ideal 10: ${fmtNum(round.aiPts)} actual pts (AI projected ${fmtNum(round.predPts)} pts · ${round.players.filter((p) => p.pickedByAi).length}/10 drafted by AI)`
							: isForecast
								? es
									? `Predicción en vivo J${round.round} (cierre 2 ene · 18:00 CET): ${fmtNum(round.predPts)} pts proyectados · ${round.transfers} cambios`
									: `Live J${round.round} forecast (locks Jan 2 · 18:00 CET): ${fmtNum(round.predPts)} projected pts · ${round.transfers} swaps`
								: es
									? `Ranking acumulado J1–J${round.round}: Top ${fmtNum(cumTopPct)} % de 98.828 equipos (${fmtNum(round.cumAiPts)} pts)`
									: `Cumulative J1–J${round.round} rank: Top ${fmtNum(cumTopPct)}% of 98,828 teams (${fmtNum(round.cumAiPts)} pts)`}
					</div>
				</div>

				{!isLocked && (
					<div className="flex flex-wrap items-center gap-2">
						<button
							type="button"
							onClick={() => {
								userInteractedRef.current = true;
								setPlaying((p) => !p);
							}}
							className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-border/70 font-sans text-[11px] text-foreground hover:border-[var(--sm-orange)] transition-colors cursor-pointer"
						>
							<span>{playing ? "❚❚" : "▶"}</span>
							<span>
								{playing
									? es
										? "Pausar"
										: "Pause"
									: es
										? "Animar J1→J14"
										: "Play J1→J14"}
							</span>
						</button>

						<div
							role="tablist"
							aria-label={es ? "Seleccionar jornada" : "Select round"}
							className="flex flex-wrap items-center gap-0.5 border-b border-border/50"
						>
							{roundsList.map((r, idx) => {
								const active = idx === roundIdx;
								return (
									<button
										key={r.id}
										type="button"
										role="tab"
										aria-selected={active}
										onClick={() => {
											userInteractedRef.current = true;
											setPlaying(false);
											setRoundIdx(idx);
											const focus =
												r.players.find((p) => p.swappedIn) ?? r.players[0]!;
											setSelectedNick(focus.nick);
										}}
										className={`px-1.5 pb-2 pt-1 min-h-[34px] font-sans text-[10.5px] font-medium transition-colors cursor-pointer border-b-2 -mb-px ${
											active
												? "border-[var(--sm-orange)] text-foreground font-semibold"
												: r.isForecast
													? "border-transparent text-[var(--sm-orange)] hover:opacity-80"
													: "border-transparent text-muted-foreground hover:text-foreground"
										}`}
									>
										{r.isForecast ? `${r.shortLabel}★` : r.shortLabel}
									</button>
								);
							})}
						</div>
					</div>
				)}
			</div>

			{/* SuperManager Vertical Full-Court Lineup + Right Ledger */}
			<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
				<div className="lg:col-span-7">
					<div className="relative rounded-md border border-border/80 bg-muted/15 dark:bg-[#16181c] p-2 sm:p-4 overflow-hidden">
						<svg
							viewBox="0 0 420 510"
							preserveAspectRatio="none"
							className="absolute inset-0 w-full h-full pointer-events-none"
							aria-hidden="true"
						>
							<rect
								x="14"
								y="12"
								width="392"
								height="486"
								fill="none"
								stroke="var(--border)"
								strokeWidth="1.4"
							/>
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

						<div className="relative z-10 space-y-2.5 sm:space-y-4 py-1">
							<div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
								{guards.map((pl, idx) => (
									<div
										key={`${round.id}-${pl.nick}`}
										className={idx === 0 ? "col-start-2" : ""}
									>
										<PlayerTile
											pl={pl}
											selected={pl.nick === selectedPlayer.nick}
											isForecast={isForecast}
											isIdeal={
												!isForecast &&
												Boolean(IDEAL_10_BY_ROUND[round.round]?.has(pl.nick))
											}
											es={es}
											onSelect={() => {
												setPlaying(false);
												setSelectedNick(pl.nick);
											}}
										/>
									</div>
								))}
							</div>

							<div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
								{wings.map((pl) => (
									<PlayerTile
										key={`${round.id}-${pl.nick}`}
										pl={pl}
										selected={pl.nick === selectedPlayer.nick}
										isForecast={isForecast}
										isIdeal={
											!isForecast &&
											Boolean(IDEAL_10_BY_ROUND[round.round]?.has(pl.nick))
										}
										es={es}
										onSelect={() => {
											setPlaying(false);
											setSelectedNick(pl.nick);
										}}
									/>
								))}
							</div>

							<div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
								{bigs.map((pl) => (
									<PlayerTile
										key={`${round.id}-${pl.nick}`}
										pl={pl}
										selected={pl.nick === selectedPlayer.nick}
										isForecast={isForecast}
										isIdeal={
											!isForecast &&
											Boolean(IDEAL_10_BY_ROUND[round.round]?.has(pl.nick))
										}
										es={es}
										onSelect={() => {
											setPlaying(false);
											setSelectedNick(pl.nick);
										}}
									/>
								))}
							</div>
						</div>
					</div>

					<div className="flex flex-wrap items-center gap-4 mt-3 font-sans text-[11px] text-muted-foreground">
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
						{!isLocked && (
							<span className="inline-flex items-center gap-1.5 text-[var(--sm-orange)]">
								<span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--sm-orange)] inline-block" />
								{es ? "Fichaje apilado" : "Stacked swap"}
							</span>
						)}
						<span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
							<svg
								viewBox="0 0 20 20"
								fill="currentColor"
								className="w-3.5 h-3.5"
								aria-hidden="true"
							>
								<path d="M2.5 15h15v1.5h-15V15zm1-1.5L2 6.5l4.2 3L10 4.5l3.8 5L18 6.5l-1.5 7h-13z" />
							</svg>
							{es ? "En el 10 ideal" : "Round Ideal 10"}
						</span>
					</div>
				</div>

				{/* Right column: Distance to Ideal Round Team + Selected Player */}
				<div className="lg:col-span-5 divide-y divide-border/50">
					<div className="pb-4 space-y-3">
						<div className="flex items-baseline justify-between gap-2">
							<span className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">
								{isForecast
									? es
										? `Predicción en vivo · Próxima jornada (J${round.round})`
										: `Live prospective forecast · Next round (J${round.round})`
									: es
										? `Marcador de la jornada (${round.shortLabel})`
										: `Round scoreboard (${round.shortLabel})`}
							</span>
							{isForecast ? (
								<span className="font-sans text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-sm bg-[var(--sm-orange)]/15 text-[var(--sm-orange)]">
									{es ? "En vivo" : "Live"}
								</span>
							) : (
								<span className="font-sans text-xs font-semibold text-[var(--sm-orange)] tabular-nums">
									{fmtNum(pctOfIdeal, 1)}% {es ? "del ideal" : "of ideal"}
								</span>
							)}
						</div>

						{!isForecast && (
							<div className="relative h-2.5 bg-muted/50 rounded-sm overflow-hidden">
								<div
									className="h-full rounded-sm transition-all duration-500 ease-out"
									style={{
										width: `${Math.min(100, pctOfIdeal)}%`,
										background: "var(--sm-orange)",
									}}
								/>
							</div>
						)}

						<div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5 font-sans text-[11px] tabular-nums pt-0.5">
							<div className="rounded-sm border border-border/50 bg-muted/20 px-2.5 py-1.5">
								<div className="text-[10px] text-muted-foreground">
									{es ? "Estimado IA" : "AI Projected"}
								</div>
								<div className="text-foreground font-semibold text-xs">
									{fmtNum(round.predPts)}
								</div>
							</div>
							<div className="rounded-sm border border-[var(--sm-orange)]/40 bg-[var(--sm-orange)]/5 px-2.5 py-1.5">
								<div className="text-[10px] text-muted-foreground">
									{modelKey === "ideal"
										? es
											? "Real 10 ideal"
											: "Ideal 10 Actual"
										: es
											? "Real IA · Ranking"
											: "AI Actual · Rank"}
								</div>
								<div className="text-[var(--sm-orange)] font-semibold text-xs">
									{isForecast
										? es
											? "2–3 ene"
											: "Jan 2–3"
										: modelKey === "ideal"
											? `${fmtNum(round.aiPts)} (${round.players.filter((p) => p.pickedByAi).length}/10 IA)`
											: `${fmtNum(round.aiPts)} · Top ${fmtNum(cumTopPct)}%`}
								</div>
							</div>
							<div className="rounded-sm border border-border/50 bg-muted/20 px-2.5 py-1.5">
								<div className="text-[10px] text-muted-foreground">
									{es ? "Mejor equipo (#1)" : "Best team (#1)"}
								</div>
								<div className="text-foreground font-semibold text-xs">
									{isForecast ? "—" : fmtNum(round.leaderPts)}
								</div>
							</div>
							<div className="rounded-sm border border-border/50 bg-muted/20 px-2.5 py-1.5">
								<div className="text-[10px] text-muted-foreground">
									{es ? "Ideal continuo (≤4)" : "Continuous ideal"}
								</div>
								<div className="text-foreground font-semibold text-xs">
									{isForecast
										? "—"
										: `${fmtNum(round.idealPts)} (−${fmtNum(gapToIdeal)})`}
								</div>
							</div>
							<button
								type="button"
								disabled={isForecast || !roundIdeal10 || isLocked}
								onClick={() => {
									if (!roundIdeal10 || isLocked) return;
									userInteractedRef.current = true;
									setPlaying(false);
									setModelKey("ideal");
									const idx = REAL_IDEAL_ROUNDS_J1_J15.findIndex(
										(r) => r.round === round.round,
									);
									if (idx >= 0) setRoundIdx(idx);
									const focus =
										roundIdeal10.players.find((p) => p.pickedByAi) ??
										roundIdeal10.players[0]!;
									setSelectedNick(focus.nick);
								}}
								className={`col-span-2 sm:col-span-4 lg:col-span-2 text-left rounded-sm border px-2.5 py-1.5 transition-colors flex items-center justify-between gap-2 ${
									modelKey === "ideal"
										? "border-amber-500/50 bg-amber-500/10"
										: "border-border/50 bg-muted/20 hover:border-amber-500/40 cursor-pointer disabled:cursor-default disabled:hover:border-border/50"
								}`}
							>
								<div>
									<div className="text-[10px] text-muted-foreground">
										{es
											? `Equipo ideal de la jornada (${round.shortLabel})`
											: `Round Ideal 10 (${round.shortLabel})`}
									</div>
									<div className="text-foreground font-semibold text-xs">
										{isForecast || !roundIdeal10
											? "—"
											: `${fmtNum(roundIdeal10.aiPts)} pts`}
										{roundIdeal10 && !isForecast && (
											<span className="font-normal text-[10.5px] text-muted-foreground ml-1.5">
												({es ? "est. IA" : "AI est."}{" "}
												{fmtNum(roundIdeal10.predPts)} ·{" "}
												{
													roundIdeal10.players.filter((p) => p.pickedByAi)
														.length
												}
												/10 {es ? "en IA" : "in AI"})
											</span>
										)}
									</div>
								</div>
								{!isForecast &&
									roundIdeal10 &&
									!isLocked &&
									modelKey !== "ideal" && (
										<span className="text-[10px] font-medium text-amber-600 dark:text-amber-400 shrink-0">
											{es ? "Ver 10 ideal →" : "View Ideal 10 →"}
										</span>
									)}
							</button>
						</div>
					</div>

					{/* Selected Player Detail */}
					<div className="py-4">
						<div className="flex items-center gap-3">
							{selectedPlayer.photo && (
								<div className="relative w-12 h-12 rounded-md overflow-hidden bg-muted/30 shrink-0 border border-border/60">
									<img
										src={playerPhotoUrl(selectedPlayer.photo)}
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
									<span className="font-sans text-xs text-[var(--sm-orange)] font-semibold tabular-nums shrink-0">
										{fmtEur(selectedPlayer.price)}
									</span>
								</div>
								<div className="font-sans text-[11px] text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1.5">
									{selectedPlayer.logo && (
										<img
											src={teamLogoUrl(selectedPlayer.logo)}
											alt={selectedPlayer.teamShort}
											className="w-4 h-4 object-contain rounded-full bg-white p-0.5 inline-block"
										/>
									)}
									<span>{selectedPlayer.teamShort}</span>
									<span>·</span>
									<span>{selectedPlayer.pos}</span>
									{modelKey === "ideal" && (
										<>
											<span>·</span>
											<span
												className={
													selectedPlayer.pickedByAi
														? "text-[var(--sm-orange)] font-semibold"
														: "text-muted-foreground"
												}
											>
												{selectedPlayer.pickedByAi
													? es
														? "✓ Fichado por la IA"
														: "✓ Drafted by AI"
													: es
														? "No elegido por la IA"
														: "Not drafted by AI"}
											</span>
										</>
									)}
								</div>
							</div>
						</div>

						{/* Explicit Real vs Estimated Mean (P10–P90) bar */}
						<div className="mt-3 grid grid-cols-2 gap-2 font-sans text-[11px] tabular-nums">
							<div className="rounded-sm border border-border/50 bg-muted/20 px-2.5 py-1.5">
								<div className="text-[10px] text-muted-foreground">
									{es ? "Valoración real" : "Actual score"}
								</div>
								<div className="flex items-baseline gap-1.5">
									<span className="text-foreground font-semibold text-xs">
										{isForecast ? "—" : `${fmtNum(selectedPlayer.pts)} pts`}
									</span>
									{!isForecast &&
										selectedPlayer.q10 !== undefined &&
										selectedPlayer.q90 !== undefined && (
											<span
												className={`text-[9.5px] font-semibold ${
													selectedPlayer.pts > selectedPlayer.q90
														? "text-emerald-600 dark:text-emerald-400"
														: selectedPlayer.pts < selectedPlayer.q10
															? "text-rose-500"
															: "text-muted-foreground"
												}`}
											>
												{selectedPlayer.pts > selectedPlayer.q90
													? "▲ > P90"
													: selectedPlayer.pts < selectedPlayer.q10
														? "▼ < P10"
														: es
															? "En banda"
															: "In band"}
											</span>
										)}
								</div>
							</div>
							<div className="rounded-sm border border-border/50 bg-muted/20 px-2.5 py-1.5">
								<div className="text-[10px] text-muted-foreground">
									{es ? "Media est. (P10–P90)" : "Est. mean (P10–P90)"}
								</div>
								<div className="text-foreground font-semibold text-xs">
									{fmtNum(selectedPlayer.pred)}
									{selectedPlayer.q10 !== undefined &&
										selectedPlayer.q90 !== undefined && (
											<span className="font-normal text-[10.5px] text-muted-foreground ml-1">
												({fmtNum(selectedPlayer.q10)} –{" "}
												{fmtNum(selectedPlayer.q90)})
											</span>
										)}
								</div>
							</div>
						</div>

						{selectedPlayer.swappedIn && selectedPlayer.replacedNick && (
							<div className="mt-2.5 pt-2 border-t border-border/40 flex items-center gap-2 font-sans text-[11px] text-muted-foreground">
								{selectedPlayer.replacedPhoto && (
									<img
										src={playerPhotoUrl(selectedPlayer.replacedPhoto)}
										alt={selectedPlayer.replacedNick}
										className="w-5 h-5 rounded-full object-cover object-top grayscale opacity-75"
									/>
								)}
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
					<div className="py-4 font-sans text-[11px] text-muted-foreground space-y-1 tabular-nums">
						<div className="flex justify-between">
							<span>{es ? "Bróker tras jornada" : "Post-round Bróker"}</span>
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
							{modelKey === "v2"
								? es
									? "Plantilla real elegida por el optimizador con Bróker adaptativo a partir del modelo CatBoost completo (entrenado antes de julio de 2026), incluyendo J14 y J15 en vivo congeladas antes del cierre (170,8 y 187,6 pts · 2.478,4 acumulados)."
									: "Actual squad picked by the market-adaptive Bróker optimizer from the full CatBoost model (trained pre-July 2026), including untouched live Rounds 14 and 15 locked before tip-off (170.8 and 187.6 pts · 2,478.4 cumulative)."
								: es
									? "Plantilla real del modelo CatBoost solo ACB (con Bróker fijo): mayor error medio, pero impulsado hasta el Top 8,9 % tras J15 (2.525,4 pts · 8,60 M€)."
									: "Actual squad from the ACB-only CatBoost model (fixed Bróker): higher average error, yet sitting at ~Top 8.9% through J15 (2,525.4 pts · €8.60M)."}
						</p>
					</div>
				</div>
			</div>

			<figcaption className="mt-5 pt-3 border-t border-border/40 font-sans text-[11px] text-muted-foreground leading-relaxed">
				{modelKey === "v2"
					? es
						? "Plantillas reales J1–J15 (con J14 y J15 congeladas en vivo: 170,8 y 187,6 pts) + predicción J16★ de CatBoost completo + Bróker adaptativo (2.478,4 pts · 8,60 M€ · ~Top 12,5 % frente al equipo ideal continuo de 4.061,0 pts). Fotos y escudos del CDN oficial del SuperManager ACB."
						: "Exact J1–J15 rosters (with J14 and J15 locked live: 170.8 and 187.6 pts) + live J16★ forecast from Full CatBoost + market-adaptive Bróker (2,478.4 pts · €8.60M · ~Top 12.5% vs. 4,061.0 continuous ideal team). Portraits and shields from the official SuperManager ACB CDN."
					: es
						? "Plantillas reales J1–J15 + predicción J16★ de CatBoost solo ACB + Bróker fijo (2.525,4 pts · 8,60 M€ · ~Top 8,9 % frente al equipo ideal continuo de 4.061,0 pts). Fotos y escudos del CDN oficial del SuperManager ACB."
						: "Exact J1–J15 rosters + live J16★ forecast from ACB-only CatBoost + fixed Bróker (2,525.4 pts · €8.60M · ~Top 8.9% vs. 4,061.0 continuous ideal team). Portraits and shields from the official SuperManager ACB CDN."}
			</figcaption>
		</figure>
	);
}

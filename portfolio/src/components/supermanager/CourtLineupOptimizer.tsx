import { useEffect, useRef, useState } from "react";
import {
	AI_V1_CUM_TOP_PCT,
	type Position,
	REAL_AI_ROUNDS_J1_J12,
	REAL_AI_ROUNDS_V1_J1_J14,
	type RealCourtPlayer,
} from "./j12Data";

interface CourtLineupOptimizerProps {
	lang?: "en" | "es";
}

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
	onSelect,
}: {
	pl: RealCourtPlayer;
	selected: boolean;
	isForecast?: boolean;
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
					: pl.swappedIn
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
					<div className="w-full h-full flex items-center justify-center font-mono text-xs text-muted-foreground">
						{pl.nick.slice(0, 2)}
					</div>
				)}

				<span
					className={`absolute top-1 left-1 px-1 py-0.5 rounded-[3px] font-mono text-[8.5px] font-semibold leading-none tabular-nums ${
						pl.swappedIn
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
							hasTransfer ? "w-4.5 h-4.5" : "w-6 h-6"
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
			</div>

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
							<div className="w-full h-full flex items-center justify-center font-mono text-[10px] text-muted-foreground">
								{pl.replacedNick?.slice(0, 2)}
							</div>
						)}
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

const AI_CUM_TOP_PCT = [
	5.0, 37.6, 24.6, 19.4, 16.2, 13.4, 12.3, 18.4, 19.4, 11.5, 13.0, 12.8, 16.2,
];

export default function CourtLineupOptimizer({
	lang = "en",
}: CourtLineupOptimizerProps) {
	const es = lang === "es";
	const locale = es ? "es-ES" : "en-US";
	const figRef = useRef<HTMLElement>(null);
	const userInteractedRef = useRef<boolean>(false);
	const [modelKey, setModelKey] = useState<"v2" | "v1">("v2");
	const [roundIdx, setRoundIdx] = useState<number>(0); // Start from J1 and auto-play when visible
	const [playing, setPlaying] = useState<boolean>(false);
	const roundsList =
		modelKey === "v2" ? REAL_AI_ROUNDS_J1_J12 : REAL_AI_ROUNDS_V1_J1_J14;
	const round = roundsList[roundIdx] ?? roundsList[0]!;
	const [selectedNick, setSelectedNick] = useState<string>(
		round.players[0]!.nick,
	);

	// Auto-start smooth J1 -> J12 animation once scrolled into view (unless reduced-motion or user interacted)
	useEffect(() => {
		const el = figRef.current;
		if (!el) return;
		const reduced =
			typeof window !== "undefined" &&
			window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		if (reduced) {
			setRoundIdx(12);
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries[0]?.isIntersecting && !userInteractedRef.current) {
					setPlaying(true);
					observer.disconnect();
				}
			},
			{ threshold: 0.25 },
		);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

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
		activeTopPctArr[roundIdx] ?? (modelKey === "v2" ? 16.2 : 10.2);

	return (
		<figure
			ref={figRef}
			className="not-prose my-10 border-y border-border/60 py-7"
		>
			{/* Model Switcher: Best MAE (v2) vs Best J1–J13 Score (v1) */}
			<div className="flex flex-wrap items-center gap-2 mb-4">
				{(
					[
						[
							"v2",
							es
								? "CatBoost v2 · Mejor MAE (4,990 · 2.120,0 pts)"
								: "CatBoost v2 · Best MAE (4.990 · 2,120.0 pts)",
						],
						[
							"v1",
							es
								? "CatBoost v1 · Mejor Score (~Top 10,2 % · 2.176,4 pts)"
								: "CatBoost v1 · Best Score (~Top 10.2% · 2,176.4 pts)",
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
										: REAL_AI_ROUNDS_V1_J1_J14;
								const r = targetList[roundIdx] ?? targetList[0]!;
								const focus =
									r.players.find((p) => p.swappedIn) ?? r.players[0]!;
								setSelectedNick(focus.nick);
							}}
							className={`px-2.5 py-1.5 rounded-sm border font-mono text-[11px] transition-colors cursor-pointer ${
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

			{/* Header & J1–J14 Round Switcher + Play */}
			<div className="flex flex-wrap items-baseline justify-between gap-4 mb-5">
				<div>
					<div className="font-sans text-sm font-medium text-foreground">
						{es
							? "Equipo real de la IA por jornada (J1–J13 + predicción en vivo J14)"
							: "Real AI roster by round (J1–J13 + live J14 forecast)"}
					</div>
					<div className="font-mono text-[11px] text-muted-foreground mt-0.5">
						{isForecast
							? es
								? `Predicción en vivo J14 (cierre 27 dic · 12:00 CET): ${fmtNum(round.predPts)} pts proyectados · ${round.transfers} cambios`
								: `Live J14 forecast (locks Dec 27 · 12:00 CET): ${fmtNum(round.predPts)} projected pts · ${round.transfers} swaps`
							: es
								? `Acumulado J1–J${round.round}: ${fmtNum(round.cumAiPts)} pts (~Top ${fmtNum(cumTopPct)} % de 98.293 equipos)`
								: `J1–J${round.round} cumulative: ${fmtNum(round.cumAiPts)} pts (~Top ${fmtNum(cumTopPct)}% of 98,293 teams)`}
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<button
						type="button"
						onClick={() => {
							userInteractedRef.current = true;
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
									className={`px-1.5 pb-2 pt-1 min-h-[34px] font-mono text-[10.5px] font-medium transition-colors cursor-pointer border-b-2 -mb-px ${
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
			</div>

			{/* SuperManager Vertical Full-Court Lineup + Right Ledger */}
			<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
				<div className="lg:col-span-7">
					<div className="relative rounded-md border border-border/80 bg-muted/15 dark:bg-[#16181c] p-3 sm:p-4 overflow-hidden">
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

						<div className="relative z-10 space-y-3 sm:space-y-4 py-1">
							<div className="grid grid-cols-2 gap-2.5 sm:gap-3 max-w-[205px] sm:max-w-[220px] mx-auto">
								{guards.map((pl) => (
									<PlayerTile
										key={`${round.id}-${pl.nick}`}
										pl={pl}
										selected={pl.nick === selectedPlayer.nick}
										isForecast={isForecast}
										onSelect={() => {
											setPlaying(false);
											setSelectedNick(pl.nick);
										}}
									/>
								))}
							</div>

							<div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
								{wings.map((pl) => (
									<PlayerTile
										key={`${round.id}-${pl.nick}`}
										pl={pl}
										selected={pl.nick === selectedPlayer.nick}
										isForecast={isForecast}
										onSelect={() => {
											setPlaying(false);
											setSelectedNick(pl.nick);
										}}
									/>
								))}
							</div>

							<div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
								{bigs.map((pl) => (
									<PlayerTile
										key={`${round.id}-${pl.nick}`}
										pl={pl}
										selected={pl.nick === selectedPlayer.nick}
										isForecast={isForecast}
										onSelect={() => {
											setPlaying(false);
											setSelectedNick(pl.nick);
										}}
									/>
								))}
							</div>
						</div>
					</div>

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
							{es ? "Fichaje apilado" : "Stacked swap"}
						</span>
					</div>
				</div>

				{/* Right column: Distance to Ideal Round Team + Selected Player */}
				<div className="lg:col-span-5 divide-y divide-border/50">
					<div className="pb-4 space-y-3">
						<div className="flex items-baseline justify-between gap-2">
							<span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
								{isForecast
									? es
										? "Predicción en vivo · Próxima jornada (J14)"
										: "Live prospective forecast · Next round (J14)"
									: es
										? `Marcador de la jornada (${round.shortLabel})`
										: `Round scoreboard (${round.shortLabel})`}
							</span>
							{isForecast ? (
								<span className="font-mono text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-sm bg-[var(--sm-orange)]/15 text-[var(--sm-orange)]">
									{es ? "En vivo" : "Live"}
								</span>
							) : (
								<span className="font-mono text-xs font-semibold text-[var(--sm-orange)] tabular-nums">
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

						<div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5 font-mono text-[11px] tabular-nums pt-0.5">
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
									{es ? "Real IA" : "AI Actual"}
								</div>
								<div className="text-[var(--sm-orange)] font-semibold text-xs">
									{isForecast
										? es
											? "27 dic"
											: "Dec 27"
										: fmtNum(round.aiPts)}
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
									{es ? "Equipo ideal" : "Ideal team"}
								</div>
								<div className="text-foreground font-semibold text-xs">
									{isForecast
										? "—"
										: `${fmtNum(round.idealPts)} (−${fmtNum(gapToIdeal)})`}
								</div>
							</div>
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
									<span className="font-mono text-xs text-[var(--sm-orange)] font-semibold tabular-nums shrink-0">
										{fmtEur(selectedPlayer.price)}
									</span>
								</div>
								<div className="font-mono text-[11px] text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1.5">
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
									<span>·</span>
									<span className="tabular-nums text-foreground font-medium">
										{isForecast
											? `${es ? "prev." : "pred."} ${fmtNum(selectedPlayer.pred)}`
											: `${fmtNum(selectedPlayer.pts)} ${es ? "real" : "actual"}`}
									</span>
									{!isForecast && (
										<span className="tabular-nums">
											({es ? "prev." : "pred."} {fmtNum(selectedPlayer.pred)})
										</span>
									)}
								</div>
							</div>
						</div>

						{selectedPlayer.swappedIn && selectedPlayer.replacedNick && (
							<div className="mt-2.5 pt-2 border-t border-border/40 flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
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
					<div className="py-4 font-mono text-[11px] text-muted-foreground space-y-1 tabular-nums">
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
									? "Plantilla real elegida por el ILP exacto con Bróker adaptativo (90 % del techo de mercado) a partir de Staged CatBoost v2 (entrenado antes de julio de 2026) con actas ACB, 10 ligas extranjeras, fatiga aguda 72h y los 13 partes médicos oficiales de acb.com."
									: "Actual squad picked by the exact ILP with market-adaptive Bróker (90% of priciest legal squad) from Staged CatBoost v2 (trained pre-July 2026) using official ACB boxes, 10 foreign leagues, acute 72h fatigue, and all 13 dated acb.com medical bulletins."
								: es
									? "Plantilla real del baseline solo-ACB (CatBoost v1 + Bróker fijo w=3): peor MAE fuera de muestra (5,020 vs 4,990), pero beneficiado por 3 cruces clave en J10–J13 hasta rozar el Top 10 % (2.176,4 pts · 9,28 M€)."
									: "Actual squad from the ACB-only baseline (CatBoost v1 + fixed Bróker w=3): higher out-of-sample MAE (5.020 vs 4.990), yet lifted by 3 late-round coin flips in J10–J13 to ~Top 10.2% (2,176.4 pts · €9.28M)."}
						</p>
					</div>
				</div>
			</div>

			<figcaption className="mt-5 pt-3 border-t border-border/40 font-mono text-[11px] text-muted-foreground leading-relaxed">
				{modelKey === "v2"
					? es
						? "Plantillas reales J1–J13 + predicción J14★ generadas por Staged CatBoost v2 (10 ligas extranjeras + fatiga aguda 72h, MAE 4,990) + ILP con Bróker adaptativo al 90 % del techo de mercado (2.120,0 pts · 8,56 M€ · ~Top 16,2 % frente al oráculo legal continuo de 3.577,8 pts). Fotos y escudos del CDN oficial del SuperManager ACB."
						: "Exact J1–J13 rosters + live J14★ forecast generated by Staged CatBoost v2 (10 foreign leagues + acute 72h fatigue, MAE 4.990) + market-adaptive Bróker ILP (2,120.0 pts · €8.56M · ~Top 16.2% vs. 3,577.8 continuous legal oracle). Portraits and shields from the official SuperManager ACB CDN."
					: es
						? "Plantillas reales J1–J13 + predicción J14★ de Staged CatBoost v1 (solo ACB, MAE 5,020) + Bróker fijo w=3 (2.176,4 pts · 9,28 M€ · ~Top 10,2 % frente al oráculo legal continuo de 3.577,8 pts). Fotos y escudos del CDN oficial del SuperManager ACB."
						: "Exact J1–J13 rosters + live J14★ forecast from Staged CatBoost v1 (ACB-only, MAE 5.020) + fixed Bróker w=3 (2,176.4 pts · €9.28M · ~Top 10.2% vs. 3,577.8 continuous legal oracle). Portraits and shields from the official SuperManager ACB CDN."}
			</figcaption>
		</figure>
	);
}

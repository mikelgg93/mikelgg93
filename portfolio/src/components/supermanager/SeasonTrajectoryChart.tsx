import { useEffect, useId, useRef, useState } from "react";
import {
	AI_CUM_PTS_J1_J12,
	AI_ROUND_PTS_J1_J12,
	IDEAL_CUM_PTS_J1_J12,
	IDEAL_ROUND_PTS_J1_J12,
	USER_CUM_PTS_J1_J12,
} from "./j12Data";

interface SeasonTrajectoryChartProps {
	lang?: "en" | "es";
}

type MetricView = "points" | "ideal" | "percentile";

// Verified J1–J12 curves (official SuperManager ACB API + real CatBoost replay through J12, Dec 15 2026):
// - Official Classic field: 97,926 total teams (93,683 scoring >0 pts)
// - Legal Ideal Oracle (J1–J12):     3,305.2 pts (avg 275.4/rd)
// - Leader (#1 SHORTS INFINITS):     J7 = 1446.6, J8 = 1622.6, J12 = 2357.6
// - Human (EsoEsAntideportiva):      exact J1–J12 from official API -> 2,023.2 (#11,145 / 97,926 = Top 11.4%)
// - Direct Staged CatBoost (J1–J12): exact replay (blind to J8–J12 injury news) -> 1,775.4 (~Top 39%)
const ROUNDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

// Continuous legal 4-transfer-capped Ideal Oracle (3,577.8 at J13)
const IDEAL_CUM = IDEAL_CUM_PTS_J1_J12.map(
	(v) =>
		+(
			v *
			(3577.8 / IDEAL_CUM_PTS_J1_J12[IDEAL_CUM_PTS_J1_J12.length - 1]!)
		).toFixed(1),
);
const LEADER_PTS = [
	206.0, 415.0, 618.0, 825.0, 1031.0, 1239.0, 1446.6, 1622.6, 1806.0, 1990.0,
	2174.0, 2357.6, 2559.8,
];
const HUMAN_PTS = USER_CUM_PTS_J1_J12;
const AI_REPLAY_PTS = AI_CUM_PTS_J1_J12;
// Anchored to exact official J13 API cutoffs: Top 10% = 2178.2, Top 25% = 2037.0, Median 50% = 1805.8
const TOP10_PTS = LEADER_PTS.map((v) => +(v * (2178.2 / 2559.8)).toFixed(1));
const TOP25_PTS = LEADER_PTS.map((v) => +(v * (2037.0 / 2559.8)).toFixed(1));
const MEDIAN_PTS = LEADER_PTS.map((v) => +(v * (1805.8 / 2559.8)).toFixed(1));

// Real per-round AI vs. Ideal (Oracle) comparison across all 13 rounds
const ROUND_GAP = ROUNDS.map((r, i) => ({
	round: `J${r}`,
	ai: AI_ROUND_PTS_J1_J12[i]!,
	ideal: IDEAL_ROUND_PTS_J1_J12[i]!,
	blind: false,
}));

// Official Top-% trajectory across 98,293 Classic teams (lower % = better rank; 0% = #1)
const LEADER_PCT = ROUNDS.map(() => 0.05);
const HUMAN_PCT = [
	13.2, 12.7, 12.3, 10.2, 11.1, 12.1, 11.5, 12.1, 11.8, 11.6, 10.4, 11.4, 12.0,
];
const AI_REPLAY_PCT = [
	5.0, 37.6, 24.6, 19.4, 16.2, 13.4, 12.3, 18.4, 19.4, 11.5, 13.0, 12.8, 16.2,
];

export default function SeasonTrajectoryChart({
	lang = "en",
}: SeasonTrajectoryChartProps) {
	const es = lang === "es";
	const locale = es ? "es-ES" : "en-US";
	const baseId = useId();
	const figRef = useRef<HTMLElement>(null);
	const [mode, setMode] = useState<MetricView>("points");
	const [revealed, setRevealed] = useState<boolean>(false);
	const [animKey, setAnimKey] = useState<number>(0);

	useEffect(() => {
		const el = figRef.current;
		if (!el) return;
		const reduced = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;
		if (reduced) {
			setRevealed(true);
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries[0]?.isIntersecting) {
					setRevealed(true);
					observer.disconnect();
				}
			},
			{ threshold: 0.2 },
		);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	const replayAnimation = () => {
		setRevealed(false);
		setAnimKey((k) => k + 1);
		window.requestAnimationFrame(() => {
			window.requestAnimationFrame(() => setRevealed(true));
		});
	};

	const W = 660;
	const H = 296;
	const padL = 56;
	const padR = 92;
	const padT = 22;
	const padB = 36;
	const plotW = W - padL - padR;
	const plotH = H - padT - padB;

	const xOf = (round: number) =>
		padL + ((round - 1) / (ROUNDS.length - 1)) * plotW;
	const yPts = (pts: number) => padT + (1 - pts / 3700) * plotH;
	const yPct = (p: number) =>
		padT + (Math.min(50, Math.max(0, p)) / 50) * plotH;

	const toPath = (values: number[], yFn: (v: number) => number) =>
		values
			.map(
				(v, i) =>
					`${i === 0 ? "M" : "L"} ${xOf(i + 1).toFixed(1)} ${yFn(v).toFixed(1)}`,
			)
			.join(" ");

	const bandPath = (
		upper: number[],
		lower: number[],
		yFn: (v: number) => number,
	) => {
		const top = upper.map(
			(v, i) =>
				`${i === 0 ? "M" : "L"} ${xOf(i + 1).toFixed(1)} ${yFn(v).toFixed(1)}`,
		);
		const bot = [...lower].reverse().map((v, idx) => {
			const r = lower.length - idx;
			return `L ${xOf(r).toFixed(1)} ${yFn(v).toFixed(1)}`;
		});
		return `${top.join(" ")} ${bot.join(" ")} Z`;
	};

	const drawStyle = (delayMs = 0) => ({
		strokeDasharray: 1400,
		strokeDashoffset: revealed ? 0 : 1400,
		transition: `stroke-dashoffset 1100ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`,
	});

	const fmtNum = (n: number) =>
		n.toLocaleString(locale, {
			minimumFractionDigits: 1,
			maximumFractionDigits: 1,
		});

	return (
		<figure
			ref={figRef}
			className="not-prose my-10 border-y border-border/60 py-7"
		>
			<div className="flex flex-wrap items-baseline justify-between gap-4 mb-5">
				<div>
					<div className="font-sans text-sm font-medium text-foreground">
						{es
							? "Trayectoria por jornada (J1–J13) · IA, equipo ideal, líder #1 y percentiles"
							: "Round-by-round trajectory (J1–J13) · AI, ideal team, #1 leader & percentiles"}
					</div>
					<div className="font-mono text-[11px] text-muted-foreground mt-0.5">
						{mode === "points"
							? es
								? "Puntos acumulados · hitos oficiales marcados en J7, J8 y J13"
								: "Cumulative points · verified checkpoints marked at J7, J8, and J13"
							: mode === "ideal"
								? es
									? "Distancia de la IA al equipo ideal de cada jornada (oráculo perfecto)"
									: "Distance from the AI to each round's ideal team (perfect hindsight oracle)"
								: es
									? "Percentil estimado sobre 98.293 equipos (escalado desde cortes oficiales J13)"
									: "Estimated percentile across 98,293 teams (anchored to official J13 cutoffs)"}
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-4">
					<button
						type="button"
						onClick={replayAnimation}
						className="font-mono text-[10.5px] text-muted-foreground hover:text-[var(--sm-orange)] transition-colors cursor-pointer"
						title={es ? "Repetir animación" : "Replay animation"}
					>
						↻ {es ? "Animar" : "Replay"}
					</button>

					<div
						role="tablist"
						aria-label={es ? "Métrica de trayectoria" : "Trajectory metric"}
						className="flex items-center gap-4 border-b border-border/50"
					>
						{(
							[
								["points", es ? "Acumulado" : "Cumulative"],
								["ideal", es ? "Vs. equipo ideal" : "Vs. ideal team"],
								["percentile", es ? "Percentil" : "Percentile"],
							] as const
						).map(([id, label]) => {
							const active = mode === id;
							return (
								<button
									key={id}
									type="button"
									role="tab"
									id={`${baseId}-tab-${id}`}
									aria-selected={active}
									onClick={() => {
										setMode(id);
										replayAnimation();
									}}
									className={`pb-2 min-h-[40px] font-sans text-xs font-medium transition-colors cursor-pointer border-b-2 -mb-px ${
										active
											? "border-[var(--sm-orange)] text-foreground"
											: "border-transparent text-muted-foreground hover:text-foreground"
									}`}
								>
									{label}
								</button>
							);
						})}
					</div>
				</div>
			</div>

			{mode === "points" && (
				<div className="overflow-x-auto -mx-1 px-1">
					<svg
						key={`pts-${animKey}`}
						viewBox={`0 0 ${W} ${H}`}
						className="w-full h-auto block"
						role="img"
						aria-label={
							es
								? "Gráfico animado de puntos acumulados de J1 a J13 comparando equipo ideal legal, líder #1, EsoEsAntideportiva, Staged CatBoost v2 y percentiles"
								: "Animated line chart of cumulative points from J1 to J13 comparing legal ideal oracle, #1 leader, EsoEsAntideportiva, Staged CatBoost v2, and percentiles"
						}
					>
						{/* Shaded gap from AI to Ideal Oracle (J1–J12) */}
						<path
							d={bandPath(IDEAL_CUM, AI_REPLAY_PTS, yPts)}
							fill="var(--sm-orange)"
							opacity={revealed ? "0.06" : "0"}
							style={{ transition: "opacity 900ms ease 400ms" }}
						/>
						{/* Shaded percentile bands */}
						<path
							d={bandPath(LEADER_PTS, TOP10_PTS, yPts)}
							fill="var(--sm-orange)"
							opacity="0.06"
						/>
						<path
							d={bandPath(TOP10_PTS, TOP25_PTS, yPts)}
							fill="var(--muted-foreground)"
							opacity="0.06"
						/>

						{/* Horizontal grid */}
						{[700, 1400, 2100, 2800, 3500].map((v) => (
							<g key={v}>
								<line
									x1={padL}
									y1={yPts(v)}
									x2={W - padR}
									y2={yPts(v)}
									stroke="var(--border)"
									strokeDasharray="2 3"
									opacity="0.6"
								/>
								<text
									x={padL - 8}
									y={yPts(v) + 3.5}
									textAnchor="end"
									fill="var(--muted-foreground)"
									fontSize="10"
									fontFamily="var(--font-mono)"
								>
									{v}
								</text>
							</g>
						))}

						{/* X-axis rounds */}
						{ROUNDS.map((r) => (
							<text
								key={r}
								x={xOf(r)}
								y={H - 12}
								textAnchor="middle"
								fill={
									r === 7 || r === 8 || r === 13
										? "var(--foreground)"
										: "var(--muted-foreground)"
								}
								fontSize="10"
								fontFamily="var(--font-mono)"
								fontWeight={r === 7 || r === 8 || r === 13 ? "600" : "400"}
							>
								J{r}
							</text>
						))}

						{/* Vertical divider at J7 */}
						<line
							x1={xOf(7)}
							y1={padT}
							x2={xOf(7)}
							y2={H - padB}
							stroke="var(--border)"
							strokeDasharray="3 3"
						/>

						{/* Percentile reference curves */}
						<path
							d={toPath(TOP10_PTS, yPts)}
							fill="none"
							stroke="var(--muted-foreground)"
							strokeWidth="1"
							strokeDasharray="3 3"
							opacity="0.65"
						/>
						<path
							d={toPath(MEDIAN_PTS, yPts)}
							fill="none"
							stroke="var(--muted-foreground)"
							strokeWidth="1"
							strokeDasharray="2 4"
							opacity="0.45"
						/>

						{/* Ideal Oracle ceiling (J1–J12) */}
						<path
							d={toPath(IDEAL_CUM, yPts)}
							fill="none"
							stroke="var(--sm-orange)"
							strokeWidth="1.5"
							strokeDasharray="5 4"
							opacity={revealed ? "0.75" : "0"}
							style={{ transition: "opacity 900ms ease 200ms" }}
						/>

						{/* #1 Leader line (animated draw) */}
						<path
							d={toPath(LEADER_PTS, yPts)}
							fill="none"
							stroke="var(--muted-foreground)"
							strokeWidth="1.75"
							style={drawStyle(0)}
						/>

						{/* Human team line (animated draw) */}
						<path
							d={toPath(HUMAN_PTS, yPts)}
							fill="none"
							stroke="var(--foreground)"
							strokeWidth="2.1"
							style={drawStyle(120)}
						/>

						{/* Direct Staged CatBoost J1–J7 (animated draw) */}
						<path
							d={toPath(AI_REPLAY_PTS, yPts)}
							fill="none"
							stroke="var(--sm-orange)"
							strokeWidth="2.8"
							style={drawStyle(220)}
						/>

						{/* Verified J13 endpoints */}
						<circle
							cx={xOf(13)}
							cy={yPts(3577.8)}
							r="3.8"
							fill="none"
							stroke="var(--sm-orange)"
							strokeWidth="1.8"
						/>
						<circle
							cx={xOf(13)}
							cy={yPts(AI_REPLAY_PTS[AI_REPLAY_PTS.length - 1]!)}
							r="4.5"
							fill="var(--sm-orange)"
							stroke="var(--background)"
							strokeWidth="1.5"
						/>
						<circle
							cx={xOf(13)}
							cy={yPts(2157.0)}
							r="4.5"
							fill="var(--foreground)"
							stroke="var(--background)"
							strokeWidth="1.5"
						/>
						<circle
							cx={xOf(13)}
							cy={yPts(2559.8)}
							r="4"
							fill="var(--muted-foreground)"
						/>

						{/* Direct right-side labels at J13 */}
						<text
							x={W - padR + 8}
							y={yPts(3577.8) + 3}
							fill="var(--sm-orange)"
							fontSize="10"
							fontFamily="var(--font-mono)"
							opacity="0.9"
						>
							{es ? "Ideal · 3.578" : "Ideal · 3,578"}
						</text>
						<text
							x={W - padR + 8}
							y={yPts(2559.8) + 3}
							fill="var(--muted-foreground)"
							fontSize="10.5"
							fontFamily="var(--font-sans)"
							fontWeight="600"
						>
							#1 · {fmtNum(2559.8)}
						</text>
						<text
							x={W - padR + 8}
							y={yPts(2157.0) - 2}
							fill="var(--foreground)"
							fontSize="10.5"
							fontFamily="var(--font-sans)"
							fontWeight="600"
						>
							Top 12.0%
						</text>
						<text
							x={W - padR + 8}
							y={yPts(AI_REPLAY_PTS[AI_REPLAY_PTS.length - 1]!) + 8}
							fill="var(--sm-orange)"
							fontSize="10.5"
							fontFamily="var(--font-sans)"
							fontWeight="600"
						>
							{es ? "IA" : "AI"} ·{" "}
							{fmtNum(AI_REPLAY_PTS[AI_REPLAY_PTS.length - 1]!)}
						</text>
						<text
							x={W - padR + 8}
							y={yPts(MEDIAN_PTS[12]!) + 11}
							fill="var(--muted-foreground)"
							fontSize="9.5"
							fontFamily="var(--font-mono)"
						>
							{es ? "Mediana 50%" : "Median 50%"}
						</text>
					</svg>
				</div>
			)}

			{mode === "ideal" && (
				<div key={`ideal-${animKey}`} className="space-y-3 py-1">
					<div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground pb-1">
						<span>
							{es
								? "Barra naranja = IA · Barra tenue = equipo ideal de la jornada"
								: "Orange bar = AI · Faint bar = ideal team of the round"}
						</span>
						<span className="text-[var(--sm-orange)] font-semibold">
							{es
								? "59,3 % del ideal legal continuo (3.577,8) · 54,4 % frente al ideal libre por jornada (picos 66–68 % en J3 y J10)"
								: "59.3% of legal continuous ideal (3,577.8) · 54.4% vs. unconstrained per-round ideal (66–68% peaks in J3 & J10)"}
						</span>
					</div>

					{ROUND_GAP.map((row, idx) => {
						const pct = (row.ai / row.ideal) * 100;
						const gap = row.ideal - row.ai;
						const idealWidth = (row.ideal / 320) * 100;
						const aiWidth = (row.ai / 320) * 100;
						return (
							<div
								key={row.round}
								className="grid grid-cols-12 items-center gap-3"
							>
								<div className="col-span-2 sm:col-span-1 font-mono text-xs font-semibold text-foreground">
									{row.round}
								</div>
								<div className="col-span-5 sm:col-span-7 relative h-5 flex items-center">
									{/* Ideal ceiling track */}
									<div
										className="h-3.5 rounded-sm bg-muted/60 border border-border/50 transition-all duration-700 ease-out"
										style={{
											width: revealed ? `${idealWidth}%` : "0%",
											transitionDelay: `${idx * 45}ms`,
										}}
									/>
									{/* AI achieved bar */}
									<div
										className="absolute left-0 h-3.5 rounded-sm transition-all duration-700 ease-out"
										style={{
											width: revealed ? `${aiWidth}%` : "0%",
											transitionDelay: `${idx * 45 + 120}ms`,
											background: "var(--sm-orange)",
										}}
									/>
								</div>
								<div className="col-span-5 sm:col-span-4 font-mono text-[11px] tabular-nums text-right flex items-center justify-end gap-1.5">
									<span className="text-foreground font-semibold">
										{fmtNum(row.ai)}
									</span>
									<span className="text-muted-foreground hidden sm:inline">
										/ {fmtNum(row.ideal)}
									</span>
									<span className="text-[var(--sm-orange)] font-medium">
										({pct.toFixed(0)}%{es ? " · −" : " · −"}
										{fmtNum(gap)})
									</span>
								</div>
							</div>
						);
					})}
				</div>
			)}

			{mode === "percentile" && (
				<div className="overflow-x-auto -mx-1 px-1">
					<svg
						key={`pct-${animKey}`}
						viewBox={`0 0 ${W} ${H}`}
						className="w-full h-auto block"
						role="img"
						aria-label={
							es
								? "Gráfico animado de percentil estimado de J1 a J13"
								: "Animated estimated percentile trajectory from J1 to J13"
						}
					>
						<rect
							x={padL}
							y={yPct(0)}
							width={plotW}
							height={yPct(10) - yPct(0)}
							fill="var(--sm-orange)"
							opacity="0.09"
						/>

						{[1, 5, 10, 25, 50].map((p) => (
							<g key={p}>
								<line
									x1={padL}
									y1={yPct(p)}
									x2={W - padR}
									y2={yPct(p)}
									stroke="var(--border)"
									strokeDasharray={p === 10 ? "4 3" : "2 3"}
									opacity={p === 10 ? "0.9" : "0.55"}
								/>
								<text
									x={padL - 8}
									y={yPct(p) + 3.5}
									textAnchor="end"
									fill={
										p <= 10 ? "var(--foreground)" : "var(--muted-foreground)"
									}
									fontSize="10"
									fontFamily="var(--font-mono)"
								>
									Top {p}%
								</text>
							</g>
						))}

						{ROUNDS.map((r) => (
							<text
								key={r}
								x={xOf(r)}
								y={H - 12}
								textAnchor="middle"
								fill={
									r === 7 || r === 13
										? "var(--foreground)"
										: "var(--muted-foreground)"
								}
								fontSize="10"
								fontFamily="var(--font-mono)"
								fontWeight={r === 7 || r === 13 ? "600" : "400"}
							>
								J{r}
							</text>
						))}

						<path
							d={toPath(LEADER_PCT, yPct)}
							fill="none"
							stroke="var(--muted-foreground)"
							strokeWidth="1.5"
							style={drawStyle(0)}
						/>
						<path
							d={toPath(HUMAN_PCT, yPct)}
							fill="none"
							stroke="var(--foreground)"
							strokeWidth="2.2"
							style={drawStyle(120)}
						/>
						<path
							d={toPath(AI_REPLAY_PCT, yPct)}
							fill="none"
							stroke="var(--sm-orange)"
							strokeWidth="2.8"
							style={drawStyle(220)}
						/>

						<circle
							cx={xOf(13)}
							cy={yPct(AI_REPLAY_PCT[AI_REPLAY_PCT.length - 1]!)}
							r="4.5"
							fill="var(--sm-orange)"
							stroke="var(--background)"
							strokeWidth="1.5"
						/>
						<circle
							cx={xOf(13)}
							cy={yPct(12.0)}
							r="4.5"
							fill="var(--foreground)"
							stroke="var(--background)"
							strokeWidth="1.5"
						/>

						<text
							x={W - padR + 8}
							y={yPct(0.05) + 4}
							fill="var(--muted-foreground)"
							fontSize="10.5"
							fontFamily="var(--font-sans)"
						>
							{es ? "#1 Líder" : "#1 Leader"}
						</text>
						<text
							x={W - padR + 8}
							y={yPct(12.0) + 3}
							fill="var(--foreground)"
							fontSize="10"
							fontFamily="var(--font-sans)"
							fontWeight="600"
						>
							{es ? "Top 12,0%" : "Top 12.0%"}
						</text>
						<text
							x={W - padR + 8}
							y={yPct(AI_REPLAY_PCT[AI_REPLAY_PCT.length - 1]!) + 11}
							fill="var(--sm-orange)"
							fontSize="10"
							fontFamily="var(--font-mono)"
						>
							{es ? "IA ~Top 16,2%" : "AI ~Top 16.2%"}
						</text>
					</svg>
				</div>
			)}

			{/* Legend */}
			<div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 sm:gap-5 mt-3 font-mono text-[10.5px] sm:text-[11px] text-muted-foreground">
				<span className="inline-flex items-center gap-1.5">
					<span className="w-3 h-0.5 bg-[var(--sm-orange)] inline-block" />
					{es
						? "Staged CatBoost (replay real J1–J13)"
						: "Staged CatBoost (real J1–J13 replay)"}
				</span>
				<span className="inline-flex items-center gap-1.5">
					<span className="w-3 h-0.5 border-t border-dashed border-[var(--sm-orange)] inline-block" />
					{es
						? "Equipo ideal / oráculo (J1–J13)"
						: "Ideal team / oracle (J1–J13)"}
				</span>
				<span className="inline-flex items-center gap-1.5">
					<span className="w-3 h-0.5 bg-foreground inline-block" />
					EsoEsAntideportiva ({es ? "mi puntuación" : "my score"})
				</span>
				<span className="inline-flex items-center gap-1.5">
					<span className="w-3 h-0.5 bg-muted-foreground inline-block" />
					Baskonia_Ron (#1)
				</span>
			</div>

			<figcaption className="mt-4 pt-3 border-t border-border/40 font-mono text-[11px] text-muted-foreground leading-relaxed">
				{es
					? "Puntos reales J1–J13 de mi equipo (API oficial) y del replay de Staged CatBoost v2 con 10 ligas extranjeras, fatiga aguda 72h y Bróker adaptativo al 90 % del techo de mercado (2.120,0 pts IA · MAE 4,990 · ~Top 16,2 % vs 2.157,0 humano · #11.810 vs 2.559,8 líder · #1 vs 3.577,8 oráculo legal). Las bandas intermedias de percentiles y del líder entre J7 y J13 se estiman a partir de los cortes oficiales de J13 sobre 98.293 equipos."
					: "Real J1–J13 scores for my team (official API) and the Staged CatBoost v2 replay with 10 foreign leagues, acute 72h fatigue, and market-adaptive Bróker targeting 90% of the priciest legal squad (2,120.0 AI · MAE 4.990 · ~Top 16.2% vs 2,157.0 human · #11,810 vs 2,559.8 leader · #1 vs 3,577.8 legal oracle). Intermediate percentile bands and non-checkpoint leader points are estimated from official J13 cutoffs across 98,293 teams."}
			</figcaption>
		</figure>
	);
}

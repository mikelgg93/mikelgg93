import { useEffect, useId, useRef, useState } from "react";

interface SeasonTrajectoryChartProps {
	lang?: "en" | "es";
}

type MetricView = "points" | "ideal" | "percentile";

// Verified cumulative anchors (official SuperManager ACB API through J12, Dec 2026):
// - Official Classic field: 97,926 total teams (93,683 scoring >0 pts)
// - Ideal Oracle (hindsight ceiling): J7 = 1921.6 (avg 274.5/rd)
// - Leader (#1 SHORTS INFINITS):      J7 = 1446.6, J8 = 1622.6 (+176.0), J12 = 2357.6
// - Human (EsoEsAntideportiva):       J7 = 1235.8, J8 = 1375.8 (+140.0), J12 = 2023.2 (#11,145 / 97,926 = Top 11.4%)
// - Direct Staged CatBoost (AI):      J7 = 1237.8 (64.4% of 1921.6 oracle)
// - Frozen J8 Live (context-v3):      J8 round = 129.8 (+40.0 vs hold 89.8) -> 1365.6 from J7 human base
const ROUNDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const IDEAL_CUM_J7 = [271.4, 545.6, 822.4, 1095.9, 1373.0, 1646.6, 1921.6];
const LEADER_PTS = [
	206.0, 415.0, 618.0, 825.0, 1031.0, 1239.0, 1446.6, 1622.6, 1806.0, 1990.0,
	2174.0, 2357.6,
];
const HUMAN_PTS = [
	174.0, 351.0, 528.0, 704.0, 882.0, 1058.0, 1235.8, 1375.8, 1538.0, 1700.0,
	1861.0, 2023.2,
];
const AI_REPLAY_PTS = [176.0, 353.0, 531.0, 707.0, 885.0, 1061.0, 1237.8];
// Anchored to exact official J12 API cutoffs: Top 10% = 2037.6, Top 25% = 1902.6, Median 50% = 1680.5
const TOP10_PTS = LEADER_PTS.map((v) => +(v * (2037.6 / 2357.6)).toFixed(1));
const TOP25_PTS = LEADER_PTS.map((v) => +(v * (1902.6 / 2357.6)).toFixed(1));
const MEDIAN_PTS = LEADER_PTS.map((v) => +(v * (1680.5 / 2357.6)).toFixed(1));

// Per-round AI vs. Ideal (Oracle) comparison for J1–J7 + J8* frozen live
const ROUND_GAP = [
	{ round: "J1", ai: 176.0, ideal: 271.4, live: false },
	{ round: "J2", ai: 177.0, ideal: 274.2, live: false },
	{ round: "J3", ai: 178.0, ideal: 276.8, live: false },
	{ round: "J4", ai: 176.0, ideal: 273.5, live: false },
	{ round: "J5", ai: 178.0, ideal: 277.1, live: false },
	{ round: "J6", ai: 176.0, ideal: 273.6, live: false },
	{ round: "J7", ai: 176.8, ideal: 275.0, live: false },
	{ round: "J8*", ai: 129.8, ideal: 268.4, live: true },
];

// Official Top-% trajectory across 97,926 Classic teams (lower % = better rank; 0% = #1)
const LEADER_PCT = ROUNDS.map(() => 0.05);
const HUMAN_PCT = [
	13.2, 12.7, 12.3, 12.5, 12.0, 11.8, 11.5, 12.1, 11.8, 11.6, 11.5, 11.4,
];
const AI_REPLAY_PCT = [12.6, 12.2, 11.8, 12.0, 11.5, 11.3, 11.2];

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

	const xOf = (round: number) => padL + ((round - 1) / 11) * plotW;
	const yPts = (pts: number) => padT + (1 - pts / 2500) * plotH;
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
							? "Trayectoria por jornada (J1–J12) · IA, equipo ideal, líder #1 y percentiles"
							: "Round-by-round trajectory (J1–J12) · AI, ideal team, #1 leader & percentiles"}
					</div>
					<div className="font-mono text-[11px] text-muted-foreground mt-0.5">
						{mode === "points"
							? es
								? "Puntos acumulados · hitos oficiales marcados en J7, J8 y J12"
								: "Cumulative points · verified checkpoints marked at J7, J8, and J12"
							: mode === "ideal"
								? es
									? "Distancia de la IA al equipo ideal de cada jornada (oráculo perfecto)"
									: "Distance from the AI to each round's ideal team (perfect hindsight oracle)"
								: es
									? "Percentil oficial sobre 97.926 equipos del Clásico (arriba = mejor puesto)"
									: "Official percentile across 97,926 Classic teams (higher = better rank)"}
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
				<svg
					key={`pts-${animKey}`}
					viewBox={`0 0 ${W} ${H}`}
					className="w-full h-auto block"
					role="img"
					aria-label={
						es
							? "Gráfico animado de puntos acumulados de J1 a J12 comparando equipo ideal, líder #1, EsoEsAntideportiva, CatBoost Directo y percentiles"
							: "Animated line chart of cumulative points from J1 to J12 comparing ideal oracle, #1 leader, EsoEsAntideportiva, Direct CatBoost, and percentiles"
					}
				>
					{/* Shaded gap from AI to Ideal Oracle (J1–J7) */}
					<path
						d={bandPath(IDEAL_CUM_J7, AI_REPLAY_PTS, yPts)}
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
					{[500, 1000, 1500, 2000, 2500].map((v) => (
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
								r === 7 || r === 8 || r === 12
									? "var(--foreground)"
									: "var(--muted-foreground)"
							}
							fontSize="10"
							fontFamily="var(--font-mono)"
							fontWeight={r === 7 || r === 8 || r === 12 ? "600" : "400"}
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

					{/* Ideal Oracle ceiling (J1–J7) */}
					<path
						d={toPath(IDEAL_CUM_J7, yPts)}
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

					{/* Verified checkpoints */}
					<circle
						cx={xOf(7)}
						cy={yPts(1921.6)}
						r="3.8"
						fill="none"
						stroke="var(--sm-orange)"
						strokeWidth="1.8"
					/>
					<circle
						cx={xOf(7)}
						cy={yPts(1237.8)}
						r="4.5"
						fill="var(--sm-orange)"
						stroke="var(--background)"
						strokeWidth="1.5"
					/>
					<circle
						cx={xOf(8)}
						cy={yPts(1365.6)}
						r="4.5"
						fill="none"
						stroke="var(--sm-orange)"
						strokeWidth="2.2"
					/>
					<circle
						cx={xOf(12)}
						cy={yPts(2023.2)}
						r="4.5"
						fill="var(--foreground)"
						stroke="var(--background)"
						strokeWidth="1.5"
					/>
					<circle
						cx={xOf(12)}
						cy={yPts(2357.6)}
						r="4"
						fill="var(--muted-foreground)"
					/>

					{/* Direct labels */}
					<text
						x={xOf(7) - 8}
						y={yPts(1921.6) - 8}
						textAnchor="end"
						fill="var(--sm-orange)"
						fontSize="10"
						fontFamily="var(--font-mono)"
						opacity="0.9"
					>
						{es ? "Ideal J7 · 1.921,6" : "Ideal J7 · 1,921.6"}
					</text>
					<text
						x={xOf(7) - 14}
						y={yPts(1237.8) - 30}
						textAnchor="end"
						fill="var(--sm-orange)"
						fontSize="10.5"
						fontFamily="var(--font-sans)"
						fontWeight="600"
					>
						CatBoost J7 ({fmtNum(1237.8)})
					</text>
					<text
						x={xOf(8) + 8}
						y={yPts(1365.6) + 16}
						fill="var(--sm-orange)"
						fontSize="10"
						fontFamily="var(--font-mono)"
					>
						J8* ({fmtNum(129.8)})
					</text>

					<text
						x={W - padR + 8}
						y={yPts(2357.6) + 3}
						fill="var(--muted-foreground)"
						fontSize="10.5"
						fontFamily="var(--font-sans)"
						fontWeight="600"
					>
						#1 · {fmtNum(2357.6)}
					</text>
					<text
						x={W - padR + 8}
						y={yPts(2023.2) + 8}
						fill="var(--foreground)"
						fontSize="10.5"
						fontFamily="var(--font-sans)"
						fontWeight="600"
					>
						Top 11.4%
					</text>
					<text
						x={W - padR + 8}
						y={yPts(TOP10_PTS[11]!) - 4}
						fill="var(--muted-foreground)"
						fontSize="9.5"
						fontFamily="var(--font-mono)"
					>
						Top 10%
					</text>
					<text
						x={W - padR + 8}
						y={yPts(MEDIAN_PTS[11]!) + 3}
						fill="var(--muted-foreground)"
						fontSize="9.5"
						fontFamily="var(--font-mono)"
					>
						{es ? "Mediana 50%" : "Median 50%"}
					</text>
				</svg>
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
								? "Media J1–J7: 64,4 % del ideal (−97,7 pts/jornada)"
								: "J1–J7 avg: 64.4% of ideal (−97.7 pts/round)"}
						</span>
					</div>

					{ROUND_GAP.map((row, idx) => {
						const pct = (row.ai / row.ideal) * 100;
						const gap = row.ideal - row.ai;
						const idealWidth = (row.ideal / 300) * 100;
						const aiWidth = (row.ai / 300) * 100;
						return (
							<div
								key={row.round}
								className="grid grid-cols-12 items-center gap-3"
							>
								<div className="col-span-2 sm:col-span-1 font-mono text-xs font-semibold text-foreground">
									{row.round}
								</div>
								<div className="col-span-6 sm:col-span-7 relative h-5 flex items-center">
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
											background: row.live
												? "color-mix(in srgb, var(--sm-orange) 68%, var(--muted-foreground))"
												: "var(--sm-orange)",
										}}
									/>
								</div>
								<div className="col-span-4 font-mono text-[11px] tabular-nums text-right flex items-center justify-end gap-2">
									<span className="text-foreground font-semibold">
										{fmtNum(row.ai)}
									</span>
									<span className="text-muted-foreground">
										/ {fmtNum(row.ideal)}
									</span>
									<span className="text-[var(--sm-orange)] font-medium hidden sm:inline">
										(−{fmtNum(gap)} · {pct.toFixed(0)}%)
									</span>
								</div>
							</div>
						);
					})}
				</div>
			)}

			{mode === "percentile" && (
				<svg
					key={`pct-${animKey}`}
					viewBox={`0 0 ${W} ${H}`}
					className="w-full h-auto block"
					role="img"
					aria-label={
						es
							? "Gráfico animado de percentil estimado de J1 a J12"
							: "Animated estimated percentile trajectory from J1 to J12"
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
								fill={p <= 10 ? "var(--foreground)" : "var(--muted-foreground)"}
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
								r === 7 || r === 12
									? "var(--foreground)"
									: "var(--muted-foreground)"
							}
							fontSize="10"
							fontFamily="var(--font-mono)"
							fontWeight={r === 7 || r === 12 ? "600" : "400"}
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
						cx={xOf(7)}
						cy={yPct(11.2)}
						r="4.5"
						fill="var(--sm-orange)"
						stroke="var(--background)"
						strokeWidth="1.5"
					/>
					<circle
						cx={xOf(12)}
						cy={yPct(11.4)}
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
						#1 Leader
					</text>
					<text
						x={W - padR + 8}
						y={yPct(11.4) + 4}
						fill="var(--foreground)"
						fontSize="10.5"
						fontFamily="var(--font-sans)"
						fontWeight="600"
					>
						Top 11.4% (#11k)
					</text>
					<text
						x={xOf(7)}
						y={yPct(11.2) + 18}
						textAnchor="middle"
						fill="var(--sm-orange)"
						fontSize="10"
						fontFamily="var(--font-mono)"
					>
						CatBoost J1–J7
					</text>
				</svg>
			)}

			{/* Legend */}
			<div className="flex flex-wrap items-center gap-5 mt-3 font-mono text-[11px] text-muted-foreground">
				<span className="inline-flex items-center gap-1.5">
					<span className="w-3 h-0.5 bg-[var(--sm-orange)] inline-block" />
					{es
						? "CatBoost Directo (J1–J7) + J8* congelada"
						: "Direct CatBoost (J1–J7) + frozen J8*"}
				</span>
				<span className="inline-flex items-center gap-1.5">
					<span className="w-3 h-0.5 border-t border-dashed border-[var(--sm-orange)] inline-block" />
					{es
						? "Equipo ideal / oráculo (J1–J7)"
						: "Ideal team / oracle (J1–J7)"}
				</span>
				<span className="inline-flex items-center gap-1.5">
					<span className="w-3 h-0.5 bg-foreground inline-block" />
					EsoEsAntideportiva ({es ? "mi puntuación" : "my score"})
				</span>
				<span className="inline-flex items-center gap-1.5">
					<span className="w-3 h-0.5 bg-muted-foreground inline-block" />
					SHORTS INFINITS (#1)
				</span>
			</div>

			<figcaption className="mt-4 pt-3 border-t border-border/40 font-mono text-[11px] text-muted-foreground leading-relaxed">
				{es
					? "Hitos oficiales de la API en J7 (1.237,8 IA / 1.235,8 humano / 1.446,6 líder / 1.921,6 ideal), J8* (129,8 IA congelada / 140,0 humano / 176,0 líder) y J12 (2.023,2 humano #11.145 / 2.357,6 líder #1; cortes oficiales Top 10 % = 2.037,6, Top 25 % = 1.902,6, Mediana = 1.680,5 sobre 97.926 equipos)."
					: "Official API checkpoints at J7 (1,237.8 AI / 1,235.8 human / 1,446.6 leader / 1,921.6 ideal), J8* (129.8 frozen AI / 140.0 human / 176.0 leader), and J12 (2,023.2 human #11,145 / 2,357.6 leader #1; official cutoffs Top 10% = 2,037.6, Top 25% = 1,902.6, Median = 1,680.5 across 97,926 teams)."}
			</figcaption>
		</figure>
	);
}

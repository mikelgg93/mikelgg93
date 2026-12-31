import { useState } from "react";

interface ScoreDistributionViolinProps {
	lang?: "en" | "es";
}

interface ViolinProfile {
	id: "oriola" | "pradilla";
	titleEn: string;
	titleEs: string;
	subtitleEn: string;
	subtitleEs: string;
	pPlay: number;
	minutes: number;
	pirPerMin: number;
	pWin: number;
	expectedPts: number;
	p10: number;
	p50: number;
	p90: number;
	actualPts: number;
	color: string;
	// Normalized smooth density curve over x in [0, 38]
	density: [number, number][];
}

const PROFILES: ViolinProfile[] = [
	{
		id: "oriola",
		titleEn: "Pierre Oriola · J10 (Kids&Us Manresa)",
		titleEs: "Pierre Oriola · J10 (Kids&Us Manresa)",
		subtitleEn: "Real MultiQuantile forecast · Actual J10: 36.0 pts",
		subtitleEs: "Previsión real MultiQuantile · Real J10: 36,0 pts",
		pPlay: 0.921,
		minutes: 18.7,
		pirPerMin: 0.74,
		pWin: 0.535,
		expectedPts: 14.2,
		p10: 2.8,
		p50: 13.5,
		p90: 24.9,
		actualPts: 36.0,
		color: "var(--foreground)",
		density: [
			[0, 0.0],
			[2.8, 0.22],
			[6, 0.48],
			[10, 0.82],
			[13.5, 1.0],
			[17, 0.78],
			[21, 0.46],
			[24.9, 0.22],
			[30, 0.08],
			[36, 0.02],
			[38, 0.0],
		],
	},
	{
		id: "pradilla",
		titleEn: "Jaime Pradilla · J10 (Real Madrid)",
		titleEs: "Jaime Pradilla · J10 (Real Madrid)",
		subtitleEn: "Real MultiQuantile forecast · Actual J10: 24.0 pts",
		subtitleEs: "Previsión real MultiQuantile · Real J10: 24,0 pts",
		pPlay: 0.929,
		minutes: 19.1,
		pirPerMin: 0.84,
		pWin: 0.68,
		expectedPts: 16.9,
		p10: 6.1,
		p50: 18.4,
		p90: 31.1,
		actualPts: 24.0,
		color: "var(--sm-orange)",
		density: [
			[2, 0.0],
			[6.1, 0.24],
			[10, 0.52],
			[14, 0.82],
			[18.4, 1.0],
			[22, 0.78],
			[26, 0.48],
			[31.1, 0.22],
			[35, 0.08],
			[38, 0.0],
		],
	},
];

function buildViolinPath(
	points: [number, number][],
	xScale: (v: number) => number,
	cy: number,
	maxHalfH: number,
): string {
	if (points.length < 2) return "";
	const top: [number, number][] = points.map(([x, d]) => [
		xScale(x),
		cy - d * maxHalfH,
	]);
	const bot: [number, number][] = [...points]
		.reverse()
		.map(([x, d]) => [xScale(x), cy + d * maxHalfH]);
	const all = [...top, ...bot];
	const parts: string[] = [
		`M ${all[0]![0].toFixed(1)} ${all[0]![1].toFixed(1)}`,
	];
	for (let i = 1; i < all.length; i++) {
		const prev = all[i - 1]!;
		const curr = all[i]!;
		const midX = (prev[0] + curr[0]) / 2;
		const midY = (prev[1] + curr[1]) / 2;
		parts.push(
			`Q ${prev[0].toFixed(1)} ${prev[1].toFixed(1)}, ${midX.toFixed(1)} ${midY.toFixed(1)}`,
		);
	}
	parts.push("Z");
	return parts.join(" ");
}

export default function ScoreDistributionViolin({
	lang = "en",
}: ScoreDistributionViolinProps) {
	const es = lang === "es";
	const [activeId, setActiveId] = useState<"oriola" | "pradilla">("pradilla");
	const active = PROFILES.find((p) => p.id === activeId) ?? PROFILES[1]!;

	const rawPir = +(active.minutes * active.pirPerMin).toFixed(1);
	const winBonus = +(0.2 * active.pWin * rawPir).toFixed(1);
	const fmt = (n: number, dec = 1) =>
		es ? n.toFixed(dec).replace(".", ",") : n.toFixed(dec);

	const W = 640;
	const H = 228;
	const padL = 24;
	const padR = 24;
	const xScale = (v: number) => padL + (v / 38) * (W - padL - padR);

	return (
		<figure className="not-prose my-10 border-y border-border/60 py-7 space-y-6">
			{/* Header */}
			<div className="flex flex-wrap items-baseline justify-between gap-3">
				<div>
					<div className="font-sans text-sm font-medium text-foreground">
						{es
							? "Anatomía visual de una predicción: fórmula paso a paso y violín de percentiles (p10 · p50 · p90)"
							: "Visual anatomy of a forecast: step-by-step formula and percentile violin plot (p10 · p50 · p90)"}
					</div>
					<div className="font-sans text-[11px] text-muted-foreground mt-0.5">
						{es
							? "Pulsa un perfil para ver cómo se combinan las 4 etapas y por qué importa la asimetría del techo"
							: "Click a profile to see how the 4 stages combine and why right-tail ceiling asymmetry matters"}
					</div>
				</div>
				<div className="flex items-center gap-2">
					{PROFILES.map((p) => {
						const selected = p.id === activeId;
						return (
							<button
								key={p.id}
								type="button"
								onClick={() => setActiveId(p.id)}
								className={`px-2.5 py-1.5 rounded-md font-sans text-[11px] border transition-colors cursor-pointer ${
									selected
										? "border-[var(--sm-orange)] bg-[var(--sm-orange)]/10 text-foreground font-semibold"
										: "border-border/60 text-muted-foreground hover:text-foreground"
								}`}
							>
								{p.id === "oriola"
									? "Pierre Oriola (J10)"
									: "Jaime Pradilla (J10)"}
							</button>
						);
					})}
				</div>
			</div>

			{/* Visual Step-by-Step Formula Strip */}
			<div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-stretch">
				<div className="rounded-md border border-border/50 bg-muted/20 px-3 py-2.5">
					<div className="font-sans text-[10px] uppercase text-muted-foreground">
						{es ? "1. ¿Juega?" : "1. Plays?"}
					</div>
					<div className="mt-1 font-sans text-lg font-semibold tabular-nums text-foreground">
						{Math.round(active.pPlay * 100)}%
					</div>
					<div className="font-sans text-[10px] text-muted-foreground">
						{es ? "Parte + rol 20p" : "Medical + role"}
					</div>
				</div>

				<div className="rounded-md border border-border/50 bg-muted/20 px-3 py-2.5">
					<div className="font-sans text-[10px] uppercase text-muted-foreground">
						{es ? "2. Minutos" : "2. Minutes"}
					</div>
					<div className="mt-1 font-sans text-lg font-semibold tabular-nums text-foreground">
						{fmt(active.minutes)}′
					</div>
					<div className="font-sans text-[10px] text-muted-foreground">
						{es ? "Rotación + bajas" : "Rotation + outs"}
					</div>
				</div>

				<div className="rounded-md border border-border/50 bg-muted/20 px-3 py-2.5">
					<div className="font-sans text-[10px] uppercase text-muted-foreground">
						{es ? "3. Val. bruta" : "3. Raw PIR"}
					</div>
					<div className="mt-1 font-sans text-lg font-semibold tabular-nums text-foreground">
						{fmt(rawPir)}
					</div>
					<div className="font-sans text-[10px] text-muted-foreground">
						{fmt(active.pirPerMin, 2)} {es ? "val/min" : "PIR/min"}
					</div>
				</div>

				<div className="rounded-md border border-border/50 bg-muted/20 px-3 py-2.5">
					<div className="font-sans text-[10px] uppercase text-muted-foreground">
						{es ? "4. Bonus +20 %" : "4. +20% bonus"}
					</div>
					<div className="mt-1 font-sans text-lg font-semibold tabular-nums text-foreground">
						+{fmt(winBonus)}
					</div>
					<div className="font-sans text-[10px] text-muted-foreground">
						Elo {Math.round(active.pWin * 100)}% {es ? "vic." : "win"}
					</div>
				</div>

				<div className="col-span-2 sm:col-span-1 rounded-md border border-[var(--sm-orange)]/60 bg-[var(--sm-orange)]/10 px-3 py-2.5">
					<div className="font-sans text-[10px] uppercase text-[var(--sm-orange)] font-semibold">
						{es ? "Estimación" : "Forecast"}
					</div>
					<div className="mt-1 font-sans text-lg font-bold tabular-nums text-[var(--sm-orange)]">
						{fmt(active.expectedPts)} pts
					</div>
					<div className="font-sans text-[10px] text-foreground/80">
						p10 {fmt(active.p10)} · p90 {fmt(active.p90)}
					</div>
				</div>
			</div>

			{/* Side-by-side Violin Density Plot */}
			<div className="rounded-lg border border-border/50 bg-muted/15 p-3 sm:p-4">
				<svg
					viewBox={`0 0 ${W} ${H}`}
					className="w-full h-auto overflow-visible"
					role="img"
					aria-label={
						es
							? "Gráfico de violín comparando distribución simétrica frente a distribución con techo asimétrico"
							: "Violin plot comparing symmetric score distribution against right-skewed high-ceiling distribution"
					}
				>
					{/* Vertical grid lines */}
					{[0, 5, 10, 15, 20, 25, 30, 35].map((tick) => {
						const x = xScale(tick);
						return (
							<g key={tick}>
								<line
									x1={x}
									y1={16}
									x2={x}
									y2={H - 28}
									stroke="currentColor"
									strokeOpacity={tick === 15 ? 0.24 : 0.1}
									strokeDasharray={tick === 15 ? "4 3" : undefined}
								/>
								<text
									x={x}
									y={H - 10}
									textAnchor="middle"
									className="fill-muted-foreground font-sans text-[10px]"
								>
									{tick}
								</text>
							</g>
						);
					})}

					{/* Violin 1 (top): Pierre Oriola J10 */}
					{(() => {
						const p = PROFILES[0]!;
						const cy = 62;
						const isSel = activeId === p.id;
						const path = buildViolinPath(p.density, xScale, cy, 30);
						return (
							<g
								className="cursor-pointer transition-opacity"
								opacity={isSel ? 1 : 0.55}
								onClick={() => setActiveId(p.id)}
							>
								<text
									x={padL}
									y={24}
									className="fill-foreground font-sans text-[11.5px] font-semibold"
								>
									{es ? p.titleEs : p.titleEn}
								</text>
								<text
									x={W - padR}
									y={24}
									textAnchor="end"
									className="fill-muted-foreground font-sans text-[10px]"
								>
									p10={fmt(p.p10)} · p50={fmt(p.p50)} · p90={fmt(p.p90)}
								</text>
								<path
									d={path}
									fill="currentColor"
									fillOpacity={0.16}
									stroke="currentColor"
									strokeOpacity={0.65}
									strokeWidth={1.6}
								/>
								{/* p10-p90 whisker */}
								<line
									x1={xScale(p.p10)}
									y1={cy}
									x2={xScale(p.p90)}
									y2={cy}
									stroke="currentColor"
									strokeWidth={2.5}
									strokeOpacity={0.75}
								/>
								<circle
									cx={xScale(p.p10)}
									cy={cy}
									r={3.5}
									className="fill-muted-foreground"
								/>
								<circle
									cx={xScale(p.p50)}
									cy={cy}
									r={5}
									className="fill-foreground stroke-background"
									strokeWidth={1.8}
								/>
								<circle
									cx={xScale(p.p90)}
									cy={cy}
									r={3.5}
									className="fill-muted-foreground"
								/>
								{/* DNP zero-point probability mass at x=0 */}
								<line
									x1={xScale(0)}
									y1={cy - 12}
									x2={xScale(0)}
									y2={cy + 12}
									stroke="currentColor"
									strokeWidth={3}
									strokeOpacity={0.55}
								/>
								<text
									x={xScale(0) + 4}
									y={cy - 15}
									className="fill-muted-foreground font-sans text-[8.5px]"
								>
									8% DNP
								</text>
								{/* Actual J10 score marker (36.0) */}
								<line
									x1={xScale(p.actualPts)}
									y1={cy - 22}
									x2={xScale(p.actualPts)}
									y2={cy + 20}
									stroke="var(--sm-orange)"
									strokeDasharray="3 2"
									strokeWidth={1.3}
								/>
								<text
									x={xScale(p.actualPts) - 4}
									y={cy - 25}
									textAnchor="end"
									fill="var(--sm-orange)"
									className="font-sans text-[9.5px] font-semibold"
								>
									{es ? "Real J10: 36,0 (> p90)" : "Actual J10: 36.0 (> p90)"}
								</text>
							</g>
						);
					})()}

					{/* Violin 2 (bottom): Explosive right-skewed */}
					{(() => {
						const p = PROFILES[1]!;
						const cy = 152;
						const isSel = activeId === p.id;
						const path = buildViolinPath(p.density, xScale, cy, 32);
						return (
							<g
								className="cursor-pointer transition-opacity"
								opacity={isSel ? 1 : 0.55}
								onClick={() => setActiveId(p.id)}
							>
								<text
									x={padL}
									y={114}
									fill="var(--sm-orange)"
									className="font-sans text-[11.5px] font-semibold"
								>
									{es ? p.titleEs : p.titleEn}
								</text>
								<text
									x={W - padR}
									y={114}
									textAnchor="end"
									className="fill-foreground font-sans text-[10px]"
								>
									p10={fmt(p.p10)} · p50={fmt(p.p50)} · p90={fmt(p.p90)}
								</text>
								<path
									d={path}
									fill="var(--sm-orange)"
									fillOpacity={0.22}
									stroke="var(--sm-orange)"
									strokeWidth={1.8}
								/>
								{/* Highlight p50 -> p90 upside tail */}
								<line
									x1={xScale(p.p10)}
									y1={cy}
									x2={xScale(p.p50)}
									y2={cy}
									stroke="var(--sm-orange)"
									strokeWidth={2}
									strokeOpacity={0.5}
								/>
								<line
									x1={xScale(p.p50)}
									y1={cy}
									x2={xScale(p.p90)}
									y2={cy}
									stroke="var(--sm-orange)"
									strokeWidth={3.2}
								/>
								<circle
									cx={xScale(p.p10)}
									cy={cy}
									r={3.5}
									fill="var(--sm-orange)"
									fillOpacity={0.7}
								/>
								<circle
									cx={xScale(p.p50)}
									cy={cy}
									r={5}
									fill="var(--sm-orange)"
									className="stroke-background"
									strokeWidth={1.8}
								/>
								<circle
									cx={xScale(p.p90)}
									cy={cy}
									r={4}
									fill="var(--sm-orange)"
								/>
								{/* DNP zero-point probability mass at x=0 */}
								<line
									x1={xScale(0)}
									y1={cy - 12}
									x2={xScale(0)}
									y2={cy + 12}
									stroke="var(--sm-orange)"
									strokeWidth={3}
									strokeOpacity={0.65}
								/>
								<text
									x={xScale(0) + 4}
									y={cy - 15}
									fill="var(--sm-orange)"
									className="font-sans text-[8.5px]"
								>
									{es ? "7% DNP" : "7% DNP"}
								</text>
								{/* Actual J10 score marker (24.0) */}
								<line
									x1={xScale(24)}
									y1={cy - 26}
									x2={xScale(24)}
									y2={cy + 22}
									stroke="var(--foreground)"
									strokeDasharray="3 2"
									strokeWidth={1.3}
								/>
								<text
									x={xScale(24)}
									y={cy - 29}
									textAnchor="middle"
									className="fill-foreground font-sans text-[9.5px] font-semibold"
								>
									{es ? "Real J10: 24,0" : "Actual J10: 24.0"}
								</text>
								<text
									x={xScale(24.7)}
									y={cy + 26}
									textAnchor="middle"
									fill="var(--sm-orange)"
									className="font-sans text-[9.5px] font-semibold"
								>
									{es
										? "+12,7 pts de cola (p50→p90)"
										: "+12.7 pts upside tail (p50→p90)"}
								</text>
							</g>
						);
					})()}
				</svg>
			</div>

			<figcaption className="pt-2 border-t border-border/40 font-sans text-[11px] text-muted-foreground leading-relaxed">
				{es
					? "Bandas condicionales a jugar (p10/p50/p90 de MultiQuantile, aparte del 4–7 % de riesgo de cero por DNP). En una general de 34 jornadas manda la media esperada E[Y]; los cuantiles asimétricos brillan para cazar supervaloraciones, asaltar una jornada concreta o desempatar entre dos perfiles con la misma esperanza."
					: "Conditional-on-playing bands (MultiQuantile p10/p50/p90, separate from the 4–7% zero-point DNP mass). Over a 34-round leaderboard, expected value E[Y] rules; asymmetric quantiles earn their keep when hunting monster breakout games, chasing a weekly prize, or breaking ties between profiles with the same mean."}
			</figcaption>
		</figure>
	);
}

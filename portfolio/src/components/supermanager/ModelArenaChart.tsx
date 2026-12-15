import { useEffect, useId, useRef, useState } from "react";

type ViewMode = "replay" | "pareto" | "prospective";

interface ModelArenaChartProps {
	lang?: "en" | "es";
}

interface ModelRow {
	name: string;
	points: number;
	wealth?: number;
	tag: "baseline" | "challenger" | "winner" | "human";
	noteEn: string;
	noteEs: string;
}

const J1_J7_MODELS: ModelRow[] = [
	{
		name: "Direct Staged CatBoost",
		points: 1237.8,
		wealth: 8.59,
		tag: "winner",
		noteEn: "Best retained policy: 64.4% of the 1,921.6 hindsight oracle.",
		noteEs: "Mejor política retenida: 64,4 % del techo perfecto de 1.921,6.",
	},
	{
		name: "EsoEsAntideportiva (Human)",
		points: 1235.8,
		wealth: 8.84,
		tag: "human",
		noteEn: "My actual team through J7 (€8.84M Bróker).",
		noteEs: "Mi equipo real hasta la J7 (8,84 M€ de Bróker).",
	},
	{
		name: "Ranker + Direct ensemble",
		points: 1170.0,
		tag: "challenger",
		noteEn: "Equal-weight blend of YetiRank and direct CatBoost.",
		noteEs: "Mezcla a partes iguales entre YetiRank y CatBoost directo.",
	},
	{
		name: "3-Round rolling ILP",
		points: 1164.4,
		tag: "challenger",
		noteEn: "Multi-week horizon; 3-round forecast noise outweighed planning.",
		noteEs: "ILP a tres jornadas; el error a 3 semanas superó al plan.",
	},
	{
		name: "Opp + Personal rate (control)",
		points: 1140.2,
		wealth: 8.03,
		tag: "challenger",
		noteEn: "Matched 80-feature opportunity control with shrunk raw PIR rate.",
		noteEs:
			"Control de 80 variables con tasa personal de valoración suavizada.",
	},
	{
		name: "CatBoost YetiRank",
		points: 1103.4,
		tag: "challenger",
		noteEn:
			"Weekly listwise ranker calibrated to points via isotonic regression.",
		noteEs: "Ranker semanal calibrado a puntos con regresión isotónica.",
	},
	{
		name: "Opportunity v8",
		points: 1068.8,
		wealth: 7.51,
		tag: "challenger",
		noteEn: "Five rotation states; zero selected DNPs across J1–J6.",
		noteEs: "Cinco estados de rotación; cero DNP seleccionados en J1–J6.",
	},
	{
		name: "Anchored CatBoost",
		points: 1052.2,
		wealth: 7.77,
		tag: "challenger",
		noteEn:
			"Residual corrections around personal rate × minutes; inconsistent.",
		noteEs: "Correcciones sobre tasa personal × minutos; irregular.",
	},
	{
		name: "Context-v3 (J8 live model)",
		points: 1051.6,
		tag: "baseline",
		noteEn: "Earlier reference model used in the frozen J8 shadow trial.",
		noteEs: "Modelo anterior usado en la prueba real congelada de la J8.",
	},
	{
		name: "Recent-5 form",
		points: 993.4,
		wealth: 9.16,
		tag: "baseline",
		noteEn: "Richest squad (€9.16M Bróker), yet 244.4 pts behind CatBoost.",
		noteEs: "Equipo más rico (9,16 M€), pero 244,4 pts detrás de CatBoost.",
	},
	{
		name: "Price-only control",
		points: 899.6,
		tag: "baseline",
		noteEn: "Simple market-price proxy excluding confirmed outs.",
		noteEs:
			"Control simple por precio de mercado excluyendo bajas confirmadas.",
	},
];

const J8_PROSPECTIVE: ModelRow[] = [
	{
		name: "SHORTS INFINITS (#1 overall)",
		points: 176.0,
		tag: "challenger",
		noteEn: "League leader in J8 (cumulative 1,622.6).",
		noteEs: "Líder general en la J8 (acumulado 1.622,6).",
	},
	{
		name: "EsoEsAntideportiva (Human)",
		points: 140.0,
		tag: "human",
		noteEn: "My actual J8 score (cumulative 1,375.8).",
		noteEs: "Mi puntuación real en la J8 (acumulado 1.375,8).",
	},
	{
		name: "Frozen AI (context-v3)",
		points: 129.8,
		tag: "winner",
		noteEn: "+40.0 over holding, −10.2 vs my team. Hit by the 200-min bug.",
		noteEs:
			"+40,0 sobre mantener, −10,2 frente a mi equipo. Afectada por el fallo de los 200 min.",
	},
	{
		name: "Hold J7 squad (0 swaps)",
		points: 89.8,
		tag: "baseline",
		noteEn: "Zero transfers from the J7 roster.",
		noteEs: "Cero cambios respecto a la plantilla de la J7.",
	},
];

const BUG_PLAYERS = [
	{
		name: "Justin Robinson (BAR)",
		preNorm: 20.0,
		bugProjected: 37.4,
		actual: 15.1,
	},
	{
		name: "Andrés Feliz (RMB)",
		preNorm: 18.6,
		bugProjected: 38.0,
		actual: 24.0,
	},
];

export default function ModelArenaChart({ lang = "en" }: ModelArenaChartProps) {
	const es = lang === "es";
	const baseId = useId();
	const figRef = useRef<HTMLElement>(null);
	const [view, setView] = useState<ViewMode>("replay");
	const [showOracle, setShowOracle] = useState(false);
	const [revealed, setRevealed] = useState(false);

	useEffect(() => {
		const el = figRef.current;
		if (!el) return;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			setRevealed(true);
			return;
		}
		const io = new IntersectionObserver(
			(entries) => {
				if (entries[0]?.isIntersecting) {
					setRevealed(true);
					io.disconnect();
				}
			},
			{ threshold: 0.15 },
		);
		io.observe(el);
		return () => io.disconnect();
	}, []);

	const fmt = (n: number, decimals = 1) =>
		n.toLocaleString(es ? "es-ES" : "en-US", {
			minimumFractionDigits: decimals,
			maximumFractionDigits: decimals,
		});

	const minDomain = 850;
	const maxDomain = showOracle ? 1960 : 1500;
	const pct = (v: number) =>
		Math.max(
			0,
			Math.min(100, ((v - minDomain) / (maxDomain - minDomain)) * 100),
		);

	const dotColor = (tag: ModelRow["tag"]) => {
		if (tag === "winner") return "text-[var(--sm-orange)]";
		if (tag === "human") return "text-foreground";
		if (tag === "challenger") return "text-muted-foreground/80";
		return "text-muted-foreground/50";
	};

	const BasketballMark = ({
		size,
		className,
	}: {
		size: number;
		className?: string;
	}) => (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			className={className}
			aria-hidden="true"
		>
			<circle cx="12" cy="12" r="10" fill="currentColor" />
			<path
				d="M2.5 12h19M12 2.5v19M5.2 5.2c3.2 2.4 3.2 11.2 0 13.6M18.8 5.2c-3.2 2.4-3.2 11.2 0 13.6"
				stroke="var(--background)"
				strokeWidth="1.7"
				strokeLinecap="round"
			/>
		</svg>
	);

	const paretoPoints = J1_J7_MODELS.filter((m) => m.wealth !== undefined);

	return (
		<figure
			ref={figRef}
			className="not-prose my-10 border-y border-border/60 py-7"
		>
			{/* Header & minimal underline tabs */}
			<div className="flex flex-wrap items-baseline justify-between gap-4 mb-6">
				<div>
					<div className="font-sans text-sm font-medium text-foreground">
						{view === "replay"
							? es
								? "Comparativa de modelos · Simulación J1–J7 (puntos acumulados)"
								: "Model bake-off · J1–J7 replay (cumulative points)"
							: view === "pareto"
								? es
									? "La paradoja del Bróker · Puntos vs. riqueza final en J7"
									: "The Bróker paradox · Points vs. final J7 squad wealth"
								: es
									? "Prueba congelada en vivo · Jornada 8 (context-v3)"
									: "Frozen live trial · Round 8 (context-v3)"}
					</div>
					<div className="font-mono text-[11px] text-muted-foreground mt-0.5">
						{view === "replay"
							? es
								? "Gráfico de puntos (escala 850–1.500 sin distorsión de barras)"
								: "Cleveland dot plot (850–1,500 scale, zero bar-length distortion)"
							: view === "pareto"
								? es
									? "El dinero no garantiza puntos: Recent-5 fue el más rico y quedó penúltimo"
									: "Wealth does not guarantee points: Recent-5 was richest yet finished near last"
								: es
									? "Escala desde 0 · paquete sellado con hash antes del cierre del 12 nov 2026"
									: "Zero-based scale · hash-sealed packet before the Nov 12, 2026 lock"}
					</div>
				</div>

				<div
					role="tablist"
					aria-label={es ? "Vistas de comparativa" : "Comparison views"}
					className="flex items-center gap-5 border-b border-border/50"
				>
					{(
						[
							["replay", es ? "J1–J7" : "J1–J7 Replay"],
							["pareto", es ? "Puntos vs. Bróker" : "Score vs. Wealth"],
							["prospective", es ? "J8 en vivo" : "J8 Live Trial"],
						] as const
					).map(([id, label]) => {
						const active = view === id;
						return (
							<button
								key={id}
								type="button"
								role="tab"
								id={`${baseId}-tab-${id}`}
								aria-selected={active}
								aria-controls={`${baseId}-panel-${id}`}
								onClick={() => setView(id)}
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

			{/* VIEW 1: Honest Cleveland Dot Plot */}
			{view === "replay" && (
				<div
					id={`${baseId}-panel-replay`}
					role="tabpanel"
					aria-labelledby={`${baseId}-tab-replay`}
				>
					<div className="flex flex-wrap items-center justify-between gap-3 mb-4 text-[11px] font-mono text-muted-foreground">
						<div className="flex flex-wrap items-center gap-4">
							<span className="inline-flex items-center gap-1.5">
								<BasketballMark size={13} className="text-[var(--sm-orange)]" />
								{es ? "Mejor IA" : "Best AI"}
							</span>
							<span className="inline-flex items-center gap-1.5">
								<BasketballMark size={13} className="text-foreground" />
								{es ? "Mi equipo" : "My team"}
							</span>
							<span>{es ? "Líder #1: 1.446,6" : "#1 Leader: 1,446.6"}</span>
						</div>
						<label className="inline-flex items-center gap-2 cursor-pointer select-none">
							<input
								type="checkbox"
								checked={showOracle}
								onChange={(e) => setShowOracle(e.target.checked)}
								className="accent-[var(--sm-orange)]"
							/>
							<span>
								{es
									? "Mostrar oráculo (1.921,6)"
									: "Show hindsight oracle (1,921.6)"}
							</span>
						</label>
					</div>

					<div className="space-y-2.5">
						{J1_J7_MODELS.map((row, idx) => {
							const left = pct(row.points);
							const leaderLeft = pct(1446.6);
							const oracleLeft = pct(1921.6);
							const highlight = row.tag === "winner" || row.tag === "human";
							return (
								<div
									key={row.name}
									className="grid grid-cols-1 sm:grid-cols-[195px_1fr_72px] items-center gap-y-1 gap-x-4 py-1"
								>
									<div
										className={`font-sans text-xs truncate ${
											highlight
												? "font-semibold text-foreground"
												: "text-muted-foreground"
										}`}
										title={es ? row.noteEs : row.noteEn}
									>
										{row.name}
									</div>
									<div className="relative h-5 flex items-center">
										<div className="w-full h-px bg-border/80" />
										{/* #1 leader marker */}
										<div
											className="absolute top-0.5 bottom-0.5 w-px border-l border-dashed border-muted-foreground/60"
											style={{ left: `${leaderLeft}%` }}
											aria-hidden="true"
										/>
										{showOracle && (
											<div
												className="absolute top-0.5 bottom-0.5 w-px border-l border-dashed border-[var(--sm-orange)]/70"
												style={{ left: `${oracleLeft}%` }}
												aria-hidden="true"
											/>
										)}
										{/* Basketball marker */}
										<div
											className={`absolute -translate-x-1/2 flex items-center justify-center transition-all duration-700 ease-out ${dotColor(row.tag)}`}
											style={{
												left: `${revealed ? left : 0}%`,
												transitionDelay: `${idx * 35}ms`,
											}}
										>
											<BasketballMark size={highlight ? 16 : 12} />
										</div>
									</div>
									<div
										className={`font-mono text-xs tabular-nums sm:text-right ${
											row.tag === "winner"
												? "text-[var(--sm-orange)] font-semibold"
												: highlight
													? "text-foreground font-semibold"
													: "text-muted-foreground"
										}`}
									>
										{fmt(row.points)}
									</div>
								</div>
							);
						})}
					</div>

					<figcaption className="mt-5 pt-3 border-t border-border/40 font-mono text-[11px] text-muted-foreground leading-relaxed">
						{es
							? "Nota de honestidad: J1–J7 se inspeccionó repetidamente durante el desarrollo. Al iniciar CatBoost desde la plantilla de partida del control Opp + Personal rate (1.140,2), su ventaja bajó de +97,6 a +22,8 puntos."
							: "Honesty note: J1–J7 was repeatedly inspected during development. Starting CatBoost from the Opp + Personal rate control's (1,140.2) opening squad cut its edge from +97.6 to +22.8 points."}
					</figcaption>
				</div>
			)}

			{/* VIEW 2: Score vs Wealth Pareto Scatter */}
			{view === "pareto" && (
				<div
					id={`${baseId}-panel-pareto`}
					role="tabpanel"
					aria-labelledby={`${baseId}-tab-pareto`}
				>
					<svg
						viewBox="0 0 640 265"
						className="w-full h-auto block"
						role="img"
						aria-label={
							es
								? "Dispersión de puntos acumulados frente a riqueza en Bróker al final de J7"
								: "Scatter plot of J1-J7 points versus final Bróker wealth"
						}
					>
						{/* Axes */}
						<line
							x1="68"
							y1="220"
							x2="600"
							y2="220"
							stroke="var(--border)"
							strokeWidth="1"
						/>
						<line
							x1="68"
							y1="24"
							x2="68"
							y2="220"
							stroke="var(--border)"
							strokeWidth="1"
						/>

						{/* Grid ticks: X wealth 7.3M..9.4M, Y points 950..1280 */}
						{[7.5, 8.0, 8.5, 9.0].map((w) => {
							const x = 68 + ((w - 7.3) / (9.4 - 7.3)) * 520;
							return (
								<g key={w}>
									<line
										x1={x}
										y1="24"
										x2={x}
										y2="220"
										stroke="var(--border)"
										strokeDasharray="2 3"
										opacity="0.5"
									/>
									<text
										x={x}
										y="238"
										textAnchor="middle"
										fill="var(--muted-foreground)"
										fontSize="10.5"
										fontFamily="var(--font-mono)"
									>
										€{w.toFixed(1)}M
									</text>
								</g>
							);
						})}
						{[1000, 1100, 1200].map((p) => {
							const y = 220 - ((p - 950) / (1280 - 950)) * 188;
							return (
								<g key={p}>
									<line
										x1="68"
										y1={y}
										x2="600"
										y2={y}
										stroke="var(--border)"
										strokeDasharray="2 3"
										opacity="0.5"
									/>
									<text
										x="58"
										y={y + 4}
										textAnchor="end"
										fill="var(--muted-foreground)"
										fontSize="10.5"
										fontFamily="var(--font-mono)"
									>
										{p}
									</text>
								</g>
							);
						})}

						{/* Points */}
						{paretoPoints.map((m) => {
							const x = 68 + ((m.wealth! - 7.3) / (9.4 - 7.3)) * 520;
							const y = 220 - ((m.points - 950) / (1280 - 950)) * 188;
							const isWin = m.tag === "winner";
							const isHuman = m.tag === "human";
							const labelLeft = m.wealth! > 8.7;
							return (
								<g key={m.name}>
									<circle
										cx={x}
										cy={y}
										r={isWin || isHuman ? 6 : 4.5}
										fill={
											isWin
												? "var(--sm-orange)"
												: isHuman
													? "var(--foreground)"
													: "var(--muted-foreground)"
										}
									/>
									<text
										x={labelLeft ? x - 10 : x + 10}
										y={y + 4}
										textAnchor={labelLeft ? "end" : "start"}
										fill={
											isWin || isHuman
												? "var(--foreground)"
												: "var(--muted-foreground)"
										}
										fontSize="11"
										fontFamily="var(--font-sans)"
										fontWeight={isWin || isHuman ? "600" : "400"}
									>
										{m.name.replace(" (Human)", "").replace(" (control)", "")} (
										{fmt(m.points)})
									</text>
								</g>
							);
						})}

						<text
							x="334"
							y="258"
							textAnchor="middle"
							fill="var(--muted-foreground)"
							fontSize="10.5"
							fontFamily="var(--font-mono)"
						>
							{es
								? "Riqueza final de plantilla en J7 (Bróker €M)"
								: "Final J7 squad wealth (Bróker €M)"}
						</text>
					</svg>
				</div>
			)}

			{/* VIEW 3: J8 Frozen Trial (zero-based bars + 200-min bug bullet bars) */}
			{view === "prospective" && (
				<div
					id={`${baseId}-panel-prospective`}
					role="tabpanel"
					aria-labelledby={`${baseId}-tab-prospective`}
					className="space-y-6"
				>
					<div className="space-y-3">
						{J8_PROSPECTIVE.map((row) => {
							const widthPct = (row.points / 190) * 100;
							const highlight = row.tag === "winner" || row.tag === "human";
							return (
								<div
									key={row.name}
									className="grid grid-cols-1 sm:grid-cols-[205px_1fr_64px] items-center gap-y-1 gap-x-4"
								>
									<div
										className={`font-sans text-xs ${
											highlight
												? "font-semibold text-foreground"
												: "text-muted-foreground"
										}`}
									>
										{row.name}
									</div>
									<div className="h-3 bg-muted/50 rounded-sm overflow-hidden">
										<div
											className={`h-full rounded-sm ${
												row.tag === "winner"
													? "bg-[var(--sm-orange)]"
													: row.tag === "human"
														? "bg-foreground/85"
														: "bg-muted-foreground/45"
											}`}
											style={{ width: `${widthPct}%` }}
										/>
									</div>
									<div className="font-mono text-xs tabular-nums sm:text-right font-semibold text-foreground">
										{fmt(row.points)}
									</div>
								</div>
							);
						})}
					</div>

					{/* Unboxed 200-minute bug bullet bars */}
					<div className="pt-5 border-t border-border/50 space-y-3">
						<div className="flex flex-wrap items-baseline justify-between gap-2">
							<span className="font-sans text-xs font-semibold text-foreground">
								{es
									? "El fallo de los 200 minutos en J8 · minutos sin escalar vs. inflados vs. reales"
									: "The J8 200-minute bug · raw estimate vs. inflated projection vs. actual minutes"}
							</span>
							<span className="font-mono text-[10.5px] text-muted-foreground">
								{es
									? "Marca = sin escalar · Sombra = fallo · Barra = real"
									: "Tick = raw · Ghost = bug · Solid = actual"}
							</span>
						</div>

						{BUG_PLAYERS.map((p) => (
							<div
								key={p.name}
								className="grid grid-cols-1 sm:grid-cols-[175px_1fr_145px] items-center gap-y-1 gap-x-4"
							>
								<span className="font-sans text-xs font-medium text-foreground">
									{p.name}
								</span>
								<div className="relative h-3.5 bg-muted/40 rounded-sm">
									{/* Ghost inflated bar */}
									<div
										className="absolute inset-y-0 left-0 bg-[var(--sm-orange)]/30 rounded-sm"
										style={{ width: `${(p.bugProjected / 40) * 100}%` }}
									/>
									{/* Actual bar */}
									<div
										className="absolute inset-y-0.5 left-0 bg-foreground/80 rounded-sm"
										style={{ width: `${(p.actual / 40) * 100}%` }}
									/>
									{/* Pre-normalization raw tick */}
									<div
										className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-[var(--sm-orange)]"
										style={{ left: `${(p.preNorm / 40) * 100}%` }}
										title={`Raw: ${p.preNorm} min`}
									/>
								</div>
								<span className="font-mono text-[11px] tabular-nums text-muted-foreground sm:text-right">
									{fmt(p.preNorm)} →{" "}
									<span className="text-[var(--sm-orange)] font-semibold">
										{fmt(p.bugProjected)}
									</span>{" "}
									/ {fmt(p.actual)}m
								</span>
							</div>
						))}
					</div>
				</div>
			)}
		</figure>
	);
}

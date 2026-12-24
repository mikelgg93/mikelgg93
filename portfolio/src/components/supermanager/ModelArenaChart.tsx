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

const J1_J12_MODELS: ModelRow[] = [
	{
		name: "Staged CatBoost v1 (ACB only)",
		points: 2176.4,
		wealth: 9.28,
		tag: "challenger",
		noteEn:
			"ACB-only baseline (MAE 5.020 · €9.28M · ~Top 10.2%). Edges v2 on this 13-round path despite higher per-player error.",
		noteEs:
			"Baseline solo ACB (MAE 5,020 · 9,28 M€ · ~Top 10,2 %). Supera a v2 en esta trayectoria de 13 jornadas pese a tener peor MAE.",
	},
	{
		name: "EsoEsAntideportiva (Human)",
		points: 2157.0,
		wealth: 8.97,
		tag: "human",
		noteEn: "My actual team through J13 (#11,810 / 98,293 · €8.97M Bróker).",
		noteEs: "Mi equipo real hasta la J13 (#11.810 / 98.293 · 8,97 M€ Bróker).",
	},
	{
		name: "Staged CatBoost v2 (points only)",
		points: 2125.6,
		wealth: 8.34,
		tag: "challenger",
		noteEn:
			"Same v2 forecaster on pure points (ew=0): 1,247.2 in J1–J7, €8.34M final Bróker (~Top 15.6%).",
		noteEs:
			"Mismo predictor v2 solo a puntos (ew=0): 1.247,2 en J1–J7, 8,34 M€ Bróker (~Top 15,6 %).",
	},
	{
		name: "Staged CatBoost v2 (Selected · MAE 4.99)",
		points: 2120.0,
		wealth: 8.56,
		tag: "winner",
		noteEn:
			"Best forecaster (MAE 4.990 · Newcomer MAE 4.832 · 10 foreign leagues + 72h fatigue + market-adaptive Bróker · 59.3% of oracle · ~Top 16.2%).",
		noteEs:
			"Mejor predictor (MAE 4,990 · Debutantes 4,832 · 10 ligas extranjeras + fatiga 72h + Bróker adaptativo · 59,3 % del oráculo · ~Top 16,2 %).",
	},
	{
		name: "Ridge (points only)",
		points: 2099.0,
		wealth: 8.8,
		tag: "challenger",
		noteEn: "Single-stage linear L2 model on points only (€8.80M, ~Top 18.4%).",
		noteEs:
			"Modelo lineal Ridge en 1 paso solo a puntos (8,80 M€, ~Top 18,4 %).",
	},
	{
		name: "LightGBM (points only)",
		points: 2043.2,
		wealth: 8.09,
		tag: "challenger",
		noteEn:
			"Single-stage LightGBM (ew=0): −76.8 pts behind Staged CatBoost v2 (~Top 24.3%).",
		noteEs:
			"LightGBM en 1 paso (ew=0): −76,8 pts detrás de Staged CatBoost v2 (~Top 24,3 %).",
	},
	{
		name: "XGBoost (points only)",
		points: 1974.4,
		wealth: 8.29,
		tag: "challenger",
		noteEn:
			"Single-stage XGBoost (ew=0): −145.6 pts behind Staged CatBoost v2 (~Top 32.0%).",
		noteEs:
			"XGBoost en 1 paso (ew=0): −145,6 pts detrás de Staged CatBoost v2 (~Top 32,0 %).",
	},
	{
		name: "Recent-5 form",
		points: 1940.6,
		wealth: 9.49,
		tag: "baseline",
		noteEn:
			"Chasing 5-game hot streaks: lagged early (948.8), rallied on €9.49M Bróker (~Top 35.4%).",
		noteEs:
			"Perseguir rachas de 5 partidos: arrancó flojo (948,8) y remontó con 9,49 M€ (~Top 35,4 %).",
	},
	{
		name: "Price-only control",
		points: 1281.4,
		wealth: 5.42,
		tag: "baseline",
		noteEn: "Simple market-price proxy excluding confirmed outs (€5.42M).",
		noteEs:
			"Control simple por precio de mercado excluyendo bajas confirmadas (5,42 M€).",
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

	const minDomain = 1000;
	const maxDomain = showOracle ? 3700 : 2650;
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

	const paretoPoints = J1_J12_MODELS.filter(
		(m) => m.wealth !== undefined && m.wealth >= 7.0,
	);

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
								? "Comparativa de modelos · Simulación real J1–J13 (puntos acumulados)"
								: "Model bake-off · Real J1–J13 replay (cumulative points)"
							: view === "pareto"
								? es
									? "La paradoja del Bróker · Puntos vs. riqueza final en J13"
									: "The Bróker paradox · Points vs. final J13 squad wealth"
								: es
									? "Prueba congelada en vivo · Jornada 8 (context-v3)"
									: "Frozen live trial · Round 8 (context-v3)"}
					</div>
					<div className="font-mono text-[11px] text-muted-foreground mt-0.5">
						{view === "replay"
							? es
								? "Actas ACB + Euroliga/EuroCup + partes médicos oficiales J1–J13 (corte jul 2026)"
								: "Official ACB + EuroLeague/EuroCup boxes + J1–J13 medical bulletins (pre-Jul 2026)"
							: view === "pareto"
								? es
									? "Precisión récord (MAE 4,990) + Bróker adaptativo al mercado: CatBoost v2 suma 2.120,0 pts (8,56 M€) sin acaparar caja"
									: "Record accuracy (MAE 4.990) + market-adaptive Bróker: CatBoost v2 scores 2,120.0 pts (€8.56M) without hoarding cash"
								: es
									? "Escala desde 0 · paquete sellado con hash el 12 nov 2026 antes del cierre de J8"
									: "Zero-based scale · hash-sealed packet on Nov 12, 2026 before J8 lock"}
					</div>
				</div>

				<div
					role="tablist"
					aria-label={es ? "Vistas de comparativa" : "Comparison views"}
					className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:gap-5 border-b border-border/50"
				>
					{(
						[
							["replay", es ? "J1–J13" : "J1–J13 Replay"],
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
							<span>{es ? "Líder #1: 2.559,8" : "#1 Leader: 2,559.8"}</span>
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
									? "Mostrar oráculo J1–J13 (3.577,8)"
									: "Show J1–J13 oracle (3,577.8)"}
							</span>
						</label>
					</div>

					<div className="space-y-2.5">
						{J1_J12_MODELS.map((row, idx) => {
							const left = pct(row.points);
							const leaderLeft = pct(2559.8);
							const top25Left = pct(2037.0);
							const medianLeft = pct(1805.8);
							const oracleLeft = pct(3577.8);
							const highlight = row.tag === "winner" || row.tag === "human";
							const estPct =
								row.points >= 2178.2
									? 10.0 - ((row.points - 2178.2) / (2244.6 - 2178.2)) * 5.0
									: row.points >= 2037.0
										? 10.0 + ((2178.2 - row.points) / (2178.2 - 2037.0)) * 15.0
										: row.points >= 1805.8
											? 25.0 +
												((2037.0 - row.points) / (2037.0 - 1805.8)) * 25.0
											: 55.0;
							const pctTag =
								row.tag === "human"
									? "Top 12.0%"
									: estPct > 50
										? ">50%"
										: `~Top ${estPct.toFixed(1)}%`;
							return (
								<div
									key={row.name}
									className="grid grid-cols-1 sm:grid-cols-[200px_1fr_132px] items-center gap-y-1 gap-x-4 py-1"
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
										{/* Median & Top 25% & #1 leader markers */}
										<div
											className="absolute top-1 bottom-1 w-px border-l border-dotted border-muted-foreground/35"
											style={{ left: `${medianLeft}%` }}
											aria-hidden="true"
										/>
										<div
											className="absolute top-0.5 bottom-0.5 w-px border-l border-dashed border-[var(--sm-orange)]/45"
											style={{ left: `${top25Left}%` }}
											aria-hidden="true"
										/>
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
										className={`font-mono text-xs tabular-nums sm:text-right flex items-center sm:justify-end gap-2 ${
											row.tag === "winner"
												? "text-[var(--sm-orange)] font-semibold"
												: highlight
													? "text-foreground font-semibold"
													: "text-muted-foreground"
										}`}
									>
										<span>{fmt(row.points)}</span>
										<span className="text-[10px] opacity-75">{pctTag}</span>
									</div>
								</div>
							);
						})}
					</div>

					<figcaption className="mt-5 pt-3 border-t border-border/40 font-mono text-[11px] text-muted-foreground leading-relaxed">
						{es
							? "Replay continuo J1–J13 (corte jul 2026) con los 13 partes médicos oficiales de acb.com y actas europeas. Líneas verticales: Mediana 50 % (1.805,8), Top 25 % (2.037,0) y Líder #1 (2.559,8)."
							: "Continuous J1–J13 replay (pre-Jul 2026) with all 13 official acb.com medical bulletins and European box scores. Vertical guides: 50% Median (1,805.8), Top 25% (2,037.0), and #1 Leader (2,559.8)."}
					</figcaption>
				</div>
			)}

			{/* VIEW 2: Score vs Wealth Pareto Scatter */}
			{view === "pareto" && (
				<div
					id={`${baseId}-panel-pareto`}
					role="tabpanel"
					aria-labelledby={`${baseId}-tab-pareto`}
					className="overflow-x-auto -mx-1 px-1"
				>
					<svg
						viewBox="0 0 640 265"
						className="w-full h-auto block"
						role="img"
						aria-label={
							es
								? "Dispersión de puntos acumulados frente a riqueza en Bróker al final de J13"
								: "Scatter plot of J1–J13 points versus final Bróker wealth"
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

						{/* Grid ticks: X wealth 7.7M..10.5M, Y points 1900..2220 */}
						{[8.0, 8.8, 9.6, 10.4].map((w) => {
							const x = 68 + ((w - 7.7) / (10.5 - 7.7)) * 520;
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
						{[1950, 2050, 2150].map((p) => {
							const y = 220 - ((p - 1900) / (2220 - 1900)) * 188;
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
							const x = 68 + ((m.wealth! - 7.7) / (10.5 - 7.7)) * 520;
							const y = 220 - ((m.points - 1900) / (2220 - 1900)) * 188;
							const isWin = m.tag === "winner";
							const isHuman = m.tag === "human";
							const isXgb = m.name.startsWith("XGBoost");
							const isLgb = m.name.startsWith("LightGBM");
							const isV2Pts = m.name.includes("v2 (points only)");
							const isRidge = m.name.startsWith("Ridge");
							const labelLeft =
								isLgb || isV2Pts
									? true
									: isXgb || isWin
										? false
										: m.wealth! > 9.0;
							const dy = isLgb
								? -6
								: isV2Pts
									? -8
									: isWin
										? 12
										: isRidge
											? 14
											: isXgb
												? 12
												: 4;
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
										y={y + dy}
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
								? "Riqueza final de plantilla en J13 (Bróker €M)"
								: "Final J13 squad wealth (Bróker €M)"}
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

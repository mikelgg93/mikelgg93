import { useEffect, useId, useRef, useState } from "react";

interface PipelineCourtDiagramProps {
	lang?: "en" | "es";
}

interface StageInfo {
	id: string;
	num: string;
	shortEn: string;
	shortEs: string;
	titleEn: string;
	titleEs: string;
	metricEn: string;
	metricEs: string;
	summaryEn: string;
	summaryEs: string;
	anchorEs: string;
	anchorEn: string;
}

const STAGES: StageInfo[] = [
	{
		id: "data",
		num: "01",
		shortEn: "Data",
		shortEs: "Datos",
		titleEn: "Clean Multi-League Data",
		titleEs: "Recolección de datos",
		metricEn: "3,175 ACB · 991 Euro · 965 foreign seasons",
		metricEs: "3.175 ACB · 991 Euro · 965 temp. extranjeras",
		summaryEn:
			"Joins 10 historical ACB seasons (frozen pre-July 2026), SuperManager prices and cupo flags, Friday medical reports, European games, and 10 foreign leagues.",
		summaryEs:
			"Cruza 10 temporadas históricas ACB (congeladas antes de julio 2026), precios y cupos del SuperManager, partes médicos del viernes, actas europeas y 10 ligas extranjeras.",
		anchorEs: "los-datos",
		anchorEn: "the-data",
	},
	{
		id: "model",
		num: "02",
		shortEn: "Model",
		shortEs: "Modelo",
		titleEn: "4-Stage Prediction Model",
		titleEs: "Modelo predictivo en 4 etapas",
		metricEn: "MAE 4.974 · RMSE 7.80 · p10/p50/p90",
		metricEs: "MAE 4,974 · RMSE 7,80 · p10/p50/p90",
		summaryEn:
			"Turns recent form, rotation role, 72h fatigue, foul trouble, 3+ non-EU rules, Elo, and foreign priors into playing odds, minutes, raw PIR, and the +20% win bonus.",
		summaryEs:
			"Convierte forma reciente, rol en rotación, fatiga 72h, faltas, regla 3+ extras, Elo y ligas extranjeras en probabilidad de jugar, minutos, valoración y bonus del +20 %.",
		anchorEs: "el-modelo-predictivo",
		anchorEn: "the-prediction-model",
	},
	{
		id: "optimizer",
		num: "03",
		shortEn: "Optimizer",
		shortEs: "Optimizador",
		titleEn: "Exact Legal Roster & Bróker",
		titleEs: "Optimizador ILP y Bróker",
		metricEn: "2-4-4 · ≥4 cupos · ≤2 extras · ≤4 swaps",
		metricEs: "2-4-4 · ≥4 cupos · ≤2 extras · ≤4 cambios",
		summaryEn:
			"Evaluates millions of legal 10-man combinations in under a second to maximize expected points and smart Bróker growth under every SuperManager constraint.",
		summaryEs:
			"Evalúa millones de plantillas legales en menos de un segundo para maximizar puntos esperados y crecimiento inteligente del Bróker bajo todas las reglas.",
		anchorEs: "el-optimizador-y-el-bróker",
		anchorEn: "the-optimizer-and-bróker",
	},
	{
		id: "results",
		num: "04",
		shortEn: "Results",
		shortEs: "Resultados",
		titleEn: "Benchmark & Luck Paradox",
		titleEs: "Resultados y paradoja de la suerte",
		metricEn: "2,047.8–2,176.4 pts · Top 10–24%",
		metricEs: "2.047,8–2.176,4 pts · Top 10–24 %",
		summaryEn:
			"Compares every model family across 13 completed rounds and shows why the sharpest forecaster over 3,000+ games is not always the luckiest over 13 Sundays.",
		summaryEs:
			"Compara todas las familias en 13 jornadas reales y explica por qué el modelo más preciso sobre 3.000+ partidos no siempre es el más afortunado en 13 domingos.",
		anchorEs: "los-resultados",
		anchorEn: "the-results",
	},
	{
		id: "squad",
		num: "05",
		shortEn: "Squad",
		shortEs: "Equipo",
		titleEn: "Draft, Weekly Moves & Case Study",
		titleEs: "Equipo inicial, jornadas y ejemplo",
		metricEn: "J1 185.2 pts (Top 5%) · J1→J14★",
		metricEs: "J1 185,2 pts (Top 5 %) · J1→J14★",
		summaryEn:
			"Walks through the actual Round 1 draft, every weekly transfer across J1–J13, and one real Saturday signing (Jaime Pradilla in J10) from start to finish.",
		summaryEs:
			"Muestra el equipo inicial real de J1, los cambios semana a semana en J1–J13 y un fichaje real paso a paso (Jaime Pradilla en la J10).",
		anchorEs: "el-equipo-inicial-j1",
		anchorEn: "the-round-1-squad",
	},
];

export default function PipelineCourtDiagram({
	lang = "en",
}: PipelineCourtDiagramProps) {
	const es = lang === "es";
	const baseId = useId();
	const figureRef = useRef<HTMLElement>(null);
	const [activeId, setActiveId] = useState<string>("model");
	const [scrollStageId, setScrollStageId] = useState<string>("data");
	const [showFloating, setShowFloating] = useState(false);

	const activeIndex = Math.max(
		0,
		STAGES.findIndex((s) => s.id === activeId),
	);
	const stage = STAGES[activeIndex] ?? STAGES[1]!;

	const move = (delta: number) => {
		const next = (activeIndex + delta + STAGES.length) % STAGES.length;
		setActiveId(STAGES[next]!.id);
	};

	const jumpToStage = (item: StageInfo) => {
		setActiveId(item.id);
		const anchor = es ? item.anchorEs : item.anchorEn;
		const el =
			document.getElementById(anchor) ??
			Array.from(document.querySelectorAll("h2")).find((h) =>
				h.id.includes(item.id === "optimizer" ? "optimiz" : anchor.slice(0, 8)),
			);
		if (el) {
			el.scrollIntoView({ behavior: "smooth", block: "start" });
		}
	};

	useEffect(() => {
		const handleScroll = () => {
			const fig = figureRef.current;
			if (!fig) return;
			const rect = fig.getBoundingClientRect();
			const pastDiagram = rect.bottom < 80;
			const nearFooter =
				window.innerHeight + window.scrollY >=
				document.documentElement.scrollHeight - 280;
			setShowFloating(pastDiagram && !nearFooter);

			// Determine current reading stage from H2 positions
			let current = STAGES[0]!.id;
			for (const s of STAGES) {
				const anchor = es ? s.anchorEs : s.anchorEn;
				const el =
					document.getElementById(anchor) ??
					Array.from(document.querySelectorAll("h2")).find((h) =>
						h.id.includes(
							s.id === "optimizer" ? "optimiz" : anchor.slice(0, 8),
						),
					);
				if (el && el.getBoundingClientRect().top <= 160) {
					current = s.id;
				}
			}
			setScrollStageId(current);
		};

		handleScroll();
		window.addEventListener("scroll", handleScroll, { passive: true });
		return () => window.removeEventListener("scroll", handleScroll);
	}, [es]);

	const nodeX = [24, 152, 280, 408, 536];
	const nodeW = [104, 104, 104, 104, 100];

	return (
		<>
			<figure
				ref={figureRef}
				className="not-prose my-10 border-y border-border/60 py-7"
			>
				<div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
					<span className="font-sans text-sm font-medium text-foreground">
						{es
							? "Mapa del sistema · De los datos a la plantilla semanal"
							: "System roadmap · From raw data to the weekly lineup"}
					</span>
					<span className="font-sans text-[11px] text-muted-foreground">
						{es
							? "Pulsa cada fase para inspeccionarla"
							: "Click any stage to inspect"}
					</span>
				</div>

				<div
					role="tablist"
					aria-label={
						es
							? "Etapas del sistema SuperManager"
							: "SuperManager pipeline stages"
					}
					className="overflow-x-auto pb-2"
				>
					<svg viewBox="0 0 660 120" className="w-full h-auto block">
						{[0, 1, 2, 3].map((i) => {
							const x1 = nodeX[i]! + nodeW[i]!;
							const x2 = nodeX[i + 1]!;
							return (
								<g key={i}>
									<line
										x1={x1}
										y1="58"
										x2={x2 - 5}
										y2="58"
										stroke="currentColor"
										strokeOpacity="0.28"
										strokeWidth="1.4"
									/>
									<polygon
										points={`${x2 - 6},54 ${x2},58 ${x2 - 6},62`}
										fill="currentColor"
										fillOpacity="0.35"
									/>
								</g>
							);
						})}

						{STAGES.map((item, idx) => {
							const isActive = item.id === stage.id;
							const x = nodeX[idx]!;
							const w = nodeW[idx]!;
							return (
								<g
									key={item.id}
									id={`${baseId}-tab-${item.id}`}
									role="tab"
									tabIndex={isActive ? 0 : -1}
									aria-selected={isActive}
									aria-controls={`${baseId}-panel`}
									onClick={() => setActiveId(item.id)}
									onKeyDown={(e) => {
										if (e.key === "ArrowRight") {
											e.preventDefault();
											move(1);
										} else if (e.key === "ArrowLeft") {
											e.preventDefault();
											move(-1);
										}
									}}
									style={{ cursor: "pointer", outline: "none" }}
								>
									<rect
										x={x}
										y="28"
										width={w}
										height="60"
										rx="6"
										fill={
											isActive
												? "color-mix(in srgb, var(--sm-orange) 16%, transparent)"
												: "transparent"
										}
										stroke={isActive ? "var(--sm-orange)" : "var(--border)"}
										strokeWidth={isActive ? "1.75" : "1"}
									/>
									<text
										x={x + 10}
										y="48"
										fill={
											isActive ? "var(--sm-orange)" : "var(--muted-foreground)"
										}
										fontSize="10"
										fontFamily="var(--font-sans)"
										fontWeight="600"
									>
										{item.num}
									</text>
									<text
										x={x + 10}
										y="70"
										fill="var(--foreground)"
										fontSize="11.5"
										fontFamily="var(--font-sans)"
										fontWeight={isActive ? "600" : "500"}
									>
										{es ? item.shortEs : item.shortEn}
									</text>
								</g>
							);
						})}
					</svg>
				</div>

				<div
					id={`${baseId}-panel`}
					role="tabpanel"
					aria-labelledby={`${baseId}-tab-${stage.id}`}
					className="mt-3 pt-4 border-t border-border/50 space-y-2"
				>
					<div className="flex flex-wrap items-baseline justify-between gap-2">
						<h4 className="font-sans text-base font-semibold tracking-tight text-foreground m-0">
							{stage.num} · {es ? stage.titleEs : stage.titleEn}
						</h4>
						<span className="font-sans text-xs text-[var(--sm-orange)] tabular-nums">
							{es ? stage.metricEs : stage.metricEn}
						</span>
					</div>

					<p className="font-sans text-sm text-foreground/85 leading-relaxed m-0">
						{es ? stage.summaryEs : stage.summaryEn}
					</p>
				</div>
			</figure>

			{/* Sticky Floating Scroll-Spy Guide */}
			<nav
				aria-label={es ? "Guía flotante del sistema" : "Floating system guide"}
				className={`not-prose fixed bottom-4 left-1/2 -translate-x-1/2 z-40 transition-all duration-300 ${
					showFloating
						? "opacity-100 translate-y-0 pointer-events-auto"
						: "opacity-0 translate-y-4 pointer-events-none"
				}`}
			>
				<div className="flex items-center gap-0.5 sm:gap-1 max-w-[calc(100vw-1.5rem)] overflow-x-auto rounded-full border border-border/80 bg-background/90 backdrop-blur-md px-2 py-1.5 shadow-lg font-sans">
					{STAGES.map((item, idx) => {
						const isCurrent = item.id === scrollStageId;
						return (
							<div key={item.id} className="flex items-center">
								<button
									type="button"
									onClick={() => jumpToStage(item)}
									className={`px-2.5 py-1 rounded-full text-[11px] sm:text-xs transition-colors cursor-pointer whitespace-nowrap ${
										isCurrent
											? "bg-[var(--sm-orange)] text-white font-semibold"
											: "text-muted-foreground hover:text-foreground"
									}`}
								>
									{es ? item.shortEs : item.shortEn}
								</button>
								{idx < STAGES.length - 1 && (
									<span className="text-[10px] text-muted-foreground/40 px-0.5 select-none">
										›
									</span>
								)}
							</div>
						);
					})}
				</div>
			</nav>
		</>
	);
}

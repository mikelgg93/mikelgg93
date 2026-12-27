import { useId, useState } from "react";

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
}

const STAGES: StageInfo[] = [
	{
		id: "ingest",
		num: "01",
		shortEn: "Data",
		shortEs: "Datos",
		titleEn: "Multi-Competition Data Collection",
		titleEs: "Recolección de datos sin fugas",
		metricEn: "3,175 ACB games · 991 Euro boxes · 965 foreign seasons",
		metricEs: "3.175 partidos ACB · 991 actas Euro · 965 temp. extranjeras",
		summaryEn:
			"Joins 10 historical ACB seasons (frozen pre-July 2026), SuperManager prices and cupo flags, Friday medical bulletins, European workload boxes, and 10 foreign leagues in SQLite.",
		summaryEs:
			"Cruza 10 temporadas históricas ACB (congeladas antes de julio 2026), precios y cupos del SuperManager, partes médicos del viernes, actas europeas y 10 ligas extranjeras en SQLite.",
	},
	{
		id: "features",
		num: "02",
		shortEn: "Features",
		shortEs: "Variables",
		titleEn: "Basketball Context & Player Profile",
		titleEs: "Variables de baloncesto antes del cierre",
		metricEn: "L10 rate · 72h load · fouls · Elo · 10-league prior",
		metricEs: "Tasa L10 · carga 72h · faltas · Elo · prior 10 ligas",
		summaryEn:
			"Translates locker-room logic into numbers: shrunk PIR/min, 20-game rotation role, acute 72h fatigue, foul-trouble risk, vacant minutes from injured teammates, club Elo, and translated foreign-league rates.",
		summaryEs:
			"Traduce la lógica de vestuario a números: valoración por minuto suavizada, rol en rotación (20 partidos), fatiga aguda 72h, perfil de faltas, minutos vacantes, Elo del club y traducción de ligas extranjeras.",
	},
	{
		id: "catboost",
		num: "03",
		shortEn: "4-Stage ML",
		shortEs: "Predictor 4 etapas",
		titleEn: "Staged Ensemble + Calibrated Quantiles",
		titleEs: "Ensemble en 4 etapas + cuantiles calibrados",
		metricEn: "MAE 4.974 · RMSE 7.80 · MultiQuantile p10/p50/p90",
		metricEs: "MAE 4,974 · RMSE 7,80 · MultiQuantile p10/p50/p90",
		summaryEn:
			"Predicts playing probability, expected minutes, raw PIR, and covariance-aware +20% win bonus separately (plus a unified MultiQuantile head for p10/p50/p90 bands and the ACB 3+ non-EU rule).",
		summaryEs:
			"Estima por separado probabilidad de jugar, minutos previstos, valoración bruta y bonus +20 % con covarianza (más un cabezal MultiQuantile p10/p50/p90 y la regla ACB de 3+ extracomunitarios).",
	},
	{
		id: "solver",
		num: "04",
		shortEn: "Exact ILP",
		shortEs: "Optimizador ILP",
		titleEn: "Exact Legal Roster & Adaptive Bróker",
		titleEs: "Alineación exacta y Bróker adaptativo",
		metricEn: "2-4-4 · ≥4 cupos · ≤2 extras · ≤4 swaps · < 1 s",
		metricEs: "2-4-4 · ≥4 cupos · ≤2 extras · ≤4 cambios · < 1 s",
		summaryEn:
			"Tests millions of legal 10-man combinations in under a second to maximize expected points plus Jensen-exact Bróker growth, with horizon decay to zero on Round 34.",
		summaryEs:
			"Evalúa millones de plantillas legales en menos de un segundo para maximizar puntos esperados más subida de Bróker (cuadratura de Jensen), con decaimiento a cero en la J34.",
	},
	{
		id: "ops",
		num: "05",
		shortEn: "Weekly Loop",
		shortEs: "Cada jornada",
		titleEn: "Live Weekly Evaluation (J14–J34)",
		titleEs: "Seguimiento semanal en vivo (J14–J34)",
		metricEn: "Hash-sealed picks before lock · J14→J34",
		metricEs: "Cambios sellados con hash antes del cierre · J14→J34",
		summaryEn:
			"Refreshes Friday medical reports, updates player prices and box scores each Monday, seals the four weekly transfers before tip-off, and tracks performance live through Round 34.",
		summaryEs:
			"Actualiza cada viernes los partes médicos, cada lunes precios y actas reales, sella los cuatro cambios antes del salto inicial y mide resultados en vivo hasta la Jornada 34.",
	},
];

export default function PipelineCourtDiagram({
	lang = "en",
}: PipelineCourtDiagramProps) {
	const es = lang === "es";
	const baseId = useId();
	const [activeId, setActiveId] = useState<string>("catboost");
	const activeIndex = Math.max(
		0,
		STAGES.findIndex((s) => s.id === activeId),
	);
	const stage = STAGES[activeIndex] ?? STAGES[2];

	const move = (delta: number) => {
		const next = (activeIndex + delta + STAGES.length) % STAGES.length;
		setActiveId(STAGES[next]!.id);
	};

	const nodeX = [24, 148, 272, 412, 536];
	const nodeW = [104, 104, 120, 104, 100];

	return (
		<figure className="not-prose my-10 border-y border-border/60 py-7">
			<div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
				<span className="font-sans text-sm font-medium text-foreground">
					{es
						? "Arquitectura de extremo a extremo · Del cierre de mercado al quinteto legal"
						: "End-to-end architecture · From pre-lock data to an exact legal roster"}
				</span>
				<span className="font-sans text-[11px] text-muted-foreground">
					{es
						? "Pulsa cualquier bloque para inspeccionar"
						: "Select any stage to inspect"}
				</span>
			</div>

			{/* Interactive Architectural Flow SVG */}
			<div
				role="tablist"
				aria-label={
					es
						? "Etapas del sistema SuperManager"
						: "SuperManager pipeline stages"
				}
				className="overflow-x-auto pb-2"
			>
				<svg viewBox="0 0 660 158" className="w-full h-auto block">
					{/* Temporal lock firewall dashed line */}
					<line
						x1="138"
						y1="10"
						x2="138"
						y2="148"
						stroke="var(--sm-orange)"
						strokeWidth="1"
						strokeDasharray="3 3"
						opacity="0.65"
					/>
					<text
						x="138"
						y="144"
						textAnchor="middle"
						fill="var(--sm-orange)"
						fontSize="9"
						fontFamily="var(--font-sans)"
					>
						t &lt; lock
					</text>

					{/* Connecting flow arrows */}
					{[0, 1, 2, 3].map((i) => {
						const x1 = nodeX[i]! + nodeW[i]!;
						const x2 = nodeX[i + 1]!;
						return (
							<g key={i}>
								<line
									x1={x1}
									y1="62"
									x2={x2 - 5}
									y2="62"
									stroke="var(--border)"
									strokeWidth="1.5"
								/>
								<polygon
									points={`${x2 - 6},58 ${x2},62 ${x2 - 6},66`}
									fill="var(--muted-foreground)"
								/>
							</g>
						);
					})}

					{/* Sub-head mini DAG under CatBoost stage */}
					<text
						x="332"
						y="114"
						textAnchor="middle"
						fill="var(--muted-foreground)"
						fontSize="9"
						fontFamily="var(--font-sans)"
					>
						P(play) → min → V, V⁺
					</text>
					<line
						x1="332"
						y1="90"
						x2="332"
						y2="102"
						stroke="var(--border)"
						strokeWidth="1"
					/>

					{/* Constraint funnel summary under ILP stage */}
					<text
						x="464"
						y="114"
						textAnchor="middle"
						fill="var(--muted-foreground)"
						fontSize="9"
						fontFamily="var(--font-sans)"
					>
						2/4/4 · ≥4c · ≤2e · ≤4↔
					</text>
					<line
						x1="464"
						y1="90"
						x2="464"
						y2="102"
						stroke="var(--border)"
						strokeWidth="1"
					/>

					{/* Stage nodes */}
					{STAGES.map((item, idx) => {
						const isActive = item.id === activeId;
						const x = nodeX[idx]!;
						const w = nodeW[idx]!;
						return (
							<g
								key={item.id}
								role="tab"
								id={`${baseId}-tab-${item.id}`}
								aria-selected={isActive}
								aria-controls={`${baseId}-panel`}
								tabIndex={isActive ? 0 : -1}
								className="cursor-pointer focus:outline-none"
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
							>
								<rect
									x={x}
									y="34"
									width={w}
									height="56"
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
									y="52"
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
									y="72"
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

			{/* Borderless Editorial Detail Panel */}
			<div
				id={`${baseId}-panel`}
				role="tabpanel"
				aria-labelledby={`${baseId}-tab-${stage.id}`}
				className="mt-4 pt-5 border-t border-border/50 space-y-4"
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
	);
}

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
	whyNotLlmEn: string;
	whyNotLlmEs: string;
	trapEn: string;
	trapEs: string;
}

const STAGES: StageInfo[] = [
	{
		id: "ingest",
		num: "01",
		shortEn: "As-Of Lock Gate",
		shortEs: "Cierre temporal",
		titleEn: "Multi-Competition Data & Temporal Firewall",
		titleEs: "Ingesta multicompetición y barrera temporal",
		metricEn: "3,175 ACB games · 1,747 Euro boxes · 87,749 rows",
		metricEs: "3.175 partidos ACB · 1.747 actas Euro · 87.749 filas",
		summaryEn:
			"Pulls official ACB match sheets, SuperManager prices/cupos/fixtures, and EuroLeague, EuroCup, and BCL workload boxes into SQLite with source hashes, strictly frozen before Saturday lock.",
		summaryEs:
			"Recopila actas oficiales ACB, precios/cupos/calendario del SuperManager y carga europea (Euroliga, EuroCup, BCL) en SQLite con hashes de origen, congelando todo antes del cierre del sábado.",
		whyNotLlmEn:
			"An LLM has stale training weights and no live market prices, lock timestamps, or Thursday-night EuroLeague minutes.",
		whyNotLlmEs:
			"Un LLM tiene información previa desactualizada y desconoce los precios vivos, las horas de cierre y los minutos del jueves en Euroliga.",
		trapEn:
			"Historical playerPrice is a closing price, price = 0 means missing (not free), and bonusVictory is already the full adjusted score: never add +20% twice.",
		trapEs:
			"El playerPrice histórico es de cierre, precio = 0 significa dato ausente (no gratis) y bonusVictory ya es la puntuación final ajustada: nunca se suma otro +20 %.",
	},
	{
		id: "features",
		num: "02",
		shortEn: "Causal Features",
		shortEs: "Variables causales",
		titleEn: "Leak-Free Feature Builder",
		titleEs: "Ingeniería causal sin fugas de futuro",
		metricEn:
			"87 core features (up to 108 in challengers) · exact as-of rebuilds",
		metricEs:
			"87 variables base (hasta 108 en challengers) · reconstrucción al cierre",
		summaryEn:
			"Computes shrunk last-10 raw valoración rates (30-min, 0.4 val/min prior), 3/7/14-day combined ACB+Europe workload, rest days, 20-game coach rotation depth, home/away splits, Elo, and teammate-absence minutes.",
		summaryEs:
			"Calcula tasas suavizadas de valoración bruta (últimas 10 apariciones, prior de 30 min y 0,4 val/min), carga ACB+Europa a 3/7/14 días, descanso, rotación del entrenador (20 partidos), splits casa/fuera, Elo y minutos vacantes.",
		whyNotLlmEn:
			"Asking a chatbot how tired a guard is produces confident prose instead of calibrated 3-, 7-, and 14-day minute totals.",
		whyNotLlmEs:
			"Preguntar a un chatbot qué tan cansado llega un base genera narrativa convincente en vez de minutos calibrados a 3, 7 y 14 días.",
		trapEn:
			"Missing European coverage is not zero workload, and an observed DNP is not an injury diagnosis. Every feature separates unknown from healthy.",
		trapEs:
			"Que falte un acta europea no equivale a carga cero, y un DNP observado no es un parte médico. Cada variable distingue dato desconocido de jugador sano.",
	},
	{
		id: "catboost",
		num: "03",
		shortEn: "4-Stage CatBoost",
		shortEs: "CatBoost 4 etapas",
		titleEn: "Staged Probabilistic Forecasting",
		titleEs: "Predicción probabilística en cuatro etapas",
		metricEn: "P(play) → min → V → V⁺ · MAE 5.87 · CRPS 4.17",
		metricEs: "P(jugar) → min → V → V⁺ · MAE 5,87 · CRPS 4,17",
		summaryEn:
			"Splits the noisy SuperManager target into four CatBoost heads (playing probability, conditional minutes capped at 200 team min without upward rescaling, raw valoración V, and positive-only V⁺), then blends with team win probability P(win).",
		summaryEs:
			"Divide el objetivo en cuatro submodelos CatBoost (probabilidad de jugar, minutos condicionales con tope de 200 min por equipo sin inflado al alza, valoración bruta V y positiva V⁺), combinados con P(victoria).",
		whyNotLlmEn:
			"LLMs cannot output calibrated tabular regressions over zero-inflated distributions with an asymmetric +20% victory kink.",
		whyNotLlmEs:
			"Los LLM fallan en regresión tabular calibrada sobre distribuciones plagadas de ceros con un quiebro asimétrico del +20 % por victoria.",
		trapEn:
			"The legacy baseline dropped DNPs from training, making injured or benched players look safe. Including DNP zero-mass drove the biggest jump in replay.",
		trapEs:
			"El modelo base heredado excluía los DNP del entrenamiento, haciendo que bajas o suplentes parecieran apuestas seguras. Incluir los ceros impulsó el mayor salto.",
	},
	{
		id: "solver",
		num: "04",
		shortEn: "Exact ILP",
		shortEs: "ILP exacto",
		titleEn: "PuLP / CBC Integer Linear Roster Solver",
		titleEs: "Optimizador lineal entero (PuLP / CBC)",
		metricEn: "0.0 solver regret · 272 active players · < 1 s",
		metricEs: "0,0 pérdida de optimización · 272 jugadores · < 1 s",
		summaryEn:
			"Solves an exact Integer Linear Program over all 272 active players: enforces 2/4/4 positions, ≥4 cupos, ≤2 extras, current cash + holdings, verified Bróker prices, and ≤4 weekly swaps.",
		summaryEs:
			"Resuelve un programa lineal entero exacto sobre los 272 jugadores activos: impone 2/4/4 posiciones, ≥4 cupos, ≤2 extras, caja y plantilla actual, precios de Bróker verificados y ≤4 cambios.",
		whyNotLlmEn:
			"Ask an LLM for 10 players under €9.1M with ≥4 cupos, ≤2 extras, and ≤4 swaps and it routinely hallucinates an illegal lineup.",
		whyNotLlmEs:
			"Pide a un LLM 10 jugadores bajo 9,1 M€ con ≥4 cupos, ≤2 extras y ≤4 cambios y con frecuencia devolverá una plantilla ilegal.",
		trapEn:
			"Solver regret was 0.0 in every round: every missed point came from forecasting and pre-lock information gaps, never from sub-optimal lineup picking.",
		trapEs:
			"La pérdida de optimización fue 0,0 en cada jornada: cada punto perdido vino de la predicción o de información previa, nunca del optimizador.",
	},
	{
		id: "ops",
		num: "05",
		shortEn: "Weekly Bot",
		shortEs: "Bot semanal",
		titleEn: "Shadow-First Weekly Automation",
		titleEs: "Automatización semanal en modo sombra",
		metricEn: "Friday & pre-lock timers · state hashes · receipt audit",
		metricEs: "Viernes y pre-cierre · hashes de estado · auditoría de recibos",
		summaryEn:
			"Runs each stage in isolated subprocesses on a quiet home server with a SQLite job queue, Friday news refresh, pre-lock freeze, and read-only receipt reconciliation.",
		summaryEs:
			"Ejecuta cada etapa en subprocesos aislados en un servidor doméstico con cola en SQLite, repaso de bajas el viernes, congelado antes del cierre y reconciliación de recibos.",
		whyNotLlmEn:
			"Live roster edits need deterministic allowlists, state hashes, and idempotency keys, never free-form agent tool calls.",
		whyNotLlmEs:
			"Los cambios reales exigen listas blancas deterministas, hashes de estado y claves de idempotencia, nunca llamadas libres de un agente.",
		trapEn:
			"A network timeout after submitting a transfer means 'unknown', not 'failed'. Always re-fetch official roster and cash before retrying.",
		trapEs:
			"Un timeout tras enviar un cambio significa 'desconocido', no 'fallido'. Siempre hay que releer la plantilla y la caja oficiales antes de reintentar.",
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
				<span className="font-mono text-[11px] text-muted-foreground">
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
				<svg
					viewBox="0 0 660 158"
					className="w-full min-w-[540px] h-auto block"
				>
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
						fontFamily="var(--font-mono)"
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
						fontFamily="var(--font-mono)"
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
						fontFamily="var(--font-mono)"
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
									fontFamily="var(--font-mono)"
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
					<span className="font-mono text-xs text-[var(--sm-orange)] tabular-nums">
						{es ? stage.metricEs : stage.metricEn}
					</span>
				</div>

				<p className="font-sans text-sm text-foreground/85 leading-relaxed m-0">
					{es ? stage.summaryEs : stage.summaryEn}
				</p>

				<div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
					<div>
						<div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
							{es
								? "Por qué un LLM solo falla aquí"
								: "Why an LLM alone breaks here"}
						</div>
						<p className="font-sans text-xs text-muted-foreground leading-relaxed m-0">
							{es ? stage.whyNotLlmEs : stage.whyNotLlmEn}
						</p>
					</div>
					<div className="md:border-l md:border-border/50 md:pl-5">
						<div className="font-mono text-[10px] uppercase tracking-wider text-[var(--sm-orange)] mb-1">
							{es ? "Trampa real detectada" : "Real trap caught"}
						</div>
						<p className="font-sans text-xs text-muted-foreground leading-relaxed m-0">
							{es ? stage.trapEs : stage.trapEn}
						</p>
					</div>
				</div>
			</div>
		</figure>
	);
}

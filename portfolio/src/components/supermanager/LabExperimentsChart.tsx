import { useState } from "react";

interface LabExperimentsChartProps {
	lang?: "en" | "es";
}

type TabId = "scorecard" | "ceiling";

interface ExperimentItem {
	titleEn: string;
	titleEs: string;
	impactEn: string;
	impactEs: string;
	whyEn: string;
	whyEs: string;
	status: "promoted" | "queue" | "rejected";
}

const EXPERIMENTS: ExperimentItem[] = [
	{
		titleEn: "10 foreign-league baseline",
		titleEs: "Baseline de 10 ligas extranjeras",
		impactEn: "Newcomer MAE 4.891 → 4.832",
		impactEs: "MAE debutantes 4,891 → 4,832",
		whyEn:
			"Translates NBA/EuroLeague/Europe stats so the AI nails Round 1 imports (Top 5.0% in J1).",
		whyEs:
			"Traduce NBA, Euroliga y ligas europeas para clavar fichajes desde la J1 (Top 5,0 % en J1).",
		status: "promoted",
	},
	{
		titleEn: "Acute 72h heavy minutes (>24 min)",
		titleEs: "Minutada aguda en 72 h (>24 min)",
		impactEn: "Global MAE 5.020 → 4.990",
		impactEs: "MAE global 5,020 → 4,990",
		whyEn:
			"Playing 31 min on Thursday in Europe weighs on Sunday legs and shooting efficiency.",
		whyEs:
			"Jugar 31 min el jueves en Europa pesa en las piernas y el porcentaje de tiro el domingo.",
		status: "promoted",
	},
	{
		titleEn: "Market-adaptive Bróker (90% cap)",
		titleEs: "Bróker adaptativo al 90 % del techo",
		impactEn: "+60.0 pts (2,060 → 2,120)",
		impactEs: "+60,0 pts (2.060 → 2.120)",
		whyEn:
			"Stops hoarding €9.76M cash once you can already afford elite rosters; converts budget into points.",
		whyEs:
			"Deja de acaparar 9,76 M€ cuando ya puedes fichar estrellas y gasta esa caja en puntos.",
		status: "promoted",
	},
	{
		titleEn: "Asymmetric p10 / p90 ceiling",
		titleEs: "Suelo p10 vs. techo p90",
		impactEn: "+25.0 pts in v1 (2,201.4)",
		impactEs: "+25,0 pts en v1 (2.201,4)",
		whyEn:
			"Rewards explosive 15-mean players with a 30-point ceiling over flat 12–19 scorers.",
		whyEs:
			"Premia al jugador de media 15 con techo 30 frente al plano que nunca pasa de 19.",
		status: "queue",
	},
	{
		titleEn: "Coach profiling & coaching changes",
		titleEs: "Perfilado del entrenador y relevos",
		impactEn: "Live test J14→J34",
		impactEs: "A prueba J14→J34",
		whyEn:
			"Separates coaches who rest starters after Europe from those who ride them 30+ min.",
		whyEs:
			"Distingue técnicos que rotan tras Europa de los que exprimen titulares, y detecta cambios de técnico.",
		status: "queue",
	},
	{
		titleEn: "Opponent injury-vacated DvP",
		titleEs: "Bajas del rival en tu misma posición",
		impactEn: "Live test J14→J34",
		impactEs: "A prueba J14→J34",
		whyEn:
			"If the opponent's starting center is out, your big man gets an easier matchup inside.",
		whyEs:
			"Si se lesiona el pívot titular rival, tu pívot tiene mucho más espacio en la pintura.",
		status: "queue",
	},
	{
		titleEn: "Generic 10-game DvP & pace",
		titleEs: "DvP genérico y ritmo (10 part.)",
		impactEn: "Worse MAE (noise)",
		impactEs: "Empeoró el MAE (ruido)",
		whyEn:
			"Too noisy over 10 games; diluted stronger personal rate and minutes signals.",
		whyEs: "Demasiado volátil en 10 partidos; metió más ruido que señal real.",
		status: "rejected",
	},
	{
		titleEn: "J+1 lookahead in the optimizer",
		titleEs: "Mirar J+1 en el optimizador",
		impactEn: "-65 to -80 pts",
		impactEs: "-65 a -80 pts",
		whyEn:
			"With 4 weekly transfers, sacrificing today's points for next week's schedule loses ground.",
		whyEs:
			"Con 4 cambios cada semana ya sobra agilidad; sacrificar puntos hoy por la siguiente jornada resta.",
		status: "rejected",
	},
	{
		titleEn: "Hard anti-DNP filter (<80% play)",
		titleEs: "Filtro duro anti-ceros (<80 %)",
		impactEn: "~ -150 pts",
		impactEs: "~ -150 pts",
		whyEn:
			"Cuts a few zeros, but bans high-ceiling EuroLeague stars and returning starters.",
		whyEs:
			"Recorta algunos ceros, pero prohíbe fichar estrellas de Euroliga y regresos con mucho techo.",
		status: "rejected",
	},
];

export default function LabExperimentsChart({
	lang = "en",
}: LabExperimentsChartProps) {
	const es = lang === "es";
	const [tab, setTab] = useState<TabId>("scorecard");

	const groups: {
		id: ExperimentItem["status"];
		titleEn: string;
		titleEs: string;
		badgeClass: string;
		dotClass: string;
	}[] = [
		{
			id: "promoted",
			titleEn: "Shipped in CatBoost v2",
			titleEs: "Entró en CatBoost v2",
			badgeClass:
				"bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
			dotClass: "bg-emerald-500",
		},
		{
			id: "queue",
			titleEn: "Promising · Prospective test (J14→J34)",
			titleEs: "Prometedor · A prueba en vivo (J14→J34)",
			badgeClass:
				"bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
			dotClass: "bg-[var(--sm-orange)]",
		},
		{
			id: "rejected",
			titleEn: "Tested & discarded",
			titleEs: "Probado y descartado",
			badgeClass:
				"bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30",
			dotClass: "bg-rose-500",
		},
	];

	// Scale [0, 35] -> [0%, 100%] for the p10 / p50 / p90 visual
	const scale = (v: number) => `${((v / 35) * 100).toFixed(1)}%`;

	return (
		<figure className="not-prose my-10 border-y border-border/60 py-7">
			<div className="flex flex-wrap items-baseline justify-between gap-4 mb-5">
				<div>
					<div className="font-sans text-sm font-medium text-foreground">
						{es
							? "Cuaderno de laboratorio: qué funcionó, qué descarté y cómo funciona el techo p10/p90"
							: "Lab notebook: what worked, what failed, and how the p10/p90 ceiling works"}
					</div>
					<div className="font-mono text-[11px] text-muted-foreground mt-0.5">
						{es
							? "Todas las pruebas evaluadas sin fugas de futuro (< 1 jul 2026)"
							: "Every ablation tested chronologically with zero future leakage (< Jul 1, 2026)"}
					</div>
				</div>

				<div
					role="tablist"
					aria-label={es ? "Vistas del laboratorio" : "Lab views"}
					className="flex items-center gap-4 border-b border-border/50"
				>
					{(
						[
							["scorecard", es ? "Resultados de pruebas" : "Lab scorecard"],
							[
								"ceiling",
								es ? "Suelo p10 vs. techo p90" : "Floor p10 vs. ceiling p90",
							],
						] as const
					).map(([id, label]) => {
						const active = tab === id;
						return (
							<button
								key={id}
								type="button"
								role="tab"
								aria-selected={active}
								onClick={() => setTab(id)}
								className={`pb-2 min-h-[36px] font-mono text-[11px] font-medium transition-colors cursor-pointer border-b-2 -mb-px ${
									active
										? "border-[var(--sm-orange)] text-foreground font-semibold"
										: "border-transparent text-muted-foreground hover:text-foreground"
								}`}
							>
								{label}
							</button>
						);
					})}
				</div>
			</div>

			{tab === "scorecard" ? (
				<div className="grid grid-cols-1 md:grid-cols-3 gap-4">
					{groups.map((g) => (
						<div
							key={g.id}
							className="rounded-lg border border-border/50 bg-muted/15 p-3.5 space-y-3"
						>
							<div className="flex items-center gap-2 pb-2 border-b border-border/40">
								<span className={`w-2 h-2 rounded-full ${g.dotClass}`} />
								<span className="font-sans text-xs font-semibold text-foreground">
									{es ? g.titleEs : g.titleEn}
								</span>
							</div>
							<div className="space-y-3">
								{EXPERIMENTS.filter((e) => e.status === g.id).map((item) => (
									<div key={item.titleEn} className="space-y-1">
										<div className="flex flex-wrap items-baseline justify-between gap-1.5">
											<span className="font-sans text-xs font-medium text-foreground">
												{es ? item.titleEs : item.titleEn}
											</span>
											<span
												className={`font-mono text-[10px] px-1.5 py-0.5 rounded border tabular-nums ${g.badgeClass}`}
											>
												{es ? item.impactEs : item.impactEn}
											</span>
										</div>
										<p className="font-sans text-[11.5px] text-muted-foreground leading-snug">
											{es ? item.whyEs : item.whyEn}
										</p>
									</div>
								))}
							</div>
						</div>
					))}
				</div>
			) : (
				<div className="space-y-6">
					<div className="rounded-lg border border-border/50 bg-muted/15 p-4 sm:p-5 space-y-5">
						<div className="font-sans text-xs sm:text-sm text-foreground/90 leading-relaxed">
							{es
								? "Dos jugadores con exactamente la misma media esperada (15 pts) no valen lo mismo en el SuperManager. El optimizador tradicional solo ve el punto medio; añadir los percentiles p10 (mal día) y p90 (día bueno) le deja distinguir entre un jugador plano y uno con techo de 30."
								: "Two players with the exact same 15-point average are not worth the same in SuperManager. A standard optimizer only sees the average; adding p10 (bad day) and p90 (great day) lets it tell a flat scorer apart from a 30-point ceiling threat."}
						</div>

						{/* Player A: Flat */}
						<div className="space-y-2">
							<div className="flex flex-wrap items-baseline justify-between gap-2">
								<span className="font-sans text-xs font-semibold text-foreground">
									{es
										? "Jugador A · Perfil plano (predecible)"
										: "Player A · Flat profile (steady)"}
								</span>
								<span className="font-mono text-[11px] text-muted-foreground tabular-nums">
									{es
										? "Suelo p10 = 12 · Media = 15 · Techo p90 = 19"
										: "Floor p10 = 12 · Mean = 15 · Ceiling p90 = 19"}
								</span>
							</div>
							<div className="relative h-8 flex items-center">
								<div className="w-full h-1.5 rounded-full bg-muted/60" />
								<div
									className="absolute h-3 rounded-full bg-muted-foreground/45"
									style={{ left: scale(12), width: scale(19 - 12) }}
								/>
								<div
									className="absolute w-3.5 h-3.5 rounded-full bg-foreground border-2 border-background -translate-x-1/2"
									style={{ left: scale(15) }}
									title="Mean 15"
								/>
							</div>
						</div>

						{/* Player B: Asymmetric Ceiling */}
						<div className="space-y-2">
							<div className="flex flex-wrap items-baseline justify-between gap-2">
								<span className="font-sans text-xs font-semibold text-[var(--sm-orange)]">
									{es
										? "Jugador B · Techo asimétrico (ganador de jornadas)"
										: "Player B · Asymmetric ceiling (week-winner)"}
								</span>
								<span className="font-mono text-[11px] text-foreground tabular-nums">
									{es
										? "Suelo p10 = 10 · Media = 15 · Techo p90 = 30"
										: "Floor p10 = 10 · Mean = 15 · Ceiling p90 = 30"}
								</span>
							</div>
							<div className="relative h-8 flex items-center">
								<div className="w-full h-1.5 rounded-full bg-muted/60" />
								<div
									className="absolute h-3 rounded-full bg-[var(--sm-orange)]/40"
									style={{ left: scale(10), width: scale(30 - 10) }}
								/>
								<div
									className="absolute h-3 rounded-r-full bg-[var(--sm-orange)]/85"
									style={{ left: scale(15), width: scale(30 - 15) }}
								/>
								<div
									className="absolute w-3.5 h-3.5 rounded-full bg-[var(--sm-orange)] border-2 border-background -translate-x-1/2"
									style={{ left: scale(15) }}
									title="Mean 15"
								/>
								<span
									className="absolute -top-3 -translate-x-1/2 font-mono text-[10px] font-semibold text-[var(--sm-orange)] whitespace-nowrap"
									style={{ left: scale(22.5) }}
								>
									{es ? "+15 pts de techo extra" : "+15 pts upside tail"}
								</span>
							</div>
						</div>

						{/* Axis ticks */}
						<div className="relative h-4 border-t border-border/40 pt-1 font-mono text-[10px] text-muted-foreground tabular-nums">
							{[0, 5, 10, 15, 20, 25, 30, 35].map((tick) => (
								<span
									key={tick}
									className="absolute -translate-x-1/2"
									style={{ left: scale(tick) }}
								>
									{tick}
								</span>
							))}
						</div>

						<div className="rounded-md bg-background/70 border border-border/50 px-3.5 py-2.5 font-sans text-xs text-foreground/85 leading-relaxed">
							{es
								? "Por qué funciona: con 4 cambios por semana tienes una red de seguridad. Si el Jugador B firma un 10, lo vendes el lunes; si explota con un 30 (+20 % por victoria = 36), te dispara en la clasificación y sube su Bróker al máximo (+15 %). En pruebas sobre CatBoost v1, premiar (p90 − p50) subió el marcador hasta 2.201,4 pts (~Top 9 %)."
								: "Why it works: four weekly transfers act like a safety net. If Player B drops a 10, you sell him Monday; if he erupts for 30 (+20% win bonus = 36), he vaults you up the standings and hits the +15% Bróker cap. Rewarding (p90 − p50) on CatBoost v1 lifted its score to 2,201.4 pts (~Top 9%)."}
						</div>
					</div>
				</div>
			)}

			<figcaption className="mt-4 pt-3 border-t border-border/40 font-mono text-[11px] text-muted-foreground leading-relaxed">
				{es
					? "Regla del proyecto: solo entran en producción los cambios que reducen el error fuera de muestra (MAE) antes de ver los resultados. Lo prometedor queda registrado para validarlo en directo entre J14 y J34."
					: "Project rule: only changes that lower out-of-sample prediction error (MAE) ship immediately. Promising ideas are logged for live prospective validation across Rounds 14–34."}
			</figcaption>
		</figure>
	);
}

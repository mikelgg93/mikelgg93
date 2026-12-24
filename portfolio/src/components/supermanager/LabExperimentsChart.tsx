interface LabExperimentsChartProps {
	lang?: "en" | "es";
}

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
		impactEn: "Combined MAE 5.020 → 4.990",
		impactEs: "MAE combinado 5,020 → 4,990",
		whyEn:
			"Together with foreign priors, cuts global error below 5.0 by catching heavy Thursday EuroLeague legs.",
		whyEs:
			"Junto al prior extranjero, baja el error global de 5,0 al detectar piernas pesadas tras Euroliga.",
		status: "promoted",
	},
	{
		titleEn: "Market-adaptive Bróker (ILP policy)",
		titleEs: "Bróker adaptativo (política ILP)",
		impactEn: "+60.0 pts (J1–J13 replay)",
		impactEs: "+60,0 pts (replay J1–J13)",
		whyEn:
			"Optimizer rule (tuned on J1–J13): stops hoarding €9.76M cash once elite squads are affordable.",
		whyEs:
			"Regla del optimizador (ajustada en J1–J13): deja de acaparar 9,76 M€ y gasta en puntos.",
		status: "promoted",
	},
	{
		titleEn: "Asymmetric p10 / p90 ceiling",
		titleEs: "Suelo p10 vs. techo p90",
		impactEn: "+25.0 pts in v1 (2,201.4)",
		impactEs: "+25,0 pts en v1 (2.201,4)",
		whyEn:
			"Rewards explosive p50 = 15 players with a 30-point ceiling over flat 12–19 scorers.",
		whyEs:
			"Premia al jugador de mediana p50 = 15 con techo 30 frente al plano que nunca pasa de 19.",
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

	return (
		<figure className="not-prose my-10 border-y border-border/60 py-7">
			<div className="mb-5">
				<div className="font-sans text-sm font-medium text-foreground">
					{es
						? "Cuaderno de laboratorio: qué entró en el modelo, qué quedó en cola y qué descarté"
						: "Lab scorecard: what shipped, what is queued for live testing, and what failed"}
				</div>
				<div className="font-mono text-[11px] text-muted-foreground mt-0.5">
					{es
						? "Pruebas del predictor congeladas < 1 jul 2026 (medidas por MAE) + políticas del optimizador en J1–J13 (medidas por puntos)"
						: "Forecaster ablations frozen < Jul 1, 2026 (judged by MAE) + ILP optimizer policies on J1–J13 (judged by points)"}
				</div>
			</div>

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

			<figcaption className="mt-4 pt-3 border-t border-border/40 font-mono text-[11px] text-muted-foreground leading-relaxed">
				{es
					? "Separación estricta: las variables del predictor (ligas extranjeras, fatiga 72 h) se validan por error MAE sin ver 2026–27; las políticas del optimizador (Bróker adaptativo, J+1, filtro DNP) se evalúan en replay J1–J13. Lo prometedor queda en cola para validación en vivo J14→J34."
					: "Strict separation: forecaster features (foreign leagues, 72h fatigue) are gated by out-of-sample MAE pre-July 2026; ILP optimizer policies (adaptive Bróker, J+1, anti-DNP) are evaluated on J1–J13 replay. Promising ideas are queued for live J14→J34 validation."}
			</figcaption>
		</figure>
	);
}

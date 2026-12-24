import { useState } from "react";

interface LeaderboardPercentileExplorerProps {
	lang?: "en" | "es";
}

type FieldMode = "all" | "scoring";

const OFFICIAL_TOTAL = 98_293;
const OFFICIAL_SCORING = 94_050;

export default function LeaderboardPercentileExplorer({
	lang = "en",
}: LeaderboardPercentileExplorerProps) {
	const es = lang === "es";
	const [fieldMode, setFieldMode] = useState<FieldMode>("all");

	const locale = es ? "es-ES" : "en-US";
	const fieldSize = fieldMode === "all" ? OFFICIAL_TOTAL : OFFICIAL_SCORING;
	const myRank = 11_810;
	const myPct = (myRank / fieldSize) * 100;

	const oracleMarks = [
		{
			label: es
				? "IA principal · Menor error (J1–J13)"
				: "Main AI · Lowest error (J1–J13)",
			pct: 59.3,
			pts: es ? "2.120,0" : "2,120.0",
			tone: "bg-[var(--sm-orange)]",
		},
		{
			label: es
				? "Mi equipo · EsoEsAntideportiva"
				: "My team · EsoEsAntideportiva",
			pct: 60.3,
			pts: es ? "2.157,0" : "2,157.0",
			tone: "bg-foreground",
		},
		{
			label: es ? "IA solo ACB · Top 10,2 %" : "ACB-only AI · Top 10.2%",
			pct: 60.8,
			pts: es ? "2.176,4" : "2,176.4",
			tone: "bg-sky-500",
		},
		{
			label: es
				? "Mejor equipo #1 · Baskonia_Ron"
				: "Best team #1 · Baskonia_Ron",
			pct: 71.5,
			pts: es ? "2.559,8" : "2,559.8",
			tone: "bg-muted-foreground",
		},
	];

	const cutoffs = [
		{ label: "#1", pts: 2559.8 },
		{ label: "Top 1%", pts: 2345.2 },
		{ label: "Top 5%", pts: 2244.6 },
		{ label: "Top 10%", pts: fieldMode === "all" ? 2178.2 : 2182.8 },
		{ label: "Top 25%", pts: fieldMode === "all" ? 2037.0 : 2046.5 },
		{
			label: es ? "Mediana 50%" : "Median 50%",
			pts: fieldMode === "all" ? 1805.8 : 1827.0,
		},
	];

	return (
		<figure className="not-prose my-10 border-y border-border/60 py-7 space-y-7">
			{/* Hero Big Stat + Official Field Toggle (All vs Scoring >0 pts) */}
			<div className="flex flex-wrap items-end justify-between gap-6">
				<div>
					<div className="font-sans text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
						{es
							? "Clasificación oficial verificada en API · Tras J13 (Dic 2026)"
							: "API-Verified Classic Standing · Through Round 13 (Dec 2026)"}
					</div>
					<div className="flex items-baseline gap-4 flex-wrap">
						<span className="font-sans text-5xl sm:text-6xl font-semibold tracking-tight tabular-nums text-foreground leading-none">
							Top{" "}
							{myPct.toLocaleString(locale, {
								minimumFractionDigits: 1,
								maximumFractionDigits: 1,
							})}
							%
						</span>
						<span className="font-sans text-xs text-muted-foreground tabular-nums">
							#{myRank.toLocaleString(locale)} /{" "}
							{fieldSize.toLocaleString(locale)}{" "}
							{fieldMode === "all"
								? es
									? "equipos"
									: "teams"
								: es
									? "equipos con >0 pts"
									: "scoring teams"}{" "}
							· {es ? "84,3 % del líder #1" : "84.3% of #1 leader"}
						</span>
					</div>
				</div>

				<div
					role="tablist"
					aria-label={es ? "Censo del Clásico" : "Classic field census"}
					className="flex items-center gap-4 border-b border-border/50"
				>
					{(
						[
							["all", es ? "Todos (98.293)" : "All (98,293)"],
							["scoring", es ? "Con puntos (94.050)" : "Scoring (94,050)"],
						] as const
					).map(([id, label]) => {
						const active = fieldMode === id;
						return (
							<button
								key={id}
								type="button"
								role="tab"
								aria-selected={active}
								onClick={() => setFieldMode(id)}
								className={`pb-2 min-h-[36px] font-sans text-[11px] font-medium transition-colors cursor-pointer border-b-2 -mb-px ${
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

			{/* Official J12 Percentile Cutoffs Strip */}
			<div className="grid grid-cols-3 sm:grid-cols-6 gap-3 pt-1">
				{cutoffs.map((c) => (
					<div
						key={c.label}
						className="border-t border-border/50 pt-2 font-sans tabular-nums"
					>
						<div className="text-[10px] text-muted-foreground">{c.label}</div>
						<div className="text-xs font-semibold text-foreground mt-0.5">
							{c.pts.toLocaleString(locale, { minimumFractionDigits: 1 })}
						</div>
					</div>
				))}
			</div>

			{/* Zoomed 50–100% Oracle Track so close benchmarks never overlap */}
			<div className="space-y-3 pt-2">
				<div className="flex flex-wrap items-baseline justify-between gap-2">
					<span className="font-sans text-xs font-medium text-foreground">
						{es
							? "Captura del techo perfecto (oráculo legal continuo J1–J13 = 3.577,8 pts)"
							: "Share of perfect hindsight oracle (continuous legal J1–J13 = 3,577.8 pts)"}
					</span>
					<span className="font-sans text-[11px] text-muted-foreground">
						{es ? "Escala ampliada 50 % → 100 %" : "Zoomed scale 50% → 100%"}
					</span>
				</div>

				<div className="relative h-10 flex items-center">
					<div className="w-full h-1.5 rounded-full bg-muted/60" />
					<div
						className="absolute left-0 h-1.5 rounded-full bg-[var(--sm-orange)]/75"
						style={{ width: `${((59.3 - 50) / 50) * 100}%` }}
					/>
					{oracleMarks.map((m, i) => {
						const pos = ((m.pct - 50) / 50) * 100;
						const yOffset =
							i === 0 ? "-translate-y-2" : i === 2 ? "translate-y-2" : "";
						return (
							<div
								key={m.label}
								className={`absolute -translate-x-1/2 flex flex-col items-center ${yOffset}`}
								style={{ left: `${pos}%` }}
								title={`${m.label}: ${m.pts} (${m.pct.toLocaleString(locale, { minimumFractionDigits: 1 })}%)`}
							>
								<span
									className={`w-3 h-3 rounded-full ring-2 ring-background ${m.tone}`}
								/>
							</div>
						);
					})}
					<div className="absolute right-0 top-1 bottom-1 w-0.5 bg-border" />
				</div>

				<div className="flex items-center justify-between font-sans text-[10px] text-muted-foreground tabular-nums -mt-1.5">
					<span>50%</span>
					<span>75%</span>
					<span>100%</span>
				</div>

				<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
					{oracleMarks.map((m) => (
						<div key={m.label} className="flex items-center gap-2">
							<span className={`w-2 h-2 rounded-full shrink-0 ${m.tone}`} />
							<span className="font-sans text-muted-foreground truncate">
								{m.label}
							</span>
							<span className="font-sans text-foreground font-semibold tabular-nums ml-auto">
								{m.pct.toLocaleString(locale, { minimumFractionDigits: 1 })}%
							</span>
						</div>
					))}
				</div>
			</div>

			{/* Clean Borderless Standings Table */}
			<div className="overflow-x-auto pt-2">
				<table className="w-full text-left border-collapse text-xs">
					<thead>
						<tr className="border-b border-border/60 font-sans text-[10px] uppercase tracking-wider text-muted-foreground">
							<th className="py-2 pr-4 font-medium">
								{es ? "Referencia" : "Benchmark"}
							</th>
							<th className="py-2 px-3 text-right font-medium">J1–J7</th>
							<th className="py-2 px-3 text-right font-medium">
								{es ? "J1–J13 (oficial)" : "J1–J13 (official)"}
							</th>
							<th className="py-2 pl-3 text-right font-medium">
								{es ? "Puesto J13" : "J13 Rank"}
							</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-border/40 font-sans tabular-nums">
						<tr>
							<td className="py-2.5 pr-4 font-sans font-medium text-foreground">
								Baskonia_Ron (#1)
							</td>
							<td className="py-2.5 px-3 text-right text-muted-foreground">
								{(1446.6).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 px-3 text-right text-foreground font-semibold">
								{(2559.8).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 pl-3 text-right text-foreground">#1</td>
						</tr>
						<tr>
							<td className="py-2.5 pr-4 font-sans font-medium text-sky-600 dark:text-sky-400">
								{es
									? "CatBoost solo ACB · Mayor puntuación (IA)"
									: "ACB-only CatBoost · Highest score (AI)"}
							</td>
							<td className="py-2.5 px-3 text-right text-muted-foreground">
								{(1234.4).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 px-3 text-right text-foreground font-semibold">
								{(2176.4).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 pl-3 text-right text-muted-foreground">
								{fieldMode === "all"
									? es
										? "~Top 10,2 %"
										: "~Top 10.2%"
									: es
										? "~Top 9,7 %"
										: "~Top 9.7%"}
							</td>
						</tr>
						<tr>
							<td className="py-2.5 pr-4 font-sans font-medium text-foreground">
								EsoEsAntideportiva ({es ? "mi equipo" : "my team"})
							</td>
							<td className="py-2.5 px-3 text-right text-muted-foreground">
								{(1235.8).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 px-3 text-right text-foreground font-semibold">
								{(2157.0).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 pl-3 text-right text-[var(--sm-orange)] font-semibold">
								#{myRank.toLocaleString(locale)} (Top{" "}
								{myPct.toLocaleString(locale, { minimumFractionDigits: 1 })}%)
							</td>
						</tr>
						<tr>
							<td className="py-2.5 pr-4 font-sans font-medium text-[var(--sm-orange)]">
								{es
									? "CatBoost completo · Menor error (IA principal)"
									: "Full CatBoost · Lowest error (Main AI)"}
							</td>
							<td className="py-2.5 px-3 text-right text-[var(--sm-orange)] font-semibold">
								{(1218.8).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 px-3 text-right text-[var(--sm-orange)] font-semibold">
								{(2120.0).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 pl-3 text-right text-muted-foreground">
								{fieldMode === "all"
									? es
										? "~Top 16,2 %"
										: "~Top 16.2%"
									: es
										? "~Top 15,2 %"
										: "~Top 15.2%"}
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</figure>
	);
}

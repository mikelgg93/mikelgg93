import { useState } from "react";

interface LeaderboardPercentileExplorerProps {
	lang?: "en" | "es";
}

type FieldMode = "all" | "scoring";

const OFFICIAL_TOTAL = 97_926;
const OFFICIAL_SCORING = 93_683;

export default function LeaderboardPercentileExplorer({
	lang = "en",
}: LeaderboardPercentileExplorerProps) {
	const es = lang === "es";
	const [fieldMode, setFieldMode] = useState<FieldMode>("all");

	const locale = es ? "es-ES" : "en-US";
	const fieldSize = fieldMode === "all" ? OFFICIAL_TOTAL : OFFICIAL_SCORING;
	const myRank = 11_145;
	const myPct = (myRank / fieldSize) * 100;

	const oracleMarks = [
		{
			label: es ? "CatBoost + Bróker (J1–J12)" : "CatBoost + Bróker (J1–J12)",
			pct: 60.7,
			pts: "2,005.2",
			tone: "bg-[var(--sm-orange)]",
		},
		{
			label: "EsoEsAntideportiva (J1–J12)",
			pct: 61.2,
			pts: "2,023.2",
			tone: "bg-foreground",
		},
		{
			label: "SHORTS INFINITS (#1, J1–J12)",
			pct: 71.3,
			pts: "2,357.6",
			tone: "bg-muted-foreground",
		},
	];

	const cutoffs = [
		{ label: "#1", pts: 2357.6 },
		{ label: "Top 1%", pts: 2190.4 },
		{ label: "Top 5%", pts: 2099.4 },
		{ label: "Top 10%", pts: fieldMode === "all" ? 2037.6 : 2042.0 },
		{ label: "Top 25%", pts: fieldMode === "all" ? 1902.6 : 1911.8 },
		{
			label: es ? "Mediana 50%" : "Median 50%",
			pts: fieldMode === "all" ? 1680.5 : 1702.2,
		},
	];

	return (
		<figure className="not-prose my-10 border-y border-border/60 py-7 space-y-7">
			{/* Hero Big Stat + Official Field Toggle (All vs Scoring >0 pts) */}
			<div className="flex flex-wrap items-end justify-between gap-6">
				<div>
					<div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
						{es
							? "Clasificación oficial verificada en API · Tras J12 (Dic 2026)"
							: "API-Verified Classic Standing · Through Round 12 (Dec 2026)"}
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
						<span className="font-mono text-xs text-muted-foreground tabular-nums">
							#{myRank.toLocaleString(locale)} /{" "}
							{fieldSize.toLocaleString(locale)}{" "}
							{fieldMode === "all"
								? es
									? "equipos"
									: "teams"
								: es
									? "equipos con >0 pts"
									: "scoring teams"}{" "}
							· {es ? "85,8 % del líder #1" : "85.8% of #1 leader"}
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
							["all", es ? "Todos (97.926)" : "All (97,926)"],
							["scoring", es ? "Con puntos (93.683)" : "Scoring (93,683)"],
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

			{/* Official J12 Percentile Cutoffs Strip */}
			<div className="grid grid-cols-3 sm:grid-cols-6 gap-3 pt-1">
				{cutoffs.map((c) => (
					<div
						key={c.label}
						className="border-t border-border/50 pt-2 font-mono tabular-nums"
					>
						<div className="text-[10px] text-muted-foreground">{c.label}</div>
						<div className="text-xs font-semibold text-foreground mt-0.5">
							{c.pts.toLocaleString(locale, { minimumFractionDigits: 1 })}
						</div>
					</div>
				))}
			</div>

			{/* Unified 0–100% Oracle Track (J1–J7) */}
			<div className="space-y-3 pt-2">
				<div className="flex flex-wrap items-baseline justify-between gap-2">
					<span className="font-sans text-xs font-medium text-foreground">
						{es
							? "Captura del techo perfecto (oráculo legal J1–J12 = 3.305,2 pts)"
							: "Share of perfect hindsight oracle (legal J1–J12 ceiling = 3,305.2 pts)"}
					</span>
					<span className="font-mono text-[11px] text-muted-foreground">
						0% → 100%
					</span>
				</div>

				<div className="relative h-8 flex items-center">
					<div className="w-full h-1.5 rounded-full bg-muted/60" />
					<div
						className="absolute left-0 h-1.5 rounded-full bg-[var(--sm-orange)]/75"
						style={{ width: "60.7%" }}
					/>
					{oracleMarks.map((m) => (
						<div
							key={m.label}
							className="absolute -translate-x-1/2 flex flex-col items-center"
							style={{ left: `${m.pct}%` }}
							title={`${m.label}: ${m.pts} (${m.pct}%)`}
						>
							<span
								className={`w-3 h-3 rounded-full ring-2 ring-background ${m.tone}`}
							/>
						</div>
					))}
					<div className="absolute right-0 top-1 bottom-1 w-0.5 bg-border" />
				</div>

				<div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
					{oracleMarks.map((m) => (
						<div key={m.label} className="flex items-center gap-2">
							<span className={`w-2 h-2 rounded-full shrink-0 ${m.tone}`} />
							<span className="font-sans text-muted-foreground truncate">
								{m.label}
							</span>
							<span className="font-mono text-foreground font-semibold tabular-nums ml-auto">
								{m.pct.toFixed(1)}%
							</span>
						</div>
					))}
				</div>
			</div>

			{/* Clean Borderless Standings Table */}
			<div className="overflow-x-auto pt-2">
				<table className="w-full text-left border-collapse text-xs">
					<thead>
						<tr className="border-b border-border/60 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
							<th className="py-2 pr-4 font-medium">
								{es ? "Referencia" : "Benchmark"}
							</th>
							<th className="py-2 px-3 text-right font-medium">J1–J7</th>
							<th className="py-2 px-3 text-right font-medium">
								{es ? "J1–J12 (oficial)" : "J1–J12 (official)"}
							</th>
							<th className="py-2 pl-3 text-right font-medium">
								{es ? "Puesto J12" : "J12 Rank"}
							</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-border/40 font-mono tabular-nums">
						<tr>
							<td className="py-2.5 pr-4 font-sans font-medium text-foreground">
								SHORTS INFINITS (#1)
							</td>
							<td className="py-2.5 px-3 text-right text-muted-foreground">
								{(1446.6).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 px-3 text-right text-foreground font-semibold">
								{(2357.6).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 pl-3 text-right text-foreground">#1</td>
						</tr>
						<tr>
							<td className="py-2.5 pr-4 font-sans font-medium text-foreground">
								EsoEsAntideportiva ({es ? "mi equipo" : "my team"})
							</td>
							<td className="py-2.5 px-3 text-right text-muted-foreground">
								{(1235.8).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 px-3 text-right text-foreground font-semibold">
								{(2023.2).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 pl-3 text-right text-[var(--sm-orange)] font-semibold">
								#{myRank.toLocaleString(locale)} (Top {myPct.toFixed(1)}%)
							</td>
						</tr>
						<tr>
							<td className="py-2.5 pr-4 font-sans font-medium text-[var(--sm-orange)]">
								{es ? "CatBoost + Bróker (IA)" : "CatBoost + Bróker (AI)"}
							</td>
							<td className="py-2.5 px-3 text-right text-[var(--sm-orange)] font-semibold">
								{(1241.0).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 px-3 text-right text-[var(--sm-orange)] font-semibold">
								{(2005.2).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 pl-3 text-right text-muted-foreground">
								{fieldMode === "all"
									? es
										? "~Top 13,6 %"
										: "~Top 13.6%"
									: es
										? "~Top 14,2 %"
										: "~Top 14.2%"}
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</figure>
	);
}

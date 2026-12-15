import { useId, useState } from "react";

interface LeaderboardPercentileExplorerProps {
	lang?: "en" | "es";
}

export default function LeaderboardPercentileExplorer({
	lang = "en",
}: LeaderboardPercentileExplorerProps) {
	const es = lang === "es";
	const sliderId = useId();
	const [fieldSize, setFieldSize] = useState<number>(180_000);

	const locale = es ? "es-ES" : "en-US";
	const myRank = 11_145;
	const myPct = (myRank / fieldSize) * 100;

	const oracleMarks = [
		{
			label: "EsoEsAntideportiva (J1–J7)",
			pct: 64.3,
			pts: "1,235.8",
			tone: "bg-foreground",
		},
		{
			label: es ? "CatBoost Directo (J1–J7)" : "Direct CatBoost (J1–J7)",
			pct: 64.4,
			pts: "1,237.8",
			tone: "bg-[var(--sm-orange)]",
		},
		{
			label: "SHORTS INFINITS (#1, J1–J7)",
			pct: 75.3,
			pts: "1,446.6",
			tone: "bg-muted-foreground",
		},
	];

	return (
		<figure className="not-prose my-10 border-y border-border/60 py-7 space-y-7">
			{/* Hero Big Stat + Field-Size Slider */}
			<div className="flex flex-wrap items-end justify-between gap-6">
				<div>
					<div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
						{es
							? "Posición real en el Clásico · Hasta J12 (Dic 2026)"
							: "Verified Classic Standing · Through Round 12 (Dec 2026)"}
					</div>
					<div className="flex items-baseline gap-4 flex-wrap">
						<span className="font-sans text-5xl sm:text-6xl font-semibold tracking-tight tabular-nums text-[var(--sm-orange)] leading-none">
							Top {myPct.toFixed(1)}%
						</span>
						<span className="font-mono text-xs text-muted-foreground tabular-nums">
							#{myRank.toLocaleString(locale)} / {Math.round(fieldSize / 1_000)}
							k {es ? "equipos" : "teams"} ·{" "}
							{es ? "85,8 % del líder #1" : "85.8% of #1 leader"}
						</span>
					</div>
				</div>

				<div className="flex flex-col gap-1.5 min-w-[220px]">
					<div className="flex items-center justify-between gap-3 font-mono text-[11px] text-muted-foreground">
						<label htmlFor={sliderId}>
							{es ? "Tamaño estimado del Clásico" : "Est. Classic field size"}
						</label>
						<span className="text-foreground font-semibold tabular-nums">
							{Math.round(fieldSize / 1_000)}k
						</span>
					</div>
					<input
						id={sliderId}
						type="range"
						min={100_000}
						max={250_000}
						step={10_000}
						value={fieldSize}
						onChange={(e) => setFieldSize(Number(e.target.value))}
						className="w-full h-8 accent-[var(--sm-orange)] cursor-pointer"
					/>
				</div>
			</div>

			{/* Unified 0–100% Oracle Track (J1–J7) */}
			<div className="space-y-3 pt-2">
				<div className="flex flex-wrap items-baseline justify-between gap-2">
					<span className="font-sans text-xs font-medium text-foreground">
						{es
							? "Captura del techo perfecto (oráculo J1–J7 = 1.921,6 pts)"
							: "Share of perfect hindsight oracle (J1–J7 ceiling = 1,921.6 pts)"}
					</span>
					<span className="font-mono text-[11px] text-muted-foreground">
						0% → 100%
					</span>
				</div>

				<div className="relative h-8 flex items-center">
					<div className="w-full h-1.5 rounded-full bg-muted/60" />
					{/* Fill to CatBoost */}
					<div
						className="absolute left-0 h-1.5 rounded-full bg-[var(--sm-orange)]/75"
						style={{ width: "64.4%" }}
					/>
					{/* Markers */}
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
					{/* 100% oracle tick */}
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

			{/* Clean Borderless Standings Table (separating verified J12 vs J1–J7 replay) */}
			<div className="overflow-x-auto pt-2">
				<table className="w-full text-left border-collapse text-xs">
					<thead>
						<tr className="border-b border-border/60 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
							<th className="py-2 pr-4 font-medium">
								{es ? "Referencia" : "Benchmark"}
							</th>
							<th className="py-2 px-3 text-right font-medium">
								{es ? "J1–J7" : "J1–J7"}
							</th>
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
								Direct Staged CatBoost (
								{es ? "simulación J1–J7" : "J1–J7 replay"})
							</td>
							<td className="py-2.5 px-3 text-right text-[var(--sm-orange)] font-semibold">
								{(1237.8).toLocaleString(locale, { minimumFractionDigits: 1 })}
							</td>
							<td className="py-2.5 px-3 text-right text-muted-foreground">
								—
							</td>
							<td className="py-2.5 pl-3 text-right text-muted-foreground">
								{es ? "Solo J1–J7" : "J1–J7 only"}
							</td>
						</tr>
					</tbody>
				</table>
			</div>

			<figcaption className="font-mono text-[11px] text-muted-foreground leading-relaxed">
				{es
					? "CatBoost solo se evaluó en simulación hasta la J7 (donde igualó mi ritmo humano con +2,0 pts); no extrapolamos un puesto oficial en J12 para la IA."
					: "CatBoost was only evaluated in replay through J7 (where it matched my human pace by +2.0 pts); no official J12 rank is extrapolated for the AI."}
			</figcaption>
		</figure>
	);
}

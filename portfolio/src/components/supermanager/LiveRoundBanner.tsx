import { useEffect, useState } from "react";
import { REAL_AI_ROUNDS_J1_J12 } from "./j12Data";

interface LiveRoundBannerProps {
	lang?: "en" | "es";
}

// Active matchday window for J15 (all day Dec 30, 2026 CET; tip-off at 17:00 CET)
const MATCHDAY_START_MS = Date.parse("2026-12-30T00:00:00+01:00");
const LIVE_START_MS = Date.parse("2026-12-30T17:00:00+01:00");
const LIVE_END_MS = Date.parse("2026-12-30T23:59:59+01:00");

export default function LiveRoundBanner({ lang = "en" }: LiveRoundBannerProps) {
	const es = lang === "es";
	const [phase, setPhase] = useState<"hidden" | "pre" | "live">("hidden");

	const j15 = REAL_AI_ROUNDS_J1_J12.find((r) => r.round === 15);

	useEffect(() => {
		const check = () => {
			const now = Date.now();
			if (now >= LIVE_START_MS && now <= LIVE_END_MS) setPhase("live");
			else if (now >= MATCHDAY_START_MS && now < LIVE_START_MS) setPhase("pre");
			else setPhase("hidden");
		};
		check();
		const id = window.setInterval(check, 60_000);
		return () => window.clearInterval(id);
	}, []);

	if (phase === "hidden" || !j15) return null;

	const fmt = (v: number) =>
		es ? v.toFixed(1).replace(".", ",") : v.toFixed(1);

	const scrollToBoard = () => {
		const el =
			document.getElementById(
				es ? "el-equipo-jornada-a-jornada" : "the-squad-round-by-round",
			) ?? document.querySelector("[data-sm-court-board]");
		if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
	};

	return (
		<div className="not-prose mb-7 flex flex-wrap items-center justify-between gap-3 border-y border-emerald-500/35 bg-emerald-500/[0.05] px-4 py-2.5 font-sans">
			<div className="flex flex-wrap items-center gap-2.5 text-xs">
				<span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
					<span className="relative flex h-2 w-2">
						<span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
						<span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
					</span>
					{phase === "live"
						? es
							? "En directo · J15"
							: "Live · Round 15"
						: es
							? "Hoy hay jornada · J15 (17:00)"
							: "Matchday today · Round 15 (17:00)"}
				</span>
				<span className="text-muted-foreground">·</span>
				<span className="text-foreground font-medium tabular-nums">
					{es
						? `IA proyecta ${fmt(j15.predPts)} pts (5 partidos computables · ${j15.transfers} cambios)`
						: `AI projects ${fmt(j15.predPts)} pts (5 computing games · ${j15.transfers} swaps)`}
				</span>
			</div>

			<button
				type="button"
				onClick={scrollToBoard}
				className="text-xs font-medium text-[var(--sm-orange)] hover:underline cursor-pointer"
			>
				{es ? "Ver equipo J15 ↓" : "View J15 squad ↓"}
			</button>
		</div>
	);
}

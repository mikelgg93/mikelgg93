import "../lens/lens.css";
import "./retina.css";
import { useId, useMemo, useState } from "react";
import { useInitialParameters } from "../ParameterControl";
import { useViewerDebug } from "../useViewerDebug";
import { dogWeight, fieldResponse, type LightPattern } from "./receptiveField";

function lerpRgb(
	a: readonly [number, number, number],
	b: readonly [number, number, number],
	t: number,
) {
	const clamped = Math.max(0, Math.min(1, t));
	const r = Math.round(a[0] + (b[0] - a[0]) * clamped);
	const g = Math.round(a[1] + (b[1] - a[1]) * clamped);
	const bl = Math.round(a[2] + (b[2] - a[2]) * clamped);
	return `rgb(${r} ${g} ${bl})`;
}

const NEUTRAL_RGB = [39, 60, 58] as const;
const WARM_RGB = [216, 152, 60] as const;
const COOL_RGB = [28, 114, 138] as const;
const MAX_NEG_DOG = 0.06;

function dogColor(w: number) {
	if (w >= 0) return lerpRgb(NEUTRAL_RGB, WARM_RGB, w ** 0.65);
	const t = Math.min(1, Math.abs(w) / MAX_NEG_DOG) ** 0.75;
	return lerpRgb(NEUTRAL_RGB, COOL_RGB, t);
}

const HEATMAP_STOPS = [
	0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.62, 0.78, 1.0, 1.25, 1.55, 2.0,
].map((r) => ({
	offset: `${(r / 2) * 100}%`,
	color: dogColor(dogWeight(r)),
}));

const PROFILE_W = 240;
const PROFILE_H = 84;
const PROFILE_ZERO_Y = 56;

const profileX = (x: number) => ((x + 2) / 4) * PROFILE_W;
const profileY = (w: number) => {
	if (w >= 0) return PROFILE_ZERO_Y - w ** 0.65 * 42;
	return PROFILE_ZERO_Y + Math.min(1, Math.abs(w) / MAX_NEG_DOG) ** 0.75 * 18;
};

function buildProfilePaths() {
	const steps = 160;
	const curve: string[] = [];
	const posArea: string[] = [];
	const negLeft: string[] = [];
	const negRight: string[] = [];
	for (let i = 0; i <= steps; i++) {
		const x = -2 + (4 * i) / steps;
		const sx = profileX(x);
		const w = dogWeight(x);
		const sy = profileY(w);
		curve.push(`${i === 0 ? "M" : "L"}${sx.toFixed(2)} ${sy.toFixed(2)}`);
		if (w >= 0) {
			posArea.push(
				`${posArea.length === 0 ? `M${sx.toFixed(2)} ${PROFILE_ZERO_Y} L` : "L"}${sx.toFixed(2)} ${sy.toFixed(2)}`,
			);
		} else if (x < 0) {
			negLeft.push(
				`${negLeft.length === 0 ? `M${sx.toFixed(2)} ${PROFILE_ZERO_Y} L` : "L"}${sx.toFixed(2)} ${sy.toFixed(2)}`,
			);
		} else {
			negRight.push(
				`${negRight.length === 0 ? `M${sx.toFixed(2)} ${PROFILE_ZERO_Y} L` : "L"}${sx.toFixed(2)} ${sy.toFixed(2)}`,
			);
		}
	}
	const closeToZero = (pts: string[], endX: number) =>
		pts.length
			? `${pts.join(" ")} L${endX.toFixed(2)} ${PROFILE_ZERO_Y} Z`
			: "";
	return {
		curve: curve.join(" "),
		posFill: closeToZero(posArea, profileX(0.5)),
		negLeftFill: closeToZero(negLeft, profileX(-0.5)),
		negRightFill: closeToZero(negRight, profileX(2)),
	};
}

const PROFILE_PATHS = buildProfilePaths();

export default function RetinaReceptiveField({
	lang = "en",
}: {
	lang?: "en" | "es";
}) {
	const es = lang === "es";
	const gradientId = useId();
	const [pattern, setPattern] = useState<LightPattern>("spot");
	const [position, setPosition] = useState(0);
	const response = useMemo(
		() => fieldResponse(pattern, position),
		[pattern, position],
	);
	const root = useViewerDebug({
		model:
			"Balanced spatial centre-surround filter; no firing-rate or temporal model",
		pattern,
		...response,
	});
	useInitialParameters(
		{ pattern, position },
		(initial) => {
			setPattern(initial.pattern);
			setPosition(initial.position);
		},
		root,
	);
	return (
		<div ref={root} className="lens-demo retina-demo">
			<div className="lens-heading">
				<strong>
					{es ? "La misma luz, dos vías" : "The same light, two pathways"}
				</strong>
				<span className="lens-muted">
					{es ? "Filtro espacial ilustrativo" : "Illustrative spatial filter"}
				</span>
			</div>
			<div className="retina-field-panels">
				<div>
					<svg
						className="retina-figure"
						viewBox="-2 -2 4 4"
						role="img"
						aria-label={
							es
								? "Mapa continuo de sensibilidad centro-periferia con el estímulo luminoso superpuesto"
								: "Continuous centre-surround sensitivity heatmap with the light stimulus overlaid"
						}
					>
						<defs>
							<radialGradient
								id={gradientId}
								gradientUnits="userSpaceOnUse"
								cx="0"
								cy="0"
								r="2"
							>
								{HEATMAP_STOPS.map((stop) => (
									<stop
										key={stop.offset}
										offset={stop.offset}
										stopColor={stop.color}
									/>
								))}
							</radialGradient>
						</defs>
						<rect
							x="-2"
							y="-2"
							width="4"
							height="4"
							fill={`url(#${gradientId})`}
						/>
						{pattern === "uniform" && (
							<rect
								x="-2"
								y="-2"
								width="4"
								height="4"
								fill="#dce9e7"
								fillOpacity="0.45"
							/>
						)}
						{pattern === "annulus" ? (
							<circle
								cx={response.x}
								cy="0"
								r="0.85"
								stroke="#f0f7f6"
								strokeOpacity="0.88"
								strokeWidth="0.6"
								fill="none"
							/>
						) : (
							pattern !== "uniform" && (
								<circle
									cx={response.x}
									cy="0"
									r="0.28"
									fill={pattern === "dark" ? "#0b1a18" : "#f0f7f6"}
									stroke={pattern === "dark" ? "#9cb8b3" : "#ffffff"}
									strokeWidth="0.03"
								/>
							)
						)}
						<circle
							r="0.5"
							fill="none"
							stroke="#e5b773"
							strokeWidth="0.025"
							strokeDasharray="0.06 0.05"
						/>
						<path
							d="M-0.07 0H0.07M0 -0.07V0.07"
							stroke="#f3e6cf"
							strokeWidth="0.02"
						/>
					</svg>
					<svg
						className="retina-figure"
						viewBox={`0 0 ${PROFILE_W} ${PROFILE_H}`}
						style={{ marginTop: "6px" }}
						role="img"
						aria-label={
							es
								? "Perfil 1D sombrero mexicano del filtro diferencia de gaussianas y posición del estímulo"
								: "1D Mexican-hat profile of the Difference-of-Gaussians filter and stimulus position"
						}
					>
						{pattern === "uniform" ? (
							<rect
								x="0"
								y={PROFILE_ZERO_Y - 5}
								width={PROFILE_W}
								height="10"
								fill="#dce9e7"
								fillOpacity="0.22"
							/>
						) : pattern === "annulus" ? (
							<>
								<rect
									x={profileX(response.x - 1.15)}
									y={PROFILE_ZERO_Y - 5}
									width={(0.6 / 4) * PROFILE_W}
									height="10"
									fill="#f0f7f6"
									fillOpacity="0.45"
								/>
								<rect
									x={profileX(response.x + 0.55)}
									y={PROFILE_ZERO_Y - 5}
									width={(0.6 / 4) * PROFILE_W}
									height="10"
									fill="#f0f7f6"
									fillOpacity="0.45"
								/>
							</>
						) : (
							<rect
								x={profileX(response.x - 0.28)}
								y={PROFILE_ZERO_Y - 5}
								width={(0.56 / 4) * PROFILE_W}
								height="10"
								fill={pattern === "dark" ? "#0b1a18" : "#f0f7f6"}
								fillOpacity={pattern === "dark" ? "0.75" : "0.55"}
								stroke={pattern === "dark" ? "#9cb8b3" : "none"}
								strokeWidth="0.8"
							/>
						)}
						<path d={PROFILE_PATHS.posFill} fill="#e5b773" fillOpacity="0.32" />
						<path
							d={PROFILE_PATHS.negLeftFill}
							fill="#2a8fa8"
							fillOpacity="0.4"
						/>
						<path
							d={PROFILE_PATHS.negRightFill}
							fill="#2a8fa8"
							fillOpacity="0.4"
						/>
						<line
							x1="0"
							y1={PROFILE_ZERO_Y}
							x2={PROFILE_W}
							y2={PROFILE_ZERO_Y}
							stroke="#6a8c88"
							strokeWidth="1"
						/>
						<line
							x1={profileX(-0.5)}
							y1="10"
							x2={profileX(-0.5)}
							y2={PROFILE_H - 6}
							stroke="#e5b773"
							strokeWidth="0.8"
							strokeDasharray="3 3"
							opacity="0.65"
						/>
						<line
							x1={profileX(0.5)}
							y1="10"
							x2={profileX(0.5)}
							y2={PROFILE_H - 6}
							stroke="#e5b773"
							strokeWidth="0.8"
							strokeDasharray="3 3"
							opacity="0.65"
						/>
						<path
							d={PROFILE_PATHS.curve}
							fill="none"
							stroke="#dce9e7"
							strokeWidth="1.6"
						/>
						{pattern !== "uniform" && (
							<line
								x1={profileX(response.x)}
								y1="8"
								x2={profileX(response.x)}
								y2={PROFILE_H - 6}
								stroke="#f0f7f6"
								strokeWidth="1.1"
								strokeDasharray="2 2"
							/>
						)}
						<text x="6" y="16" fill="#e5b773" fontSize="10">
							+
						</text>
						<text x="6" y={PROFILE_ZERO_Y - 3} fill="#9ab5b2" fontSize="9">
							0
						</text>
						<text x="6" y={PROFILE_H - 6} fill="#5ec2c6" fontSize="10">
							−
						</text>
						<text
							x={PROFILE_W - 6}
							y="15"
							textAnchor="end"
							fill="#9ab5b2"
							fontSize="8.5"
						>
							{es
								? "Perfil 1D (escala vertical no lineal)"
								: "1D profile (non-linear vertical scale)"}
						</text>
					</svg>
				</div>
				<div className="retina-field-output">
					<p>
						{es
							? "Señal / impulso respecto al fondo"
							: "Signal / drive relative to background"}
					</p>
					<svg
						viewBox="0 0 420 150"
						role="img"
						aria-label={
							es
								? `ON: ${response.on.toFixed(2)}; OFF: ${response.off.toFixed(2)}. Unidades relativas.`
								: `ON: ${response.on.toFixed(2)}; OFF: ${response.off.toFixed(2)}. Relative units.`
						}
					>
						<path
							d="M240 15V120M80 120H400"
							stroke="currentColor"
							opacity="0.4"
						/>
						{(
							[
								["ON", response.on],
								["OFF", response.off],
							] as const
						).map(([label, value], i) => (
							<g key={label}>
								<text x="10" y={46 + i * 48} fill="currentColor" fontSize="18">
									{label}
								</text>
								<rect
									x={240 + Math.min(0, value) * 150}
									y={28 + i * 48}
									width={Math.abs(value) * 150}
									height="24"
									fill={value >= 0 ? "#c28a35" : "#937bb5"}
								/>
								<text
									x="390"
									y={46 + i * 48}
									textAnchor="end"
									fill="currentColor"
									fontSize="15"
								>
									{value.toFixed(2)}
								</text>
							</g>
						))}
						<text x="80" y="145" fill="currentColor" fontSize="15">
							−
						</text>
						<text
							x="240"
							y="145"
							textAnchor="middle"
							fill="currentColor"
							fontSize="15"
						>
							0
						</text>
						<text
							x="400"
							y="145"
							textAnchor="end"
							fill="currentColor"
							fontSize="15"
						>
							+
						</text>
					</svg>
					<p>
						{es
							? "Negativo significa menos señal / impulso, no una frecuencia de disparo negativa."
							: "Negative means less signal / drive, not a negative firing rate."}
					</p>
				</div>
			</div>
			<div className="lens-controls">
				<div
					className="lens-buttons"
					role="group"
					aria-label={es ? "Estímulo luminoso" : "Light stimulus"}
				>
					{(
						[
							["spot", es ? "Punto claro" : "Bright spot"],
							["dark", es ? "Punto oscuro" : "Dark spot"],
							["annulus", es ? "Anillo" : "Ring"],
							["uniform", es ? "Luz uniforme" : "Uniform light"],
						] as const
					).map(([value, label]) => (
						<button
							key={value}
							type="button"
							aria-pressed={pattern === value}
							onClick={() => setPattern(value)}
						>
							{label}
						</button>
					))}
				</div>
				<label>
					<span className="lens-value">
						{es ? "Posición horizontal" : "Horizontal position"}
						<output>{position.toFixed(2)}</output>
					</span>
					<input
						type="range"
						min="-1.5"
						max="1.5"
						step="0.05"
						value={position}
						disabled={pattern === "uniform"}
						onChange={(e) => setPosition(Number(e.target.value))}
					/>
				</label>
				<p className="lens-note">
					{es
						? "El mapa continuo muestra el centro excitatorio cálido y la periferia inhibitoria fría; el círculo dorado marca el cruce por cero (r = 0,50). Compara el punto central, el anillo y la luz uniforme con la posición en cero."
						: "The continuous heatmap shows the warm excitatory centre and cool inhibitory surround; the gold dashed circle marks the zero crossing (r = 0.50). Compare the central spot, ring and uniform light with position at zero."}
				</p>
			</div>
		</div>
	);
}

import ParameterControl, { useInitialParameters } from "../ParameterControl";
import "../lens/lens.css";
import "./retina.css";
import { useId, useState } from "react";
import { useViewerDebug } from "../useViewerDebug";
import RetinalCells from "./RetinalCells";
import { layerBounds, retinalLayers } from "./retinaModel";

export default function RetinaLayers({ lang = "en" }: { lang?: "en" | "es" }) {
	const es = lang === "es",
		[pit, setPit] = useState(false),
		uid = useId().replace(/:/g, "");
	const root = useViewerDebug({
		model: "Grouped retinal layers; illustrative drawing units",
		fovea: pit,
		centralBands: layerBounds(0, pit, false),
	});
	const xs = Array.from({ length: 121 }, (_, i) => -1 + i / 60);
	const samples = xs.map((x) => ({
		px: 80 + (x + 1) * 220,
		bands: layerBounds(x, pit, false),
	}));
	const labelBands = layerBounds(-0.95, pit, false);
	const bandPath = (index: number) =>
		`${samples
			.map((s, i) => `${i ? "L" : "M"}${s.px},${s.bands[index]!.top + 40}`)
			.join(" ")} ${[...samples]
			.reverse()
			.map((s) => `L${s.px},${s.bands[index]!.bottom + 40}`)
			.join(" ")} Z`;
	const defaults = useInitialParameters(
		{ pit },
		(initial) => {
			setPit(initial.pit);
		},
		root,
	);
	const layerPatterns: (string | null)[] = [
		`${uid}-nfl`,
		`${uid}-ipl`,
		`${uid}-inl`,
		`${uid}-opl`,
		`${uid}-onl`,
		null,
		`${uid}-rpe`,
	];
	const bruchsY = samples[0]!.bands[6]!.bottom + 40;
	return (
		<div ref={root} className="lens-demo retina-demo">
			<div className="lens-heading">
				<strong>
					{es ? "Una sección, varias tareas" : "One section, several jobs"}
				</strong>
				<span className="lens-muted">
					{es
						? "Bandas agrupadas · sin escala"
						: "Grouped bands · not to scale"}
				</span>
			</div>
			<div className="lens-controls">
				<div className="lens-buttons">
					<ParameterControl
						hideReset
						value={pit}
						initial={defaults.pit}
						onReset={setPit}
						label="foveal pit view"
						lang={lang}
					>
						<button
							type="button"
							aria-pressed={pit}
							onClick={() => setPit(!pit)}
						>
							{es ? "Mostrar fóvea" : "Show fovea"}
						</button>
					</ParameterControl>
				</div>
			</div>
			<svg
				className="retina-figure"
				viewBox="0 0 600 400"
				role="img"
				aria-label={
					es
						? "Sección retiniana con luz hacia los fotorreceptores y señal hacia las células ganglionares"
						: "Retinal section: light towards photoreceptors, signals towards ganglion cells"
				}
			>
				<defs>
					<pattern
						id={`${uid}-nfl`}
						width="28"
						height="10"
						patternUnits="userSpaceOnUse"
					>
						<path
							d="M0 3H28M0 8H28"
							stroke="#fff4ec"
							strokeOpacity="0.1"
							strokeWidth="0.9"
						/>
					</pattern>
					<pattern
						id={`${uid}-ipl`}
						width="10"
						height="10"
						patternUnits="userSpaceOnUse"
					>
						<circle cx="2" cy="2.5" r="0.8" fill="#f3e6ef" fillOpacity="0.14" />
						<circle cx="7" cy="5.5" r="0.7" fill="#3b1d30" fillOpacity="0.14" />
						<circle
							cx="4"
							cy="8.5"
							r="0.75"
							fill="#f3e6ef"
							fillOpacity="0.12"
						/>
						<circle cx="9" cy="1.5" r="0.6" fill="#3b1d30" fillOpacity="0.12" />
					</pattern>
					<pattern
						id={`${uid}-inl`}
						width="16"
						height="14"
						patternUnits="userSpaceOnUse"
					>
						<circle cx="4" cy="4" r="2.8" fill="#5e2d48" fillOpacity="0.22" />
						<circle cx="12" cy="10" r="2.8" fill="#5e2d48" fillOpacity="0.2" />
						<circle
							cx="12"
							cy="3.5"
							r="2.2"
							fill="#e5bfd0"
							fillOpacity="0.12"
						/>
						<circle cx="4" cy="11" r="2.2" fill="#e5bfd0" fillOpacity="0.1" />
					</pattern>
					<pattern
						id={`${uid}-opl`}
						width="10"
						height="10"
						patternUnits="userSpaceOnUse"
					>
						<circle
							cx="2.5"
							cy="3"
							r="0.75"
							fill="#fff2d6"
							fillOpacity="0.15"
						/>
						<circle cx="7.5" cy="7" r="0.7" fill="#5d431e" fillOpacity="0.13" />
						<circle
							cx="8"
							cy="2.5"
							r="0.65"
							fill="#fff2d6"
							fillOpacity="0.13"
						/>
						<circle
							cx="3.5"
							cy="8"
							r="0.65"
							fill="#5d431e"
							fillOpacity="0.12"
						/>
					</pattern>
					<pattern
						id={`${uid}-onl`}
						width="14"
						height="12"
						patternUnits="userSpaceOnUse"
					>
						<ellipse
							cx="3.5"
							cy="3.5"
							rx="2.6"
							ry="2.2"
							fill="#43233b"
							fillOpacity="0.24"
						/>
						<ellipse
							cx="10.5"
							cy="8.5"
							rx="2.6"
							ry="2.2"
							fill="#43233b"
							fillOpacity="0.24"
						/>
						<ellipse
							cx="10.5"
							cy="3"
							rx="2.1"
							ry="1.8"
							fill="#d9bdd1"
							fillOpacity="0.11"
						/>
						<ellipse
							cx="3.5"
							cy="9"
							rx="2.1"
							ry="1.8"
							fill="#d9bdd1"
							fillOpacity="0.11"
						/>
					</pattern>
					<pattern
						id={`${uid}-rpe`}
						width="12"
						height="10"
						patternUnits="userSpaceOnUse"
					>
						<circle cx="2" cy="3" r="1.1" fill="#2d1b12" fillOpacity="0.45" />
						<circle
							cx="6.5"
							cy="7"
							r="1.25"
							fill="#2d1b12"
							fillOpacity="0.42"
						/>
						<circle cx="10" cy="2.5" r="0.9" fill="#2d1b12" fillOpacity="0.4" />
						<circle cx="4" cy="8" r="0.8" fill="#a87c60" fillOpacity="0.22" />
						<circle
							cx="9.5"
							cy="6.5"
							r="0.85"
							fill="#2d1b12"
							fillOpacity="0.38"
						/>
					</pattern>
				</defs>
				<text x="300" y="30" textAnchor="middle" fill="#dce9e7" fontSize="26">
					{es ? "Vítreo / lado de la luz" : "Vitreous / light side"}
				</text>
				{retinalLayers.map((layer, i) => {
					const d = bandPath(i);
					const patternId = layerPatterns[i];
					return (
						<g key={layer.en}>
							<title>{`${i + 1}. ${es ? layer.es : layer.en}`}</title>
							<path d={d} fill={layer.color} stroke="#061e20" strokeWidth="1" />
							{patternId && (
								<path d={d} fill={`url(#${patternId})`} pointerEvents="none" />
							)}
							<text
								x="93"
								y={(labelBands[i]!.top + labelBands[i]!.bottom) / 2 + 41}
								dominantBaseline="middle"
								fill={i === 6 ? "#ffffff" : "#061e20"}
								fontSize="18"
								fontWeight="bold"
							>
								{i + 1}
							</text>
						</g>
					);
				})}
				<line
					x1="80"
					y1={bruchsY}
					x2="520"
					y2={bruchsY}
					stroke="#e6cdb8"
					strokeWidth="1.5"
				>
					<title>{es ? "Membrana de Bruch" : "Bruch's membrane"}</title>
				</line>
				<RetinalCells pit={pit} />
				<path
					d="M40 80V320m-9-13 9 13 9-13"
					fill="none"
					stroke="#f1d99f"
					strokeWidth="3"
				/>
				<path
					d="M560 300V100m-9 13 9-13 9 13"
					fill="none"
					stroke="#88cbbf"
					strokeWidth="3"
				/>
				<text x="300" y="382" textAnchor="middle" fill="#dce9e7" fontSize="26">
					{es ? "Hacia la coroides" : "Towards the choroid"}
				</text>
			</svg>
			<p className="retina-reading">
				{es
					? "↓ Luz entrante · ↑ Dirección general de la señal hacia las células ganglionares"
					: "↓ Incoming light · ↑ Overall signal direction towards ganglion cells"}
			</p>
			<ul
				className="retina-cell-key"
				aria-label={es ? "Tipos celulares" : "Cell types"}
			>
				{[
					{
						color: "#eee0b5",
						label: es ? "Bastones / conos" : "Rods / cones",
						d: "M9 3v17M21 3v8m-3.5 0 3.5 9 3.5-9Z",
						somas: [
							[9, 8, 2.2],
							[21, 8, 2.2],
						] as const,
					},
					{
						color: "#d5efe3",
						label: es ? "Bipolares" : "Bipolar",
						d: "M16 2v20m-5-20h10m-5 20h10",
						somas: [[16, 11, 3]] as const,
					},
					{
						color: "#f5ceb9",
						label: es ? "Ganglionares" : "Ganglion",
						d: "M4 21l12-9 12 9M16 12V4h14",
						somas: [[16, 11, 3]] as const,
					},
					{
						color: "#c6c9ee",
						label: es ? "Horizontales" : "Horizontal",
						d: "M3 18h26M16 18V7m-7 0h14",
						somas: [[16, 9, 3]] as const,
					},
					{
						color: "#c6c9ee",
						label: es ? "Amacrinas" : "Amacrine",
						d: "M16 18v-7m-12-6 12 6 12-6m-18 0 6 6 6-6",
						somas: [[16, 18, 3]] as const,
					},
					{
						color: "#80b3a4",
						label: es ? "Glía de Müller" : "Müller glia",
						d: "M8 2q15 10 0 20M3 2h10M3 22h10",
						somas: [[15.5, 12, 3]] as const,
					},
				].map(({ color, label, d, somas }) => (
					<li key={label}>
						<svg viewBox="0 0 32 24" aria-hidden="true">
							<path d={d} stroke={color} fill="none" strokeWidth="2" />
							{somas.map(([cx, cy, r], i) => (
								<circle key={i} cx={cx} cy={cy} r={r} fill={color} />
							))}
						</svg>
						{label}
					</li>
				))}
			</ul>
			<p className="lens-note">
				{es
					? "Ruta resaltada: conos seleccionados → bipolar → ganglionar. En la vista plana convergen varias entradas; en la fóvea seguimos un cono central hasta células desplazadas. No representa todos los circuitos."
					: "Highlighted route: selected cones → bipolar → ganglion cell. The flat view pools inputs; the foveal view follows one central cone to displaced cells. This does not represent every circuit."}
			</p>

			<details className="retina-layer-key">
				<summary>{es ? "Clave de las siete bandas" : "Seven-band key"}</summary>
				<ol className="retina-bands">
					{retinalLayers.map((layer, i) => (
						<li key={layer.en}>
							<span
								className="retina-dot"
								style={{ background: layer.color }}
							/>
							{i + 1}. {es ? layer.es : layer.en}
						</li>
					))}
				</ol>
			</details>
			<p className="lens-note">
				{es
					? "El límite externo reúne uniones entre células de Müller y fotorreceptores; los segmentos receptores continúan más allá. La ruta del cono central es esquemática; se omite la vía de los bastones y la capa completa de fibras de Henle no se dibuja como una banda aparte."
					: "The external limiting boundary contains junctions between Müller cells and photoreceptors; receptor segments extend beyond it. The highlighted central cone route is schematic; the rod pathway is omitted and the full Henle fibre layer is not drawn as a separate band."}
			</p>
		</div>
	);
}

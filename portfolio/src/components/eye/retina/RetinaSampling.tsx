import ParameterControl, { useInitialParameters } from "../ParameterControl";
import { parameterContext } from "../parameterContext";
import "../lens/lens.css";
import "./retina.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useViewerDebug } from "../useViewerDebug";
import { samplingModel } from "./retinaModel";

const grey = (value: number) =>
	`rgb(${Math.round(value * 255)} ${Math.round(value * 255)} ${Math.round(value * 255)})`;

const WAVE_MID_Y = 164;
const WAVE_AMP = 68;
const waveY = (value: number) => WAVE_MID_Y - (value - 0.5) * WAVE_AMP;

function buildWavePath(fn: (x: number) => number, steps = 320) {
	const parts: string[] = [];
	for (let i = 0; i <= steps; i++) {
		const u = i / steps;
		const x = 20 + 560 * u;
		const y = waveY(fn(u));
		parts.push(`${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`);
	}
	return parts.join(" ");
}

function hash2d(a: number, b: number, seed: number) {
	let h =
		Math.imul(a, 374761393) +
		Math.imul(b, 668265263) +
		Math.imul(seed, 1442695041);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export default function RetinaSampling({
	lang = "en",
}: {
	lang?: "en" | "es";
}) {
	const es = lang === "es",
		[frequency, setFrequency] = useState(4),
		[count, setCount] = useState(16),
		[shift, setShift] = useState(false),
		[mosaic2d, setMosaic2d] = useState(false);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const phase = shift ? Math.PI / 2 : 0;
	const model = useMemo(
		() => samplingModel(frequency, count, phase),
		[frequency, count, phase],
	);
	const strips = (fn: (x: number) => number, y: number) =>
		Array.from({ length: 320 }, (_, i) => (
			<rect
				key={i}
				x={20 + i * 1.75}
				y={y}
				width="1.8"
				height="46"
				fill={grey(fn((i + 0.5) / 320))}
			/>
		));
	const signalPath = useMemo(() => buildWavePath(model.signal), [model]);
	const altPath = useMemo(() => buildWavePath(model.alternative), [model]);
	const aliases = model.f > model.nyquist;
	const atBoundary = model.f === model.nyquist;

	useEffect(() => {
		if (!mosaic2d) return;
		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;

		const dpr = 2;
		const width = 600;
		const height = 310;
		if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
			canvas.width = width * dpr;
			canvas.height = height * dpr;
		}
		ctx.save();
		ctx.scale(dpr, dpr);
		ctx.fillStyle = "#061e20";
		ctx.fillRect(0, 0, width, height);

		const panelW = 256;
		const panelH = 228;
		const panelY = 56;
		const leftX = 20;
		const rightX = 324;
		const angle = 0.24;
		const cosA = Math.cos(angle);
		const sinA = Math.sin(angle);
		const grating = (u: number, v: number) =>
			0.5 +
			0.45 * Math.cos(2 * Math.PI * model.f * (u * cosA + v * sinA) + phase);

		ctx.fillStyle = "#dce9e7";
		ctx.font = "600 16px system-ui, -apple-system, sans-serif";
		ctx.fillText(
			es ? "Rejilla cuadrada regular" : "Regular square grid",
			leftX,
			30,
		);
		ctx.fillText(
			es ? "Mosaico cuasi-hexagonal irregular" : "Jittered quasi-hex mosaic",
			rightX,
			30,
		);
		ctx.fillStyle = "#9ab5b2";
		ctx.font = "12px system-ui, -apple-system, sans-serif";
		ctx.fillText(
			es ? "Franjas falsas coherentes" : "Coherent false stripes",
			leftX,
			47,
		);
		ctx.fillText(
			es ? "Moteado irregular sin franjas" : "Irregular mottled moiré",
			rightX,
			47,
		);

		const step = panelW / model.n;
		const radius = Math.max(2.2, step * 0.47);

		// Left panel: regular square grid
		ctx.save();
		ctx.beginPath();
		ctx.rect(leftX, panelY, panelW, panelH);
		ctx.clip();
		ctx.fillStyle = "#041416";
		ctx.fillRect(leftX, panelY, panelW, panelH);
		const sqRows = Math.ceil(panelH / step);
		for (let r = 0; r < sqRows; r++) {
			for (let c = 0; c < model.n; c++) {
				const u = (c + 0.5) / model.n;
				const v = ((r + 0.5) * step) / panelW;
				const lum = Math.round(grating(u, v) * 255);
				ctx.fillStyle = `rgb(${lum} ${lum} ${lum})`;
				ctx.beginPath();
				ctx.arc(
					leftX + (c + 0.5) * step,
					panelY + (r + 0.5) * step,
					radius,
					0,
					Math.PI * 2,
				);
				ctx.fill();
			}
		}
		ctx.restore();
		ctx.strokeStyle = "#2b5250";
		ctx.lineWidth = 1;
		ctx.strokeRect(leftX + 0.5, panelY + 0.5, panelW - 1, panelH - 1);

		// Right panel: jittered quasi-hexagonal mosaic
		ctx.save();
		ctx.beginPath();
		ctx.rect(rightX, panelY, panelW, panelH);
		ctx.clip();
		ctx.fillStyle = "#041416";
		ctx.fillRect(rightX, panelY, panelW, panelH);
		const hexDx = step / Math.sqrt(Math.sqrt(3) / 2);
		const hexDy = hexDx * (Math.sqrt(3) / 2);
		const hexRows = Math.ceil(panelH / hexDy) + 1;
		for (let r = -1; r <= hexRows; r++) {
			for (let c = -1; c <= model.n + 1; c++) {
				const px =
					(c + (r & 1) * 0.5 + 0.5) * hexDx +
					(hash2d(r, c, 1) - 0.5) * hexDx * 0.42;
				const py = (r + 0.5) * hexDy + (hash2d(r, c, 2) - 0.5) * hexDy * 0.42;
				if (
					px < -radius ||
					px > panelW + radius ||
					py < -radius ||
					py > panelH + radius
				)
					continue;
				const u = px / panelW;
				const v = py / panelW;
				const lum = Math.round(grating(u, v) * 255);
				ctx.fillStyle = `rgb(${lum} ${lum} ${lum})`;
				ctx.beginPath();
				ctx.arc(rightX + px, panelY + py, radius * 0.96, 0, Math.PI * 2);
				ctx.fill();
			}
		}
		ctx.restore();
		ctx.strokeStyle = "#2b5250";
		ctx.lineWidth = 1;
		ctx.strokeRect(rightX + 0.5, panelY + 0.5, panelW - 1, panelH - 1);

		ctx.restore();
	}, [mosaic2d, model.f, model.n, phase, es]);

	const root = useViewerDebug({
		model: mosaic2d
			? "2D sinusoidal grating sampled on regular square vs jittered quasi-hex mosaic"
			: "Uniform 1D point sampling; frequencies in cycles/panel",
		mode: mosaic2d ? "2d-mosaic" : "1d-sampling",
		frequency: model.f,
		count: model.n,
		phaseRadians: phase,
		nyquist: model.nyquist,
		foldedFrequency: model.foldedFrequency,
		dcFold: model.dcFold,
		phaseNull: model.phaseNull,
		samples: model.samples,
	});
	const defaults = useInitialParameters(
		{ frequency, count, shift, mosaic2d },
		(initial) => {
			setFrequency(initial.frequency);
			setCount(initial.count);
			setShift(initial.shift);
			setMosaic2d(initial.mosaic2d);
		},
		root,
	);

	const readoutSuffix = model.phaseNull
		? es
			? " (nulo de fase, 0 % contraste)"
			: " (phase null, 0% contrast)"
		: model.dcFold
			? es
				? " (plegado a DC)"
				: " (DC fold)"
			: atBoundary
				? es
					? " (fase alineada)"
					: " (phase aligned)"
				: "";

	const bottomHeading = atBoundary
		? model.phaseNull
			? es
				? "En el límite: nulo de fase (muestras planas)"
				: "At the boundary: phase null (flat samples)"
			: es
				? "En el límite: fase alineada"
				: "At the boundary: phase aligned"
		: model.dcFold
			? es
				? "Plegado a DC (misma fase en cada muestra)"
				: "DC fold (every sample hits the same phase)"
			: model.phaseNull
				? es
					? "Nulo de fase por aliasing (muestras planas)"
					: "Aliased phase null (flat samples)"
				: aliases
					? es
						? "Patrón de baja frecuencia compatible"
						: "Matching low-frequency pattern"
					: es
						? "Misma frecuencia, mismas muestras"
						: "Same frequency, same samples";

	const noteLead = mosaic2d
		? aliases
			? es
				? "Por encima del límite, una rejilla regular convierte la alta frecuencia en franjas falsas coherentes; el desorden cuasi-hexagonal rompe ese aliasing en moteado irregular."
				: "Above the boundary, a regular grid turns high frequencies into coherent false stripes; quasi-hexagonal jitter breaks that coherent aliasing into irregular mottle."
			: es
				? "Sube la frecuencia por encima del límite de Nyquist para comparar cómo reacciona una rejilla regular frente a un mosaico irregular."
				: "Raise the frequency above the Nyquist boundary to compare how a regular grid and a jittered mosaic alias the same grating."
		: atBoundary
			? model.phaseNull
				? es
					? `En el límite con fase cero, cada muestra cae en un cruce por cero: la frecuencia plegada sigue siendo ${model.foldedFrequency.toFixed(1)} ciclos/panel, pero el contraste cae al 0 % (nulo de fase). Desplaza ¼ de ciclo para alinear con los picos.`
					: `At the boundary with zero phase, every sample lands on a zero crossing: the folded frequency is still ${model.foldedFrequency.toFixed(1)} cycles/panel, but contrast drops to 0% (phase null). Shift ¼ cycle to align with the peaks.`
				: es
					? "En el límite, desplazar ¼ de ciclo alinea las muestras con los picos y valles (fase alineada)."
					: "At the boundary, shifting ¼ cycle aligns the samples with the peaks and troughs (phase aligned)."
			: model.dcFold
				? es
					? "En un múltiplo entero del número de muestras, cada receptor cae en la misma fase de la onda y el patrón se pliega hasta un campo uniforme (0.0 ciclos/panel, plegado a DC)."
					: "At a whole multiple of the sample count, every receptor lands on the same phase of the wave, folding the pattern down to a uniform flat field (0.0 cycles/panel, DC fold)."
				: model.phaseNull
					? es
						? `Por encima del límite, en un múltiplo impar de Nyquist con fase cero, el patrón se pliega a ${model.foldedFrequency.toFixed(1)} ciclos/panel pero cada muestra cae en un cruce por cero (nulo de fase, 0 % contraste). Desplaza ¼ de ciclo para revelar la onda plegada.`
						: `Above the boundary at an odd multiple of Nyquist with zero phase, the pattern folds to ${model.foldedFrequency.toFixed(1)} cycles/panel but every sample lands on a zero crossing (phase null, 0% contrast). Shift ¼ cycle to reveal the aliased wave.`
					: aliases
						? es
							? "Por encima del límite, un patrón más grueso coincide con las mismas muestras."
							: "Above the boundary, a coarser pattern matches the same samples."
						: es
							? "Aumenta la frecuencia por encima del límite. En el propio límite, la fase también importa."
							: "Raise the frequency above the boundary. At the boundary itself, phase also matters.";

	return (
		<div ref={root} className="lens-demo retina-demo">
			<div className="lens-heading">
				<strong>
					{es ? "Una imagen, muestras finitas" : "One image, finite samples"}
				</strong>
				<span className="lens-muted">
					{mosaic2d
						? es
							? "Comparación de mosaico 2D"
							: "2D mosaic comparison"
						: es
							? "Experimento uniforme en 1D"
							: "Uniform 1D experiment"}
				</span>
			</div>
			{mosaic2d ? (
				<canvas
					ref={canvasRef}
					className="retina-figure"
					width={1200}
					height={620}
					role="img"
					aria-label={
						es
							? "Comparación de una rejilla sinusoidal 2D muestreada por una rejilla cuadrada regular frente a un mosaico cuasi-hexagonal irregular"
							: "Comparison of a 2D sinusoidal grating sampled by a regular square grid versus a jittered quasi-hexagonal mosaic"
					}
				/>
			) : (
				<svg
					className="retina-figure"
					viewBox="0 0 600 310"
					role="img"
					aria-label={
						es
							? "Franjas sinusoidales, curvas de onda sobre muestras puntuales y otro patrón que produce las mismas muestras"
							: "Sinusoidal stripes, wave curves through point samples, and another pattern producing the same samples"
					}
				>
					<text x="20" y="24" fill="#dce9e7" fontSize="20">
						{es ? "Patrón de entrada" : "Input pattern"}
					</text>
					{strips(model.signal, 34)}
					<text x="20" y="110" fill="#dce9e7" fontSize="20">
						{es ? "Muestras puntuales" : "Point samples"}
					</text>
					<g fontSize="12" fill="#dce9e7">
						<line
							x1="365"
							y1="106"
							x2="387"
							y2="106"
							stroke="#e5b773"
							strokeWidth="2"
						/>
						<text x="393" y="110">
							{es ? "Entrada" : "Input"}
						</text>
						<line
							x1="468"
							y1="106"
							x2="490"
							y2="106"
							stroke="#5ec2c6"
							strokeWidth="2.4"
						/>
						<text x="496" y="110">
							{es ? "Compatible" : "Matching"}
						</text>
					</g>
					<line
						x1="20"
						y1={WAVE_MID_Y}
						x2="580"
						y2={WAVE_MID_Y}
						stroke="#315553"
						strokeWidth="1"
						strokeDasharray="4 4"
					/>
					<path
						d={signalPath}
						fill="none"
						stroke="#e5b773"
						strokeWidth="1.6"
						opacity="0.85"
					/>
					<path d={altPath} fill="none" stroke="#5ec2c6" strokeWidth="2.2" />
					{model.samples.map((s, i) => (
						<circle
							key={i}
							cx={20 + 560 * s.x}
							cy={waveY(s.value)}
							r={Math.min(7.5, 160 / model.n)}
							fill={grey(s.value)}
							stroke="#e5b773"
							strokeWidth="1.5"
						/>
					))}
					<text x="20" y="232" fill="#dce9e7" fontSize="20">
						{bottomHeading}
					</text>
					{strips(model.alternative, 244)}
					<g stroke="#e5b773" strokeWidth="1.5">
						{model.samples.map((sample, i) => (
							<path
								key={i}
								d={[31, 77, 241, 287]
									.map((y) => `M${20 + 560 * sample.x} ${y}v6`)
									.join(" ")}
							/>
						))}
					</g>
				</svg>
			)}
			<div className="retina-readouts" aria-live="polite" aria-atomic="true">
				{mosaic2d ? (
					<>
						<span>
							{es ? "Onda 2D inclinada (14°)" : "Tilted 2D grating (14°)"}:{" "}
							{frequency} {es ? "ciclos/panel" : "cycles/panel"}
						</span>
						<span>
							{es
								? `Límite de Nyquist 1D de referencia: ${model.nyquist} ciclos/panel`
								: `1D reference Nyquist boundary: ${model.nyquist} cycles/panel`}
						</span>
					</>
				) : (
					<>
						<span>
							{es ? "Límite de Nyquist" : "Nyquist boundary"}: {model.nyquist}{" "}
							{es ? "ciclos/panel" : "cycles/panel"}
						</span>
						<span>
							{aliases
								? es
									? "Frecuencia plegada"
									: "Folded frequency"
								: es
									? "Frecuencia aparente"
									: "Apparent frequency"}
							: {model.foldedFrequency.toFixed(1)}{" "}
							{es ? "ciclos/panel" : "cycles/panel"}
							{readoutSuffix}
						</span>
					</>
				)}
			</div>
			<p className="retina-reading">
				{mosaic2d
					? es
						? "Ambos paneles muestrean la misma onda 2D con la misma densidad de receptores."
						: "Both panels sample the same 2D grating at the same receptor density."
					: es
						? "Las curvas dorada (entrada) y cian (compatible) pasan por los mismos puntos de muestreo."
						: "The gold (input) and cyan (matching) curves pass through the exact same sample points."}
			</p>
			<div className="lens-controls">
				<ParameterControl
					hideReset
					value={frequency}
					initial={defaults.frequency}
					onReset={setFrequency}
					label="stripe frequency"
					lang={lang}
					context={parameterContext.sampling}
				>
					<label>
						<span className="lens-value">
							{es
								? "Franjas (ciclos en el panel)"
								: "Stripes (cycles across panel)"}
							<output>{frequency.toFixed(1)}</output>
						</span>
						<input
							aria-label={es ? "Frecuencia de las franjas" : "Stripe frequency"}
							type="range"
							min="1"
							max="24"
							step="0.5"
							value={frequency}
							onChange={(e) => setFrequency(Number(e.target.value))}
						/>
					</label>
				</ParameterControl>
				<ParameterControl
					hideReset
					value={count}
					initial={defaults.count}
					onReset={setCount}
					label="sample count"
					lang={lang}
				>
					<label>
						<span className="lens-value">
							{es ? "Número de muestras" : "Number of samples"}
							<output>{count}</output>
						</span>
						<input
							aria-label={es ? "Número de muestras" : "Number of samples"}
							type="range"
							min="8"
							max="32"
							step="8"
							value={count}
							onChange={(e) => setCount(Number(e.target.value))}
						/>
					</label>
				</ParameterControl>
				<div className="lens-buttons">
					<ParameterControl
						hideReset
						value={shift}
						initial={defaults.shift}
						onReset={setShift}
						label="stripe phase"
						lang={lang}
					>
						<button
							type="button"
							aria-pressed={shift}
							onClick={() => setShift((s) => !s)}
						>
							{es ? "Desplazar ¼ de ciclo" : "Shift ¼ cycle"}
						</button>
					</ParameterControl>
					<ParameterControl
						hideReset
						value={mosaic2d}
						initial={defaults.mosaic2d}
						onReset={setMosaic2d}
						label="2D mosaic"
						lang={lang}
					>
						<button
							type="button"
							aria-pressed={mosaic2d}
							onClick={() => setMosaic2d((m) => !m)}
						>
							{es ? "Mosaico 2D" : "2D mosaic"}
						</button>
					</ParameterControl>
				</div>
				<p className="lens-note">
					{noteLead}{" "}
					{es
						? "No es una predicción de agudeza visual ni una simulación de lo que ves."
						: "This is not an acuity prediction or a simulation of what you see."}
				</p>
			</div>
		</div>
	);
}

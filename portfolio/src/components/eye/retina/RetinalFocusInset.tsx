import type { RefObject } from "react";
import {
	type RetinalFocusResult,
	rayHeight,
	retinalFocus,
} from "./retinalFocus";

type InsetRefs = {
	scaleBar: Element | null;
	focusDot: Element | null;
	focusRays: Element | null;
	footprint: Element | null;
	focusError: Element | null;
};

const insetRefsCache = new WeakMap<HTMLElement, InsetRefs>();

function getInsetRefs(node: HTMLElement): InsetRefs {
	let refs = insetRefsCache.get(node);
	if (!refs) {
		refs = {
			scaleBar: node.querySelector("[data-scale-bar]"),
			focusDot: node.querySelector("[data-focus-dot]"),
			focusRays: node.querySelector("[data-focus-rays]"),
			footprint: node.querySelector("[data-footprint]"),
			focusError: node.querySelector("[data-focus-error]"),
		};
		insetRefsCache.set(node, refs);
	}
	return refs;
}

export function computeInsetGeometry(model: RetinalFocusResult, pupil: number) {
	const safePupil = Number.isFinite(pupil) ? Math.max(0.5, pupil) : 5.8;
	const scale = Math.min(150, 100 / (Math.abs(model.errorMm) + 0.05));
	const xFocus = 200 - model.errorMm * scale;
	const scaleBarX2 = 20 + 0.5 * scale;
	const raysPath = [-1, 1]
		.map((sign) => {
			const height = (sign * safePupil) / 2;
			const point = (x: number) =>
				`${x},${70 - rayHeight(height, model.retinalZ + (200 - x) / scale, model) * scale}`;
			return `M${point(20)} L${point(310)}`;
		})
		.join(" ");
	const half = Math.abs(
		rayHeight(safePupil / 2, model.retinalZ, model) * scale,
	);
	const text = `${model.errorMm >= 0 ? "+" : ""}${model.errorMm.toFixed(3)} mm · ${model.defocusD >= 0 ? "+" : ""}${model.defocusD.toFixed(2)} D`;
	return {
		scaleBarX2,
		xFocus,
		raysPath,
		footprintY1: 70 - half,
		footprintY2: 70 + half,
		text,
	};
}

export function updateRetinalFocusInset(
	node: HTMLDivElement | null,
	model: RetinalFocusResult,
	pupil: number,
) {
	if (!node) return;
	const refs = getInsetRefs(node);
	const geom = computeInsetGeometry(model, pupil);
	refs.scaleBar?.setAttribute("x2", String(geom.scaleBarX2));
	refs.focusDot?.setAttribute("cx", String(geom.xFocus));
	refs.focusRays?.setAttribute("d", geom.raysPath);
	refs.footprint?.setAttribute("y1", String(geom.footprintY1));
	refs.footprint?.setAttribute("y2", String(geom.footprintY2));
	if (refs.focusError && refs.focusError.textContent !== geom.text)
		refs.focusError.textContent = geom.text;
}
export default function RetinalFocusInset({
	root,
	lang,
	initialModel,
	initialPupil = 5.8,
}: {
	root: RefObject<HTMLDivElement | null>;
	lang: "en" | "es";
	initialModel?: RetinalFocusResult;
	initialPupil?: number;
}) {
	const es = lang === "es";
	const initial = computeInsetGeometry(
		initialModel ?? retinalFocus(0, 0),
		initialPupil,
	);
	return (
		<div ref={root} className="retina-focus-inset">
			<span>
				{es
					? "Enfoque ampliado · ejes a igual escala"
					: "Magnified focus · equal axis scales"}
			</span>
			<svg
				viewBox="0 0 330 125"
				role="img"
				aria-label={
					es
						? "Los rayos convergen hacia el foco e intersecan la referencia receptora, formando una huella geométrica de desenfoque"
						: "Rays converge toward focus and intersect the receiving reference, forming a geometric defocus footprint"
				}
			>
				<line
					data-scale-bar
					x1="20"
					x2={initial.scaleBarX2}
					y1="28"
					y2="28"
					stroke="currentColor"
					strokeWidth="2"
				/>
				<text x="20" y="20" fill="currentColor" fontSize="11">
					{es ? "0,5 mm" : "0.5 mm"}
				</text>
				<path d="M200 20V105" stroke="#8cc4b5" strokeWidth="2" />
				<path
					data-focus-rays
					d={initial.raysPath}
					stroke="#e4bc79"
					strokeWidth="1.5"
					fill="none"
				/>
				<line
					data-footprint
					x1="200"
					x2="200"
					y1={initial.footprintY1}
					y2={initial.footprintY2}
					stroke="#f5dbb0"
					strokeWidth="4"
				/>
				<circle
					data-focus-dot
					cx={initial.xFocus}
					cy="70"
					r="3"
					fill="#e4bc79"
				/>
				<text x="200" y="14" fill="#8cc4b5" fontSize="11" textAnchor="middle">
					{es ? "Referencia receptora" : "Receiving reference"}
				</text>
				<text x="15" y="120" fill="currentColor" fontSize="11">
					{es
						? "Punto: foco · segmento: huella geométrica de desenfoque"
						: "Dot: focus · segment: geometric defocus footprint"}
				</text>
			</svg>
			<span data-focus-error aria-live="off">
				{initial.text}
			</span>
			<span> {es ? "(D: respuesta − demanda)" : "(D: response − demand)"}</span>
			<p>
				{es
					? "Desplazamiento positivo: foco anterior a la referencia (adelanto miópico); negativo: posterior a la referencia (retraso hipermetrópico). El segmento muestra la huella geométrica de desenfoque; el mejor foco real sigue siendo finito por difracción y aberraciones oculares. Plano receptor ilustrativo a 0,05 mm delante del límite del EPR, con la abertura en el plano principal de este ojo reducido."
					: "Positive displacement: focus anterior to the reference (myopic lead); negative: behind the reference (hyperopic lag). The segment shows the geometric defocus footprint; real best focus remains finite due to diffraction and ocular aberrations. Illustrative receiving plane 0.05 mm anterior to the RPE boundary, with the aperture at this reduced eye’s principal plane."}
			</p>
		</div>
	);
}

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import LensDivider from "../lens/LensDivider";
import { createLensScene } from "../lens/lensScene";
import { createChoroidPatch } from "./choroidPatch";
import "../lens/lens.css";
import "./retina.css";

const INITIAL_REVEAL = 0.5;

export default function RetinaChoroid({ lang = "en" }: { lang?: "en" | "es" }) {
	const es = lang === "es";
	const mount = useRef<HTMLDivElement>(null);
	const viewRef = useRef<ReturnType<typeof createLensScene> | null>(null);
	const split = useRef(INITIAL_REVEAL);
	const [reveal, setReveal] = useState(INITIAL_REVEAL);
	const [error, setError] = useState(false);

	useEffect(() => {
		if (!mount.current) return;
		let view: ReturnType<typeof createLensScene>;
		try {
			view = createLensScene(mount.current, 22, lang);
		} catch {
			setError(true);
			return;
		}
		viewRef.current = view;
		view.camera.position.set(3, 2, 4);
		view.controls.target.set(0, 0, -18.7);
		const patch = createChoroidPatch();
		view.scene.add(patch.group);
		const renderSize = new THREE.Vector2();

		view.onReset(() => {
			split.current = INITIAL_REVEAL;
			setReveal(INITIAL_REVEAL);
			view.setPose([3, 2, 4], [0, 0, -18.7]);
			view.invalidate();
		});

		view.start(() => {
			// Base pass: visible tessellated choroidal pattern on the right (when split < 1),
			// or full choroidal layers when split === 1.
			patch.update(split.current !== 1);
			return {
				state: {
					model: "Magnified illustrative choroidal patch",
					layersReveal: split.current,
				},
				animating: false,
				afterRender: () => {
					if (split.current <= 0 || split.current >= 1) return;
					patch.update(false);
					view.renderer.getSize(renderSize);
					view.renderer.setScissor(
						0,
						0,
						Math.round(renderSize.x * split.current),
						renderSize.y,
					);
					view.renderer.setScissorTest(true);
					try {
						view.renderer.render(view.scene, view.camera);
					} finally {
						view.renderer.setScissorTest(false);
						patch.update(true);
					}
				},
			};
		});
		return () => {
			viewRef.current = null;
			view.dispose();
		};
	}, [lang]);

	return (
		<div className="lens-demo retina-demo">
			<div className="lens-heading">
				<strong>{es ? "Vasos de la coroides" : "Choroidal vasculature"}</strong>
			</div>
			<div className="lens-animated-scene lens-surface-comparison">
				<div
					ref={mount}
					className="lens-scene"
					role="region"
					aria-label={
						es ? "Detalle coroideo ampliado" : "Magnified choroidal detail"
					}
				>
					{error && (
						<p role="status">WebGL {es ? "no disponible" : "unavailable"}</p>
					)}
				</div>
				<div className="lens-comparison-labels">
					<span>{es ? "Capas coroideas" : "Choroidal layers"}</span>
					<span>
						{es ? "Patrón coroideo visible" : "Visible choroidal pattern"}
					</span>
				</div>
				<LensDivider
					value={reveal}
					label={
						es
							? "Comparar capas coroideas y patrón coroideo visible"
							: "Compare choroidal layers and visible choroidal pattern"
					}
					onChange={(next) => {
						split.current = next;
						setReveal(next);
						viewRef.current?.invalidate();
					}}
				/>
			</div>
			<div className="lens-controls">
				<p className="lens-note">
					{es
						? "Desliza el divisor para comparar la red capilar junto al EPR (izquierda) frente al patrón teselado que transparenta los vasos más profundos de Sattler y Haller en un EPR poco pigmentado (derecha). Conserva la curvatura milimétrica del globo; calibres y transparencia ilustrativos."
						: "Drag the divider to compare the capillary sheet beside the RPE (left) against the tessellated pattern showing deeper Sattler and Haller vessels through a lightly pigmented RPE (right). Keeps whole-eye millimetre curvature while calibres and transparency are illustrative."}
				</p>
			</div>
		</div>
	);
}

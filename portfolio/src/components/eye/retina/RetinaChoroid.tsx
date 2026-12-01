import { useEffect, useRef, useState } from "react";
import { createLensScene } from "../lens/lensScene";
import { createChoroidPatch } from "./choroidPatch";
import "../lens/lens.css";
import "./retina.css";

export default function RetinaChoroid({ lang = "en" }: { lang?: "en" | "es" }) {
	const es = lang === "es";
	const mount = useRef<HTMLDivElement>(null);
	const sceneRef = useRef<{
		view: ReturnType<typeof createLensScene>;
		patch: ReturnType<typeof createChoroidPatch>;
	} | null>(null);
	const [tessellated, setTessellated] = useState(false);
	const tessellatedRef = useRef(tessellated);
	const [error, setError] = useState(false);

	useEffect(() => {
		tessellatedRef.current = tessellated;
		if (!sceneRef.current) return;
		sceneRef.current.patch.update(tessellated);
		sceneRef.current.view.invalidate();
	}, [tessellated]);

	useEffect(() => {
		if (!mount.current) return;
		let view: ReturnType<typeof createLensScene>;
		try {
			view = createLensScene(mount.current, 22, lang);
		} catch {
			setError(true);
			return;
		}
		view.camera.position.set(3, 2, 4);
		view.controls.target.set(0, 0, -18.7);
		const patch = createChoroidPatch();
		view.scene.add(patch.group);
		patch.update(tessellatedRef.current);
		sceneRef.current = { view, patch };
		view.onReset(() => {
			setTessellated(false);
			view.setPose([3, 2, 4], [0, 0, -18.7]);
		});
		view.start(() => ({
			state: {
				model: "Magnified illustrative choroidal patch",
				tessellated: tessellatedRef.current,
			},
			animating: false,
		}));
		return () => {
			sceneRef.current = null;
			view.dispose();
		};
	}, [lang]);

	return (
		<div className="lens-demo retina-demo">
			<div className="lens-heading">
				<strong>{es ? "Vasos de la coroides" : "Choroidal vasculature"}</strong>
			</div>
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
			<div className="lens-controls">
				<div className="lens-buttons">
					<button
						type="button"
						aria-pressed={!tessellated}
						onClick={() => setTessellated(false)}
					>
						{es ? "Capas coroideas" : "Choroidal layers"}
					</button>
					<button
						type="button"
						aria-pressed={tessellated}
						onClick={() => setTessellated(true)}
					>
						{es ? "Patrón coroideo visible" : "Visible choroidal pattern"}
					</button>
				</div>
				<p className="lens-note">
					{tessellated
						? es
							? "A través de un EPR poco pigmentado, la coriocapilar atenuada y los vasos coroideos más profundos se transparentan formando un patrón teselado. Tamaños y transparencia ilustrativos."
							: "Through a lightly pigmented RPE, the dimmed choriocapillaris and deeper choroidal vessels show through as a tessellated pattern. Sizes and transparency are illustrative."
						: es
							? "La red capilar queda junto al EPR; los vasos mayores de Sattler y Haller están más profundos. Conserva la curvatura milimétrica del globo; calibres y espaciado ilustrativos."
							: "The capillary sheet lies beside the RPE; larger Sattler and Haller vessels lie deeper. Keeps whole-eye millimetre curvature while calibres and spacing are illustrative."}
				</p>
			</div>
		</div>
	);
}

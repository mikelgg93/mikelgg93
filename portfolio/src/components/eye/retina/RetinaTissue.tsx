import { useEffect, useRef, useState } from "react";
import { createLensScene } from "../lens/lensScene";
import { createChoroidPatch } from "./choroidPatch";
import RetinaLayers from "./RetinaLayers";
import RetinaMosaic from "./RetinaMosaic";

function ChoroidDetail({
	lang,
	tessellated,
}: {
	lang: "en" | "es";
	tessellated: boolean;
}) {
	const mount = useRef<HTMLDivElement>(null),
		sceneRef = useRef<{
			view: ReturnType<typeof createLensScene>;
			patch: ReturnType<typeof createChoroidPatch>;
		} | null>(null),
		tessellatedRef = useRef(tessellated),
		[error, setError] = useState(false);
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
		view.start(() => ({
			state: {
				model: "Magnified illustrative choroidal patch",
				tessellated: tessellatedRef.current,
			},
		}));
		return () => {
			sceneRef.current = null;
			view.dispose();
		};
	}, [lang]);
	return (
		<div className="lens-demo retina-demo">
			<div
				ref={mount}
				className="lens-scene"
				role="region"
				aria-label={
					lang === "es"
						? "Detalle coroideo ampliado"
						: "Magnified choroidal detail"
				}
			>
				{error && (
					<p role="status">
						WebGL {lang === "es" ? "no disponible" : "unavailable"}
					</p>
				)}
			</div>
			<p className="retina-reading">
				{tessellated
					? lang === "es"
						? "A través de un EPR poco pigmentado, la coriocapilar atenuada y los vasos coroideos más profundos se transparentan formando un patrón teselado. Tamaños y transparencia ilustrativos."
						: "Through a lightly pigmented RPE, the dimmed choriocapillaris and deeper choroidal vessels show through as a tessellated pattern. Sizes and transparency are illustrative."
					: lang === "es"
						? "La red capilar queda junto al EPR; los vasos mayores están más profundos. Tamaños y transparencia ilustrativos."
						: "The capillary sheet lies beside the RPE; larger vessels lie deeper. Sizes and transparency are illustrative."}
			</p>
		</div>
	);
}

type TissueDetail = "section" | "receptors" | "choroid" | "tessellation";

export default function RetinaTissue({ lang = "en" }: { lang?: "en" | "es" }) {
	const [detail, setDetail] = useState<TissueDetail>("section"),
		rootRef = useRef<HTMLDivElement>(null),
		es = lang === "es";
	useEffect(() => {
		const viewer = rootRef.current?.closest(".interactive-viewer");
		const reset = () => setDetail("section");
		viewer?.addEventListener("eye:reset", reset);
		return () => viewer?.removeEventListener("eye:reset", reset);
	}, []);
	return (
		<div ref={rootRef} className="retina-experience">
			<div className="lens-heading">
				<strong>{es ? "Dentro de la pared" : "Inside the wall"}</strong>
				<label>
					{es ? "Ampliar" : "Magnify"}{" "}
					<select
						value={detail}
						onChange={(e) => setDetail(e.target.value as TissueDetail)}
					>
						<option value="section">
							{es ? "Sección y fóvea" : "Section and fovea"}
						</option>
						<option value="receptors">
							{es ? "Bastones y conos" : "Rods and cones"}
						</option>
						<option value="choroid">
							{es ? "Vasos de la coroides" : "Choroidal vessels"}
						</option>
						<option value="tessellation">
							{es ? "Patrón coroideo visible" : "Visible choroidal pattern"}
						</option>
					</select>
				</label>
			</div>
			<p className="retina-reading">
				{es
					? "Pasamos del globo a vistas ampliadas: la sección localiza las células y los receptores no siguen la escala del ojo; el parche coroideo conserva la curvatura milimétrica del globo, aunque calibres y espaciados vasculares son ilustrativos."
					: "We move from the globe to magnified views: the section locates the cells and the receptor patches do not share the whole eye’s scale; the choroid patch keeps whole-eye millimetre curvature while vessel calibres and spacing are illustrative."}
			</p>
			{detail === "section" ? (
				<RetinaLayers lang={lang} />
			) : detail === "receptors" ? (
				<RetinaMosaic lang={lang} />
			) : (
				<ChoroidDetail lang={lang} tessellated={detail === "tessellation"} />
			)}
		</div>
	);
}

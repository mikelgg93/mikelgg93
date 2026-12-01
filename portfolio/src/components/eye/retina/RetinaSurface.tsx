import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createLensScene } from "../lens/lensScene";
import { createPosteriorEye } from "./posteriorEye";
import { innerRetinalRadius, RETINAL_WALL } from "./retinaAnatomy";
import { CUP_CENTRE_Z, CUP_RADIUS } from "./retinaModel";
import "../lens/lens.css";
import "./retina.css";

export type SurfaceStage = "dome" | "landmarks" | "coats";

const PIT_PROFILE_D = Array.from({ length: 81 }, (_, i) => {
	const x = -1 + i / 40;
	return `${i ? "L" : "M"}${110 + x * 100},${25 + 10 * Math.exp(-((x / 0.65) ** 2))}`;
}).join(" ");

export default function RetinaSurface({
	lang = "en",
	stage = "coats",
}: {
	lang?: "en" | "es";
	stage?: SurfaceStage;
}) {
	const es = lang === "es";
	const mount = useRef<HTMLDivElement>(null);
	const viewRef = useRef<ReturnType<typeof createLensScene> | null>(null);

	const [wireframe, setWireframe] = useState(stage === "dome");
	const [pit, setPit] = useState(stage !== "dome");
	const [vessels, setVessels] = useState(stage !== "dome");
	const [nerve, setNerve] = useState(stage !== "dome");
	const [section, setSection] = useState(stage === "coats");
	const [choroid, setChoroid] = useState(stage === "coats");
	const [sclera, setSclera] = useState(stage === "coats");
	const [error, setError] = useState(false);

	const params = useRef({
		wireframe,
		pit,
		vessels,
		nerve,
		section,
		choroid,
		sclera,
	});

	useEffect(() => {
		params.current = {
			wireframe,
			pit,
			vessels,
			nerve,
			section,
			choroid,
			sclera,
		};
		viewRef.current?.invalidate();
	}, [wireframe, pit, vessels, nerve, section, choroid, sclera]);

	useEffect(() => {
		if (!mount.current) return;
		let view: ReturnType<typeof createLensScene>;
		try {
			view = createLensScene(mount.current, 52, lang);
		} catch {
			setError(true);
			return;
		}
		viewRef.current = view;
		view.scene.traverse((o) => {
			if (o instanceof THREE.HemisphereLight) {
				o.color.set("#fff8ee");
				o.groundColor.set("#443c38");
				o.intensity = 1.15;
			}
		});
		const posteriorRim = new THREE.DirectionalLight("#dce8f6", 0.75);
		posteriorRim.position.set(12, -5, -24);
		view.scene.add(posteriorRim);

		const defaultEye: [number, number, number] =
			stage === "coats" ? [30, 22, 22] : [8, 5, 38];
		const defaultTarget: [number, number, number] =
			stage === "coats" ? [0, 0, -10] : [0, 0, -12];
		view.camera.position.set(...defaultEye);
		view.controls.target.set(...defaultTarget);

		const eye = createPosteriorEye({ lesson: stage !== "coats" });
		view.scene.add(eye.group);

		const mesh = eye.group.getObjectByName("retina")!.children[0] as THREE.Mesh<
			THREE.BufferGeometry,
			THREE.MeshPhysicalMaterial
		>;
		const geometry = mesh.geometry;
		const full = geometry.getAttribute("position").clone();
		const fullNormals = geometry.getAttribute("normal").clone();
		const position = geometry.getAttribute("position");
		const v = new THREE.Vector3();
		const direction = new THREE.Vector3();
		for (let i = 0; i < position.count; i++) {
			v.fromBufferAttribute(full, i);
			v.z -= CUP_CENTRE_Z;
			const r = v.length();
			const inner = innerRetinalRadius(direction.copy(v).normalize());
			const weight = THREE.MathUtils.clamp(
				(CUP_RADIUS + RETINAL_WALL - r) / (CUP_RADIUS + RETINAL_WALL - inner),
				0,
				1,
			);
			v.multiplyScalar((r - (inner - CUP_RADIUS) * weight) / r);
			position.setXYZ(i, v.x, v.y, v.z + CUP_CENTRE_Z);
		}
		position.needsUpdate = true;
		geometry.computeVertexNormals();
		geometry.morphAttributes.position = [full];
		geometry.morphAttributes.normal = [fullNormals];
		mesh.updateMorphTargets();
		geometry.computeBoundingSphere();

		const reset = () => {
			setWireframe(stage === "dome");
			setPit(stage !== "dome");
			setVessels(stage !== "dome");
			setNerve(stage !== "dome");
			setSection(stage === "coats");
			setChoroid(stage === "coats");
			setSclera(stage === "coats");
			view.setPose(defaultEye, defaultTarget);
			view.invalidate();
		};
		view.onReset(reset);

		let previousWireframe: boolean | undefined;
		view.start(() => {
			const state = params.current;
			eye.update(
				stage === "coats" && state.section,
				{
					choroid: stage === "coats" && state.choroid,
					sclera: stage === "coats" && state.sclera,
					nerve: state.nerve,
				},
				state.vessels,
			);
			mesh.morphTargetInfluences![0] = state.pit ? 1 : 0;
			const shaded = !state.wireframe;
			mesh.material.wireframe = state.wireframe;
			mesh.material.vertexColors = shaded;
			mesh.material.color.set(shaded ? "#ffffff" : "#b9c6c2");
			if (previousWireframe !== state.wireframe) {
				mesh.material.needsUpdate = true;
				previousWireframe = state.wireframe;
			}
			return {
				state: {
					model: `Retinal surface step: ${stage}`,
					...state,
				},
				animating: false,
			};
		});

		return () => {
			viewRef.current = null;
			view.dispose();
		};
	}, [lang, stage]);

	const title =
		stage === "dome"
			? es
				? "Paso 1: Cúpula retiniana"
				: "Step 1: Retinal dome"
			: stage === "landmarks"
				? es
					? "Paso 2: Material, fóvea, vasos y disco óptico"
					: "Step 2: Material, fovea, vessels and optic disc"
				: es
					? "Paso 3: Cubiertas de soporte (retina, coroides y esclerótica)"
					: "Step 3: Supporting coats (retina, choroid and sclera)";

	return (
		<div className="lens-demo retina-demo">
			<div className="lens-heading">
				<strong>{title}</strong>
			</div>
			<div className="lens-scene" ref={mount} role="group" aria-label={title}>
				{error && (
					<p role="status">
						{es ? "WebGL no está disponible." : "WebGL is unavailable."}
					</p>
				)}
				{stage === "landmarks" && (
					<div className="retina-pit-inset">
						<span>
							{es ? "Perfil foveal ampliado" : "Magnified foveal profile"}
						</span>
						<svg
							viewBox="0 0 220 78"
							role="img"
							aria-label={
								es
									? "Depresión de 0,10 mm; EPR fijo"
									: "0.10 mm depression; fixed RPE"
							}
						>
							<path d="M10 25H210" stroke="#b1c5c3" strokeDasharray="3 4" />
							<path
								data-pit-profile
								d={pit ? PIT_PROFILE_D : "M10 25H210"}
								stroke="#e8b197"
								strokeWidth="2"
								fill="none"
							/>
							<path d="M10 55H210" stroke="#97745d" strokeWidth="5" />
							<text
								x="110"
								y="75"
								textAnchor="middle"
								fill="currentColor"
								fontSize="11"
							>
								{es
									? "Misma escala en ambos ejes · EPR"
									: "Equal axis scales · RPE"}
							</text>
						</svg>
					</div>
				)}
			</div>
			<div className="lens-controls">
				<div className="lens-buttons">
					{stage === "dome" && (
						<>
							<button
								type="button"
								aria-pressed={wireframe}
								onClick={() => setWireframe(true)}
							>
								{es ? "Malla" : "Wireframe"}
							</button>
							<button
								type="button"
								aria-pressed={!wireframe}
								onClick={() => setWireframe(false)}
							>
								{es ? "Sombreado" : "Shaded"}
							</button>
						</>
					)}
					{stage === "landmarks" && (
						<>
							<button
								type="button"
								aria-pressed={pit}
								onClick={() => setPit((v) => !v)}
							>
								{es ? "Depresión foveal" : "Foveal pit"}
							</button>
							<button
								type="button"
								aria-pressed={vessels}
								onClick={() => setVessels((v) => !v)}
							>
								{es ? "Vasos y disco" : "Vessels & disc"}
							</button>
							<button
								type="button"
								aria-pressed={nerve}
								onClick={() => setNerve((v) => !v)}
							>
								{es ? "Nervio óptico" : "Optic nerve"}
							</button>
						</>
					)}
					{stage === "coats" && (
						<>
							<button
								type="button"
								aria-pressed={section}
								onClick={() => setSection((v) => !v)}
							>
								{es ? "Sección" : "Cutaway"}
							</button>
							<button
								type="button"
								aria-pressed={choroid}
								onClick={() => setChoroid((v) => !v)}
							>
								{es ? "Coroides" : "Choroid"}
							</button>
							<button
								type="button"
								aria-pressed={sclera}
								onClick={() => setSclera((v) => !v)}
							>
								{es ? "Esclerótica" : "Sclera"}
							</button>
							<button
								type="button"
								aria-pressed={nerve}
								onClick={() => setNerve((v) => !v)}
							>
								{es ? "Nervio óptico" : "Optic nerve"}
							</button>
						</>
					)}
				</div>
				<p className="lens-note">
					{stage === "dome"
						? es
							? "Malla de la pared retiniana con la abertura nasal para el disco óptico. Arrastra para rotar."
							: "Retinal wall mesh with the nasal opening for the optic disc. Drag to orbit."
						: stage === "landmarks"
							? es
								? "El relieve foveal es geométrico (0,10 mm); la pigmentación macular y vascular son ilustrativas."
								: "The foveal pit is real geometry (0.10 mm); macular pigmentation and vasculature are illustrative."
							: es
								? "Retina (0,30 mm), coroides (0,40 mm) y esclerótica (0,70 mm) compartiendo el canal óptico nasal."
								: "Retina (0.30 mm), choroid (0.40 mm) and sclera (0.70 mm) sharing the nasal optic canal."}
				</p>
			</div>
		</div>
	);
}

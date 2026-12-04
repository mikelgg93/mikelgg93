import "../lens/lens.css";
import "./retina.css";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { CORNEAL_APEX_Z, POSTERIOR_CORNEAL_APEX_Z } from "../eyeDimensions";
import { focusDemand, nearPupil } from "../lens/accommodationCycle";
import {
	assemblyIrisMaterial,
	createAssemblyCornea,
	createAssemblyIris,
	createWallSection,
	updateAssemblyIris,
} from "../lens/anteriorEyeGeometry";
import { createCiliaryApparatus } from "../lens/ciliaryApparatus";
import FocusCue, { updateFocusCue } from "../lens/FocusCue";
import { lensSurfaceZ } from "../lens/lensConstruction";
import { lensShape } from "../lens/lensModel";
import { createLensScene } from "../lens/lensScene";
import { ORA_Z } from "./globeProfile";
import { createPosteriorEye, eyeCoats } from "./posteriorEye";
import { biometry, PIT_DEPTH } from "./retinaAnatomy";
import { CUP_CENTRE_Z, CUP_RADIUS } from "./retinaModel";

const ACCOMMODATIVE_GAIN = 0.88;

export default function RetinaAssembly({
	lang = "en",
}: {
	lang?: "en" | "es";
}) {
	const es = lang === "es",
		mount = useRef<HTMLDivElement>(null),
		viewRef = useRef<ReturnType<typeof createLensScene> | null>(null);
	const cue = useRef<HTMLDivElement>(null),
		acdReadout = useRef<HTMLSpanElement>(null),
		ltReadout = useRef<HTMLSpanElement>(null);
	const [paused, setPaused] = useState(false),
		[near, setNear] = useState(false),
		[section, setSection] = useState(true),
		[error, setError] = useState(false);
	const params = useRef({ section, paused, near });

	useEffect(() => {
		params.current = { section, paused, near };
		viewRef.current?.invalidate();
	}, [section, paused, near]);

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
		view.camera.position.set(34, 20, 18);
		view.controls.target.set(0, 0, -8);

		const posterior = createPosteriorEye();
		view.scene.add(posterior.group);
		const front = new THREE.Group();
		view.scene.add(front);
		const anatomy = createCiliaryApparatus();
		front.add(anatomy.group);
		const irisAppearance = assemblyIrisMaterial();
		const iris = new THREE.Mesh(createAssemblyIris(), irisAppearance.material);
		front.add(iris);
		const corneaGeometry = createAssemblyCornea();
		const corneaMaterial = new THREE.MeshPhysicalMaterial({
			color: 0xeaf6ff,
			transparent: true,
			opacity: 0.24,
			transmission: 0.72,
			ior: 1.376,
			roughness: 0.04,
			metalness: 0,
			clearcoat: 1,
			clearcoatRoughness: 0.04,
			thickness: 0.55,
			depthWrite: false,
			side: THREE.DoubleSide,
		});
		const cornea = new THREE.Mesh(corneaGeometry, corneaMaterial);
		front.add(cornea);
		const corneaCapMaterial = new THREE.MeshStandardMaterial({
			color: 0xd9eef7,
			transparent: true,
			opacity: 0.45,
			roughness: 0.25,
			metalness: 0,
			depthWrite: false,
			side: THREE.DoubleSide,
		});
		const corneaCap = createWallSection(corneaGeometry, corneaCapMaterial);
		front.add(corneaCap);

		const cut = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)];
		const vitreousAnteriorClip = new THREE.Plane(
			new THREE.Vector3(0, 0, -1),
			ORA_Z,
		);
		const vitreousMaterial = new THREE.MeshPhysicalMaterial({
			color: 0xbce6ea,
			transparent: true,
			opacity: 0.045,
			roughness: 0.15,
			metalness: 0,
			clearcoat: 0.4,
			depthWrite: false,
			side: THREE.FrontSide,
			clippingPlanes: [cut[0]!, vitreousAnteriorClip],
		});
		const vitreous = new THREE.Mesh(
			new THREE.SphereGeometry(CUP_RADIUS - 0.14, 48, 32),
			vitreousMaterial,
		);
		vitreous.position.set(0, 0, CUP_CENTRE_Z);
		view.scene.add(vitreous);

		let elapsed = 0,
			accommodation = 0,
			pupil = 5.8;
		view.onReset(() => {
			elapsed = 0;
			accommodation = 0;
			pupil = 5.8;
			params.current = { section: true, paused: false, near: false };
			setSection(true);
			setPaused(false);
			setNear(false);
			view.setPose([34, 20, 18], [0, 0, -8]);
		});

		let previous: boolean | undefined,
			prevAcd = "",
			prevLt = "";
		view.start((dt, reduced) => {
			const p = params.current;
			const fov = view.camera.aspect < 1.2 ? 47 : 35;
			if (view.camera.fov !== fov) {
				view.camera.fov = fov;
				view.camera.updateProjectionMatrix();
			}
			corneaCap.visible = p.section;
			posterior.update(p.section, {
				choroid: true,
				sclera: true,
				nerve: true,
			});
			if (!p.paused && !reduced) elapsed += dt;
			const demand = reduced ? (p.near ? 6 : 0) : focusDemand(elapsed);
			const targetAccommodation = demand * ACCOMMODATIVE_GAIN;
			if (!p.paused || reduced) {
				accommodation +=
					(targetAccommodation - accommodation) *
					(reduced ? 1 : 1 - Math.exp(-dt / 0.25));
				pupil +=
					(nearPupil(accommodation) - pupil) *
					(reduced ? 1 : 1 - Math.exp(-dt / 0.35));
			}
			anatomy.update(accommodation, p.section, false);
			updateAssemblyIris(iris.geometry, pupil, accommodation);
			irisAppearance.pupil.value = pupil / 2;
			updateFocusCue(cue.current, demand, accommodation);

			const shape = lensShape(accommodation);
			const acd =
				POSTERIOR_CORNEAL_APEX_Z - (shape.thickness * lensSurfaceZ(0)) / 2;
			const acdText = `ACD ${acd.toFixed(2)} mm`;
			if (acdReadout.current && acdText !== prevAcd) {
				prevAcd = acdText;
				acdReadout.current.textContent = acdText;
			}
			const ltText = `LT ${shape.thickness.toFixed(2)} mm`;
			if (ltReadout.current && ltText !== prevLt) {
				prevLt = ltText;
				ltReadout.current.textContent = ltText;
			}

			if (p.section !== previous) {
				for (const material of [iris.material, cornea.material]) {
					material.clippingPlanes = p.section ? cut : [];
					material.needsUpdate = true;
				}
				vitreousMaterial.clippingPlanes = p.section
					? [cut[0]!, vitreousAnteriorClip]
					: [vitreousAnteriorClip];
				vitreousMaterial.needsUpdate = true;
				previous = p.section;
			}

			return {
				animating: !reduced && !p.paused,
				state: {
					model: "Schematic anatomical assembly",
					section: p.section,
					cornealApexZ: CORNEAL_APEX_Z,
					retinalPoleZ: CUP_CENTRE_Z - CUP_RADIUS - PIT_DEPTH,
					biometry: {
						...biometry,
						lt: shape.thickness,
						acd,
					},
					accommodation,
					pupilDiameter: pupil,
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
				<strong>
					{es
						? "El ojo completo: óptica y retina"
						: "The assembled eye: optics and retina"}
				</strong>
				<span className="lens-muted">
					{es
						? "Composición anatómica esquemática"
						: "Schematic anatomical assembly"}
				</span>
			</div>
			<div
				className="lens-scene"
				ref={mount}
				role="group"
				aria-label={
					es
						? "Ojo esquemático completo con córnea, iris, cristalino, retina, coroides, esclerótica y nervio óptico"
						: "Assembled schematic eye with cornea, iris, lens, retina, choroid, sclera and optic nerve"
				}
			>
				{error && (
					<p role="status">
						{es ? "WebGL no está disponible." : "WebGL is unavailable."}
					</p>
				)}
				<FocusCue
					cueRef={cue}
					lang={lang}
					paused={paused}
					onPause={() => setPaused((p) => !p)}
					near={near}
					onNear={() => setNear((n) => !n)}
				/>
				<p className="retina-camera">
					{es
						? "Arrastra o enfoca el lienzo y usa las flechas para girar"
						: "Drag, or focus the canvas and use arrow keys to rotate"}
				</p>
			</div>
			<details className="retina-model-details">
				<summary>
					{es
						? "Anatomía y dimensiones del modelo"
						: "Model anatomy and dimensions"}
				</summary>
				<ul
					className="retina-bands retina-coat-key"
					aria-label={es ? "Clave de colores" : "Colour key"}
				>
					{eyeCoats.map((coat) => (
						<li key={coat.key}>
							<span
								className="retina-dot"
								style={{ background: coat.color }}
								aria-hidden="true"
							/>
							{es ? coat.es : coat.en}
						</li>
					))}
					<li>
						<span
							className="retina-dot"
							style={{ background: "#e4bc79" }}
							aria-hidden="true"
						/>
						{es ? "Nervio óptico" : "Optic nerve"}
					</li>
				</ul>
				<div
					className="retina-readouts"
					role="group"
					aria-label={es ? "Dimensiones del modelo" : "Model dimensions"}
				>
					<span>CCT {biometry.cct.toFixed(2)} mm</span>
					<span ref={acdReadout}>ACD {biometry.acd.toFixed(2)} mm</span>
					<span ref={ltReadout}>LT {biometry.lt.toFixed(2)} mm</span>
					<span>AXL → RPE {biometry.axl.toFixed(2)} mm</span>
				</div>
			</details>
			<div className="lens-controls">
				<div className="lens-buttons">
					<button
						type="button"
						aria-pressed={section}
						onClick={() => setSection(true)}
					>
						{es ? "Sección" : "Cutaway"}
					</button>
					<button
						type="button"
						aria-pressed={!section}
						onClick={() => setSection(false)}
					>
						{es ? "Ojo completo" : "Whole eye"}
					</button>
				</div>
				<p className="lens-note">
					{es
						? "Acomodación y miosis próxima ilustrativas (ganancia 0,88). ACD interna y LT cambian con el enfoque; AXL termina en el EPR."
						: "Illustrative accommodation and near miosis (0.88 gain). Internal ACD and LT follow focus; AXL ends at the RPE."}
				</p>
			</div>
		</div>
	);
}

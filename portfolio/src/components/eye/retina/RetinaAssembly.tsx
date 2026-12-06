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
import { rayHeight, retinalFocus } from "./retinalFocus";
import { CUP_CENTRE_Z, CUP_RADIUS } from "./retinaModel";

const ACCOMMODATIVE_GAIN = 0.88;
const CONE_SEGMENTS = 32;

function createFocusConeGeometry() {
	const positions = new Float32Array(3 * (CONE_SEGMENTS + 1) * 3);
	const indices: number[] = [];
	const stride = CONE_SEGMENTS + 1;
	for (let band = 0; band < 2; band++) {
		for (let j = 0; j < CONE_SEGMENTS; j++) {
			const a = band * stride + j;
			const b = a + 1;
			const c = (band + 1) * stride + j;
			const d = c + 1;
			indices.push(a, c, b, b, c, d);
		}
	}
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
	geometry.setIndex(indices);
	return { geometry, positions };
}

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
		[raysOn, setRaysOn] = useState(true),
		[error, setError] = useState(false);
	const params = useRef({ section, paused, near, raysOn });

	useEffect(() => {
		params.current = { section, paused, near, raysOn };
		viewRef.current?.invalidate();
	}, [section, paused, near, raysOn]);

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

		const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
		const cut = [cutPlane];
		iris.material.clippingPlanes = cut;

		const corneaGeometry = createAssemblyCornea();
		const corneaMaterial = new THREE.MeshPhysicalMaterial({
			color: 0xeaf6ff,
			transparent: true,
			opacity: 0.24,
			ior: 1.376,
			roughness: 0.05,
			metalness: 0,
			clearcoat: 1,
			clearcoatRoughness: 0.04,
			depthWrite: false,
			side: THREE.DoubleSide,
			clippingPlanes: cut,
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
			clippingPlanes: [cutPlane, vitreousAnteriorClip],
		});
		const vitreous = new THREE.Mesh(
			new THREE.SphereGeometry(CUP_RADIUS - 0.14, 48, 32),
			vitreousMaterial,
		);
		vitreous.position.set(0, 0, CUP_CENTRE_Z);
		view.scene.add(vitreous);

		// 3D light rays, translucent focus cone and foveal blur disc (no 2D schematic inset)
		const raysGeometry = new THREE.BufferGeometry();
		const rayPositions = new Float32Array(8 * 2 * 3);
		raysGeometry.setAttribute(
			"position",
			new THREE.BufferAttribute(rayPositions, 3),
		);
		const rays = new THREE.LineSegments(
			raysGeometry,
			new THREE.LineBasicMaterial({
				color: 0xe4bc79,
				transparent: true,
				opacity: 0.72,
			}),
		);
		rays.frustumCulled = false;
		view.scene.add(rays);

		const { geometry: coneGeometry, positions: conePositions } =
			createFocusConeGeometry();
		const focusCone = new THREE.Mesh(
			coneGeometry,
			new THREE.MeshBasicMaterial({
				color: 0xe4bc79,
				transparent: true,
				opacity: 0.13,
				depthWrite: false,
				side: THREE.DoubleSide,
			}),
		);
		focusCone.frustumCulled = false;
		view.scene.add(focusCone);

		const blurDiscMaterial = new THREE.MeshBasicMaterial({
			color: 0xf5dbb0,
			transparent: true,
			opacity: 0.85,
			depthWrite: false,
			side: THREE.DoubleSide,
		});
		const blurDisc = new THREE.Mesh(
			new THREE.CircleGeometry(1, 32),
			blurDiscMaterial,
		);
		blurDisc.renderOrder = 4;
		view.scene.add(blurDisc);

		let elapsed = 0,
			accommodation = 0,
			pupil = 5.8;
		view.onReset(() => {
			elapsed = 0;
			accommodation = 0;
			pupil = 5.8;
			params.current = {
				section: true,
				paused: false,
				near: false,
				raysOn: true,
			};
			setSection(true);
			setPaused(false);
			setNear(false);
			setRaysOn(true);
		});

		let previousSection: boolean | undefined,
			prevAcd = "",
			prevLt = "";
		view.start((dt, reduced) => {
			const p = params.current;
			const fov = view.camera.aspect < 1.2 ? 47 : 35;
			if (view.camera.fov !== fov) {
				view.camera.fov = fov;
				view.camera.updateProjectionMatrix();
			}
			if (p.section !== previousSection) {
				corneaCap.visible = p.section;
				cutPlane.constant = p.section ? 0 : 1e4;
				posterior.update(p.section, {
					choroid: true,
					sclera: true,
					nerve: true,
				});
				previousSection = p.section;
			}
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

			const showRays = p.raysOn && p.section;
			rays.visible = showRays;
			focusCone.visible = showRays;
			blurDisc.visible = showRays;
			const optical = showRays ? retinalFocus(demand, accommodation) : null;
			if (showRays && optical) {
				const startZ = -3;
				const retinalSurfaceZ = CUP_CENTRE_Z - CUP_RADIUS - PIT_DEPTH;
				const r = pupil / 2;
				for (let i = 0; i < 8; i++) {
					const angle = (i * Math.PI * 2) / 8,
						cos = Math.cos(angle),
						sin = Math.sin(angle),
						startHeight = rayHeight(r, startZ, optical);
					const endHeight = rayHeight(r, retinalSurfaceZ, optical);
					const offset = i * 6;
					rayPositions[offset] = startHeight * cos;
					rayPositions[offset + 1] = startHeight * sin;
					rayPositions[offset + 2] = startZ;
					rayPositions[offset + 3] = endHeight * cos;
					rayPositions[offset + 4] = endHeight * sin;
					rayPositions[offset + 5] = retinalSurfaceZ;
				}
				raysGeometry.attributes.position!.needsUpdate = true;
				const waistZ = THREE.MathUtils.clamp(
					optical.focusZ,
					retinalSurfaceZ,
					startZ,
				);
				const ringZ = [startZ, waistZ, retinalSurfaceZ];
				const ringR = [
					Math.abs(rayHeight(r, startZ, optical)),
					Math.abs(rayHeight(r, waistZ, optical)),
					Math.abs(rayHeight(r, retinalSurfaceZ, optical)),
				];
				const stride = CONE_SEGMENTS + 1;
				for (let ring = 0; ring < 3; ring++) {
					const radius = ringR[ring]!;
					const z = ringZ[ring]!;
					for (let j = 0; j <= CONE_SEGMENTS; j++) {
						const angle = (j * Math.PI * 2) / CONE_SEGMENTS;
						const idx = (ring * stride + j) * 3;
						conePositions[idx] = radius * Math.cos(angle);
						conePositions[idx + 1] = radius * Math.sin(angle);
						conePositions[idx + 2] = z;
					}
				}
				coneGeometry.attributes.position!.needsUpdate = true;
				const blurRadius = Math.max(
					0.06,
					Math.abs(rayHeight(r, retinalSurfaceZ, optical)),
				);
				blurDisc.position.set(0, 0, retinalSurfaceZ + 0.04);
				blurDisc.scale.set(blurRadius, blurRadius, 1);
				blurDiscMaterial.depthTest = false;
				blurDisc.renderOrder = 12;
				blurDiscMaterial.opacity = THREE.MathUtils.clamp(
					0.85 * (0.06 / blurRadius) ** 0.75,
					0.16,
					0.85,
				);
			}

			return {
				animating: !reduced && !p.paused,
				state: {
					model: "Schematic anatomical assembly",
					section: p.section,
					raysOn: p.raysOn,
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
					<span>
						AXL → {es ? "EPR" : "RPE"} {biometry.axl.toFixed(2)} mm
					</span>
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
					{section && (
						<button
							type="button"
							aria-pressed={raysOn}
							onClick={() => setRaysOn((r) => !r)}
						>
							{es ? "Rayos de luz" : "Light rays"}
						</button>
					)}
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

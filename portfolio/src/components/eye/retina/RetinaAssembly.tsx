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
import RetinalFocusInset, {
	updateRetinalFocusInset,
} from "./RetinalFocusInset";
import { biometry, PIT_DEPTH, retinalLandmarks } from "./retinaAnatomy";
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
		markers = useRef<(HTMLSpanElement | null)[]>([]),
		viewRef = useRef<ReturnType<typeof createLensScene> | null>(null);
	const focusInset = useRef<HTMLDivElement>(null);
	const cue = useRef<HTMLDivElement>(null),
		acdReadout = useRef<HTMLSpanElement>(null),
		ltReadout = useRef<HTMLSpanElement>(null);
	const [paused, setPaused] = useState(false),
		[near, setNear] = useState(false),
		[focus, setFocus] = useState(false);
	const [section, setSection] = useState(true),
		[anterior, setAnterior] = useState(true),
		[choroid, setChoroid] = useState(true),
		[sclera, setSclera] = useState(true),
		[error, setError] = useState(false);
	const opticalRef = useRef({ demand: 0, accommodation: 0, pupil: 5.8 });
	const params = useRef({
		section,
		anterior,
		choroid,
		sclera,
		paused,
		near,
		focus,
	});
	useEffect(() => {
		params.current = {
			section,
			anterior,
			choroid,
			sclera,
			paused,
			near,
			focus,
		};
		viewRef.current?.invalidate();
	}, [section, anterior, choroid, sclera, paused, near, focus]);
	useEffect(() => {
		if (!focus || !focusInset.current) return;
		const reduced =
			typeof window !== "undefined" &&
			window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const currentDemand = reduced ? (near ? 6 : 0) : opticalRef.current.demand;
		const currentAccommodation = reduced
			? currentDemand * ACCOMMODATIVE_GAIN
			: opticalRef.current.accommodation;
		const currentPupil = reduced
			? nearPupil(currentAccommodation)
			: opticalRef.current.pupil;
		updateRetinalFocusInset(
			focusInset.current,
			retinalFocus(currentDemand, currentAccommodation),
			currentPupil,
		);
	}, [focus, near, paused]);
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
		const posteriorFill = new THREE.DirectionalLight("#dce8f6", 0.75);
		posteriorFill.position.set(12, -5, -24);
		view.scene.add(posteriorFill);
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
				opacity: 0.65,
			}),
		);
		const { geometry: coneGeometry, positions: conePositions } =
			createFocusConeGeometry();
		const focusCone = new THREE.Mesh(
			coneGeometry,
			new THREE.MeshBasicMaterial({
				color: 0xe4bc79,
				transparent: true,
				opacity: 0.14,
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
		const principalGeometry = new THREE.BufferGeometry().setFromPoints(
			Array.from(
				{ length: 65 },
				(_, i) =>
					new THREE.Vector3(
						3 * Math.cos((i * Math.PI) / 32),
						3 * Math.sin((i * Math.PI) / 32),
						retinalFocus(0, 0).principalZ,
					),
			),
		);
		const principalPlane = new THREE.Line(
			principalGeometry,
			new THREE.LineDashedMaterial({
				color: 0xc6b1e7,
				depthTest: false,
				depthWrite: false,
				dashSize: 0.35,
				gapSize: 0.2,
			}),
		);
		principalPlane.computeLineDistances();
		principalPlane.renderOrder = 5;
		view.scene.add(principalPlane);
		rays.frustumCulled = false;
		view.scene.add(rays);
		let elapsed = 0,
			accommodation = 0,
			pupil = 5.8;
		view.onReset(() => {
			elapsed = 0;
			accommodation = 0;
			pupil = 5.8;
			opticalRef.current = { demand: 0, accommodation: 0, pupil: 5.8 };
			params.current = {
				section: true,
				anterior: true,
				choroid: true,
				sclera: true,
				paused: false,
				near: false,
				focus: false,
			};
			setSection(true);
			setAnterior(true);
			setChoroid(true);
			setSclera(true);
			setPaused(false);
			setNear(false);
			setFocus(false);
		});
		let previous: boolean | undefined,
			prevAcd = "",
			prevLt = "";
		const projected = new THREE.Vector3();
		view.start((dt, reduced) => {
			const p = params.current;
			const fov = view.camera.aspect < 1.2 ? 47 : 35;
			if (view.camera.fov !== fov) {
				view.camera.fov = fov;
				view.camera.updateProjectionMatrix();
			}
			front.visible = p.anterior;
			vitreous.visible = p.anterior;
			corneaCap.visible = p.section;
			posterior.update(p.section, {
				choroid: p.choroid,
				sclera: p.sclera,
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
			opticalRef.current = { demand, accommodation, pupil };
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
			const optical = p.focus ? retinalFocus(demand, accommodation) : null;
			rays.visible = p.focus;
			focusCone.visible = p.focus;
			blurDisc.visible = p.focus;
			principalPlane.visible = p.focus;
			if (p.focus && optical) {
				updateRetinalFocusInset(focusInset.current, optical, pupil);
				const r = pupil / 2;
				for (let i = 0; i < 8; i++) {
					const angle = (i * Math.PI * 2) / 8,
						cos = Math.cos(angle),
						sin = Math.sin(angle),
						z = -3,
						startHeight = rayHeight(r, z, optical);
					const endZ = optical.retinalZ,
						endHeight = rayHeight(r, endZ, optical);
					const offset = i * 6;
					rayPositions[offset] = startHeight * cos;
					rayPositions[offset + 1] = startHeight * sin;
					rayPositions[offset + 2] = z;
					rayPositions[offset + 3] = endHeight * cos;
					rayPositions[offset + 4] = endHeight * sin;
					rayPositions[offset + 5] = endZ;
				}
				raysGeometry.attributes.position!.needsUpdate = true;
				const waistZ = THREE.MathUtils.clamp(
					optical.focusZ,
					optical.retinalZ,
					optical.principalZ,
				);
				const ringZ = [optical.principalZ, waistZ, optical.retinalZ];
				const ringR = [
					r,
					Math.abs(rayHeight(r, waistZ, optical)),
					Math.abs(rayHeight(r, optical.retinalZ, optical)),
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
					Math.abs(rayHeight(r, optical.retinalZ, optical)),
				);
				blurDisc.position.set(0, 0, optical.retinalZ + 0.04);
				blurDisc.scale.set(blurRadius, blurRadius, 1);
				blurDiscMaterial.opacity = THREE.MathUtils.clamp(
					0.85 * (0.06 / blurRadius) ** 0.75,
					0.16,
					0.85,
				);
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
				afterRender() {
					retinalLandmarks.forEach((landmark, i) => {
						const marker = markers.current[i];
						if (!marker) return;
						const v = projected.copy(landmark.point).project(view.camera);
						const show =
							!p.anterior &&
							!p.section &&
							!p.sclera &&
							view.camera.position.z > CUP_CENTRE_Z &&
							Math.abs(v.x) < 0.94 &&
							Math.abs(v.y) < 0.9 &&
							Math.abs(v.z) < 1;
						marker.hidden = !show;
						marker.style.left = `${(v.x + 1) * 50}%`;
						marker.style.top = `${(1 - v.y) * 50}%`;
					});
				},
				state: {
					model: "Schematic anatomical assembly, no coupled ray tracing",
					section: p.section,
					anterior: p.anterior,
					choroid: p.choroid,
					sclera: p.sclera,
					nerve: true,
					cornealApexZ: CORNEAL_APEX_Z,
					retinalPoleZ: CUP_CENTRE_Z - CUP_RADIUS - PIT_DEPTH,
					biometry: {
						...biometry,
						lt: shape.thickness,
						acd,
					},
					accommodation,
					pupilDiameter: pupil,
					focus: optical,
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
						? "La retina encuentra al resto del ojo"
						: "The retina meets the rest of the eye"}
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
						? "Ojo esquemático con fóvea, mácula, vasos retinianos, coroides, esclerótica y nervio óptico"
						: "Schematic eye with fovea, macula, retinal vessels, choroid, sclera and optic nerve"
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
				{retinalLandmarks.map((landmark, i) => (
					<span
						key={landmark.en}
						ref={(node) => {
							markers.current[i] = node;
						}}
						className="retina-landmark"
						hidden
						aria-hidden="true"
					>
						{i + 1}
					</span>
				))}
				<p className="retina-camera">
					{es
						? "Arrastra o enfoca el lienzo y usa las flechas para girar"
						: "Drag, or focus the canvas and use arrow keys to rotate"}
				</p>
			</div>
			{!anterior && (
				<p className="retina-reading">
					{retinalLandmarks
						.map((landmark, i) => `${i + 1}. ${es ? landmark.es : landmark.en}`)
						.join(" · ")}
				</p>
			)}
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
					{(
						[
							["section", es ? "Sección" : "Cutaway"],
							["retina", es ? "Retina" : "Retina"],
							["whole", es ? "Ojo completo" : "Whole eye"],
						] as const
					).map(([mode, label]) => {
						const active =
							(mode === "retina" && !anterior) ||
							(mode === "section" && anterior && section) ||
							(mode === "whole" && anterior && !section);
						return (
							<button
								key={mode}
								type="button"
								aria-pressed={active}
								onClick={() => {
									const retinal = mode === "retina";
									setSection(mode === "section");
									setAnterior(!retinal);
									setChoroid(!retinal);
									setSclera(!retinal);
									const view = viewRef.current;
									if (view) {
										view.setPose(retinal ? [6, 2, 38] : [34, 20, 18], [
											0,
											0,
											retinal ? -12 : -8,
										]);
									}
								}}
							>
								{label}
							</button>
						);
					})}
					<button
						type="button"
						aria-pressed={focus}
						onClick={() => setFocus((f) => !f)}
					>
						{es ? "Enfoque de ojo reducido" : "Reduced-eye focus"}
					</button>
				</div>
				{focus && <RetinalFocusInset root={focusInset} lang={lang} />}
				{focus && (
					<p className="lens-note">
						{es
							? "El aro violeta marca el plano principal equivalente de un ojo reducido de 60 D (n = 4/3). Los rayos dorados muestran su convergencia en el vítreo: no se calculan a través de la córnea o el cristalino dibujados."
							: "The violet ring marks the equivalent principal plane of a 60 D reduced eye (n = 4/3). Gold rays show its convergence in the vitreous; they are not calculated through the displayed cornea or lens."}
					</p>
				)}
				<p className="lens-note">
					{es
						? "Acomodación y miosis próxima ilustrativas, con un retraso acomodativo en estado estacionario del 12 % (ganancia 0,88). ACD interna y LT cambian con la animación; AXL termina en el EPR. Dimensiones elegidas, no biometría clínica."
						: "Illustrative accommodation and near miosis, with a 12% steady-state accommodative lag (0.88 gain). Internal ACD and LT follow the animation; AXL ends at the RPE. Chosen dimensions, not clinical biometry."}
				</p>
			</div>
		</div>
	);
}

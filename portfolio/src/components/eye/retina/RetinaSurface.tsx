import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import LensDivider from "../lens/LensDivider";
import { createLensScene } from "../lens/lensScene";
import { createPosteriorEye, eyeCoats } from "./posteriorEye";
import {
	CANAL_ANGLE,
	DISC_ANGLE,
	innerRetinalRadius,
	RETINAL_WALL,
} from "./retinaAnatomy";
import { CUP_CENTRE_Z, CUP_RADIUS } from "./retinaModel";
import "../lens/lens.css";
import "./retina.css";

export type SurfaceStage = "mesh" | "material" | "fovea" | "vessels" | "coats";

function createDomeWireframe(rings = 28, sectors = 48) {
	const group = new THREE.Group();
	const centre = new THREE.Vector3(0, 0, CUP_CENTRE_Z);
	const axis = new THREE.Vector3(
		Math.sin(DISC_ANGLE),
		0,
		-Math.cos(DISC_ANGLE),
	);
	const tangent = new THREE.Vector3(
		Math.cos(DISC_ANGLE),
		0,
		Math.sin(DISC_ANGLE),
	);
	const maxZ = -Math.cos(Math.PI * 0.49);

	// Precompute each meridian's end angle so the cup stops at the same rim
	// while keeping the nasal optic nerve opening (CANAL_ANGLE) cleanly hollow.
	const gridPoints: [number, number, number][][] = [];
	const radial = new THREE.Vector3();
	const dir = new THREE.Vector3();
	for (let s = 0; s < sectors; s++) {
		const phi = (s / sectors) * Math.PI * 2;
		radial.copy(tangent).multiplyScalar(Math.cos(phi));
		radial.y = Math.sin(phi);
		let low = CANAL_ANGLE;
		let high = Math.PI;
		for (let k = 0; k < 24; k++) {
			const mid = (low + high) / 2;
			if (axis.z * Math.cos(mid) + radial.z * Math.sin(mid) < maxZ) low = mid;
			else high = mid;
		}
		const endAngle = (low + high) / 2;
		const meridian: [number, number, number][] = [];
		for (let r = 0; r <= rings; r++) {
			const angle = THREE.MathUtils.lerp(CANAL_ANGLE, endAngle, r / rings);
			dir
				.copy(axis)
				.multiplyScalar(Math.cos(angle))
				.addScaledVector(radial, Math.sin(angle));
			meridian.push([
				centre.x + dir.x * CUP_RADIUS,
				centre.y + dir.y * CUP_RADIUS,
				centre.z + dir.z * CUP_RADIUS,
			]);
		}
		gridPoints.push(meridian);
	}

	const linePositions: number[] = [];
	for (let r = 0; r <= rings; r++) {
		for (let s = 0; s < sectors; s++) {
			const a = gridPoints[s]![r]!;
			const b = gridPoints[(s + 1) % sectors]![r]!;
			linePositions.push(...a, ...b);
		}
	}
	for (let s = 0; s < sectors; s++) {
		for (let r = 0; r < rings; r++) {
			const a = gridPoints[s]![r]!;
			const b = gridPoints[s]![r + 1]!;
			linePositions.push(...a, ...b);
		}
	}
	const lineGeo = new THREE.BufferGeometry();
	lineGeo.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(linePositions, 3),
	);
	group.add(
		new THREE.LineSegments(
			lineGeo,
			new THREE.LineBasicMaterial({
				color: "#a8cbc6",
				transparent: true,
				opacity: 0.7,
			}),
		),
	);

	// Subtle translucent backing so the concave shape and nasal opening read cleanly in 3D
	const positions: number[] = [];
	const indices: number[] = [];
	for (let r = 0; r <= rings; r++) {
		for (let s = 0; s < sectors; s++) {
			positions.push(...gridPoints[s]![r]!);
		}
	}
	for (let r = 0; r < rings; r++) {
		for (let s = 0; s < sectors; s++) {
			const sNext = (s + 1) % sectors;
			const a = r * sectors + s;
			const b = r * sectors + sNext;
			const c = (r + 1) * sectors + s;
			const d = (r + 1) * sectors + sNext;
			indices.push(a, c, b, b, c, d);
		}
	}
	const shellGeo = new THREE.BufferGeometry();
	shellGeo.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(positions, 3),
	);
	shellGeo.setIndex(indices);
	shellGeo.computeVertexNormals();
	group.add(
		new THREE.Mesh(
			shellGeo,
			new THREE.MeshStandardMaterial({
				color: "#163536",
				roughness: 0.9,
				metalness: 0,
				transparent: true,
				opacity: 0.42,
				side: THREE.DoubleSide,
				depthWrite: false,
			}),
		),
	);
	return group;
}

const PIT_PROFILE_D = Array.from({ length: 81 }, (_, i) => {
	const x = -1 + i / 40;
	return `${i ? "L" : "M"}${110 + x * 100},${25 + 10 * Math.exp(-((x / 0.65) ** 2))}`;
}).join(" ");

const INITIAL_REVEAL = 0.5;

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
	const split = useRef(INITIAL_REVEAL);
	const [reveal, setReveal] = useState(INITIAL_REVEAL);
	const [error, setError] = useState(false);
	const isSplit = stage === "mesh";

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
			stage === "coats"
				? [30, 22, 22]
				: stage === "vessels"
					? [12, 6, 36]
					: [8, 5, 38];
		const defaultTarget: [number, number, number] =
			stage === "coats" ? [0, 0, -10] : [0, 0, -12];
		view.camera.position.set(...defaultEye);
		view.controls.target.set(...defaultTarget);

		const wireGroup = isSplit ? createDomeWireframe(28, 48) : null;
		if (wireGroup) view.scene.add(wireGroup);

		const eye = createPosteriorEye({ lesson: stage !== "coats" });
		view.scene.add(eye.group);

		const mesh = eye.group.getObjectByName("retina")!.children[0] as THREE.Mesh<
			THREE.BufferGeometry,
			THREE.MeshPhysicalMaterial
		>;
		const hasPit =
			stage === "fovea" || stage === "vessels" || stage === "coats";
		if (!hasPit) {
			const geometry = mesh.geometry;
			const position = geometry.getAttribute("position");
			const v = new THREE.Vector3();
			const direction = new THREE.Vector3();
			for (let i = 0; i < position.count; i++) {
				v.fromBufferAttribute(position, i);
				v.z -= CUP_CENTRE_Z;
				const r = v.length();
				const inner = innerRetinalRadius(direction.copy(v).normalize());
				const weight = THREE.MathUtils.clamp(
					(CUP_RADIUS + RETINAL_WALL - r) / (CUP_RADIUS + RETINAL_WALL - inner),
					0,
					1,
				);
				if (r > 1e-6) {
					v.multiplyScalar((r - (inner - CUP_RADIUS) * weight) / r);
				}
				position.setXYZ(i, v.x, v.y, v.z + CUP_CENTRE_Z);
			}
			position.needsUpdate = true;
			geometry.computeVertexNormals();
			geometry.computeBoundingSphere();
		}

		mesh.material.wireframe = false;
		mesh.material.vertexColors = true;
		mesh.material.color.set("#ffffff");
		mesh.material.needsUpdate = true;

		const isCoats = stage === "coats";
		const hasVessels = stage === "vessels" || stage === "coats";
		const hasNerve = stage === "vessels" || stage === "coats";
		eye.update(
			isCoats,
			{
				choroid: isCoats,
				sclera: isCoats,
				nerve: hasNerve,
			},
			hasVessels,
		);

		const renderSize = new THREE.Vector2();
		view.onReset(() => {
			if (isSplit) {
				split.current = INITIAL_REVEAL;
				setReveal(INITIAL_REVEAL);
			}
			view.setPose(defaultEye, defaultTarget);
			view.invalidate();
		});

		view.start(() => {
			if (wireGroup) {
				eye.group.visible = split.current !== 1;
				wireGroup.visible = split.current === 1;
			}
			return {
				state: {
					model: `Retinal surface step: ${stage}`,
					stage,
					...(isSplit ? { meshReveal: split.current } : {}),
				},
				animating: false,
				...(wireGroup
					? {
							afterRender: () => {
								if (split.current <= 0 || split.current >= 1) return;
								eye.group.visible = false;
								wireGroup.visible = true;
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
									eye.group.visible = true;
									wireGroup.visible = false;
								}
							},
						}
					: {}),
			};
		});

		return () => {
			viewRef.current = null;
			view.dispose();
		};
	}, [lang, stage, isSplit]);

	const title =
		stage === "mesh"
			? es
				? "De la malla retiniana al material"
				: "From retinal dome mesh to material"
			: stage === "material"
				? es
					? "Material y pigmentación macular"
					: "Material and macular pigmentation"
				: stage === "fovea"
					? es
						? "Relieve foveal"
						: "Foveal relief"
					: stage === "vessels"
						? es
							? "Vasos retinianos, disco y nervio óptico"
							: "Retinal vessels, optic disc and nerve"
						: es
							? "Cubiertas de soporte en sección"
							: "Supporting coats in cutaway";

	const note =
		stage === "mesh"
			? es
				? "Desliza el divisor para comparar la malla alámbrica (con su abertura nasal para el disco óptico) frente a la pigmentación del fondo de ojo y la mácula."
				: "Drag the divider to compare the wireframe dome (with its nasal optic-disc opening) against the shaded fundus and darker central macula."
			: stage === "material"
				? es
					? "Pigmentación ilustrativa del fondo de ojo con la mácula oscurecida en el polo posterior."
					: "Illustrative fundus pigmentation with the darker macula at the posterior pole."
				: stage === "fovea"
					? es
						? "Depresión geométrica de 0,10 mm en la cara interna mientras el EPR permanece fijo."
						: "0.10 mm geometric depression on the inner surface while the RPE boundary stays fixed."
					: stage === "vessels"
						? es
							? "Arcadas vasculares rodeando la zona avascular foveal y emergiendo de la copa del disco óptico."
							: "Vascular arcades curving around the foveal avascular zone and emerging from the optic cup."
						: es
							? "Corte horizontal con retina (0,30 mm), coroides (0,40 mm) y esclerótica (0,70 mm) compartiendo el canal óptico."
							: "Horizontal cutaway showing retina (0.30 mm), choroid (0.40 mm) and sclera (0.70 mm) sharing the optic canal.";

	return (
		<div className="lens-demo retina-demo">
			<div className="lens-heading">
				<strong>{title}</strong>
			</div>
			<div
				className={
					isSplit ? "lens-animated-scene lens-surface-comparison" : undefined
				}
			>
				<div className="lens-scene" ref={mount} role="group" aria-label={title}>
					{error && (
						<p role="status">
							{es ? "WebGL no está disponible." : "WebGL is unavailable."}
						</p>
					)}
					{stage === "fovea" && (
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
									d={PIT_PROFILE_D}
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
				{isSplit && (
					<>
						<div className="lens-comparison-labels">
							<span>{es ? "Malla" : "Mesh"}</span>
							<span>{es ? "Material" : "Material"}</span>
						</div>
						<LensDivider
							value={reveal}
							label={
								es
									? "Comparar malla y material retiniano"
									: "Compare retinal mesh and material"
							}
							onChange={(next) => {
								split.current = next;
								setReveal(next);
								viewRef.current?.invalidate();
							}}
						/>
					</>
				)}
			</div>
			<div className="lens-controls">
				{stage === "coats" && (
					<ul
						className="retina-bands retina-coat-key"
						aria-label={es ? "Clave de cubiertas" : "Coat key"}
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
				)}
				<p className="lens-note">{note}</p>
			</div>
		</div>
	);
}

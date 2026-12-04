import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createLensScene } from "../lens/lensScene";
import { createPosteriorEye, eyeCoats } from "./posteriorEye";
import { innerRetinalRadius, RETINAL_WALL } from "./retinaAnatomy";
import { CUP_CENTRE_Z, CUP_RADIUS, cupPoint } from "./retinaModel";
import "../lens/lens.css";
import "./retina.css";

export type SurfaceStage = "mesh" | "material" | "fovea" | "vessels" | "coats";

function createDomeWireframe(rings = 16, sectors = 32) {
	const group = new THREE.Group();
	// Crisp quad-grid lines (concentric rings + radial meridians) without diagonal clutter
	const linePositions: number[] = [];
	const pt = (r: number, s: number) =>
		cupPoint(r / rings, (s / sectors) * Math.PI * 2, 1);
	for (let r = 1; r <= rings; r++) {
		for (let s = 0; s < sectors; s++) {
			const a = pt(r, s);
			const b = pt(r, (s + 1) % sectors);
			linePositions.push(...a, ...b);
		}
	}
	for (let s = 0; s < sectors; s++) {
		for (let r = 0; r < rings; r++) {
			const a = pt(r, s);
			const b = pt(r + 1, s);
			linePositions.push(...a, ...b);
		}
	}
	const lineGeo = new THREE.BufferGeometry();
	lineGeo.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(linePositions, 3),
	);
	const grid = new THREE.LineSegments(
		lineGeo,
		new THREE.LineBasicMaterial({
			color: "#a8cbc6",
			transparent: true,
			opacity: 0.72,
		}),
	);
	group.add(grid);

	// Subtle translucent backing so the concave shape reads cleanly in 3D
	const positions: number[] = [...cupPoint(0, 0, 1)];
	const indices: number[] = [];
	for (let r = 1; r <= rings; r++) {
		for (let s = 0; s < sectors; s++) {
			positions.push(...pt(r, s));
		}
	}
	for (let s = 0; s < sectors; s++) {
		const sNext = (s + 1) % sectors;
		indices.push(0, 1 + s, 1 + sNext);
		for (let r = 1; r < rings; r++) {
			const a = 1 + (r - 1) * sectors + s;
			const b = 1 + (r - 1) * sectors + sNext;
			indices.push(a, a + sectors, b, a + sectors, b + sectors, b);
		}
	}
	const shellGeo = new THREE.BufferGeometry();
	shellGeo.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(positions, 3),
	);
	shellGeo.setIndex(indices);
	shellGeo.computeVertexNormals();
	const shell = new THREE.Mesh(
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
	);
	group.add(shell);
	return group;
}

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
	const [error, setError] = useState(false);

	useEffect(() => {
		if (!mount.current) return;
		let view: ReturnType<typeof createLensScene>;
		try {
			view = createLensScene(mount.current, 52, lang);
		} catch {
			setError(true);
			return;
		}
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

		if (stage === "mesh") {
			view.scene.add(createDomeWireframe(16, 32));
		} else {
			const eye = createPosteriorEye({ lesson: stage !== "coats" });
			view.scene.add(eye.group);

			const mesh = eye.group.getObjectByName("retina")!
				.children[0] as THREE.Mesh<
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
						(CUP_RADIUS + RETINAL_WALL - r) /
							(CUP_RADIUS + RETINAL_WALL - inner),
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
		}

		view.onReset(() => {
			view.setPose(defaultEye, defaultTarget);
			view.invalidate();
		});

		view.start(() => ({
			state: {
				model: `Retinal surface step: ${stage}`,
				stage,
			},
			animating: false,
		}));

		return () => {
			view.dispose();
		};
	}, [lang, stage]);

	const title =
		stage === "mesh"
			? es
				? "Malla de la cúpula retiniana"
				: "Retinal dome mesh"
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
				? "Pared retiniana alámbrica con la abertura nasal para el disco óptico. Arrastra para rotar."
				: "Wireframe retinal wall with the nasal opening for the optic disc. Drag to orbit."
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

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createLensScene } from "../lens/lensScene";
import { receptorMosaic } from "./retinaModel";
import "../lens/lens.css";
import "./retina.css";

const CONE_GOLD = new THREE.Color(0xd5b77d);
const CONE_L = new THREE.Color(0xd96b52);
const CONE_M = new THREE.Color(0x6aa877);
const CONE_S = new THREE.Color(0x4f82d8);

function coneSpectralColor(x: number, y: number, central: boolean) {
	const hash =
		Math.sin(x * 12.9898 + y * 78.233 + (central ? 1.7 : 5.3)) * 43758.5453123;
	const u = hash - Math.floor(hash);
	// S-cones are absent from the central foveolar tritanopic zone (r < 1.2).
	if (central && Math.hypot(x, y) < 1.2) {
		return u < 0.66 ? CONE_L : CONE_M;
	}
	if (u < 0.61) return CONE_L;
	if (u < 0.92) return CONE_M;
	return CONE_S;
}

function createLatheProfile(
	profile: readonly [number, number][],
	segments: number,
) {
	const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
	const geometry = new THREE.LatheGeometry(points, segments);
	geometry.computeVertexNormals();
	geometry.computeBoundingSphere();
	return geometry;
}

function createRpeBackingMaterial() {
	const material = new THREE.MeshStandardMaterial({
		color: 0xffffff,
		side: THREE.DoubleSide,
		roughness: 0.92,
	});
	material.onBeforeCompile = (shader) => {
		shader.vertexShader =
			`varying vec2 vRpePos;\n${shader.vertexShader}`.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\nvRpePos = position.xy;",
			);
		shader.fragmentShader = `
			varying vec2 vRpePos;
			vec2 rpeHash2(vec2 p) {
				vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
				q += dot(q, q.yzx + 33.33);
				return fract((q.xx + q.yz) * q.zy);
			}
			${shader.fragmentShader}`.replace(
			"#include <color_fragment>",
			`#include <color_fragment>
			vec2 rp = vRpePos * 1.45;
			float row = floor(rp.y / 0.8660254);
			vec2 bestId = vec2(0.0);
			vec2 bestR = vec2(0.0);
			float d1 = 8.0;
			for (int j = -1; j <= 1; j++) {
				float ny = row + float(j);
				float xShift = 0.5 * floor(mod(ny + 1024.0, 2.0) + 0.5);
				float nx0 = floor(rp.x - xShift);
				for (int i = -1; i <= 1; i++) {
					vec2 id = vec2(nx0 + float(i), ny);
					vec2 site = vec2(id.x + xShift, ny * 0.8660254) + 0.24 * (rpeHash2(id) - 0.5);
					vec2 r = site - rp;
					float d = dot(r, r);
					if (d < d1) {
						d1 = d;
						bestR = r;
						bestId = id;
					}
				}
			}
			float edgeDist = 8.0;
			for (int j = -1; j <= 1; j++) {
				float ny = row + float(j);
				float xShift = 0.5 * floor(mod(ny + 1024.0, 2.0) + 0.5);
				float nx0 = floor(rp.x - xShift);
				for (int i = -1; i <= 1; i++) {
					vec2 id = vec2(nx0 + float(i), ny);
					if (dot(id - bestId, id - bestId) > 0.1) {
						vec2 site = vec2(id.x + xShift, ny * 0.8660254) + 0.24 * (rpeHash2(id) - 0.5);
						vec2 r = site - rp;
						float e = dot(0.5 * (bestR + r), normalize(r - bestR));
						edgeDist = min(edgeDist, e);
					}
				}
			}
			vec2 cellRnd = rpeHash2(bestId + 17.3);
			float border = smoothstep(0.025, 0.085, edgeDist);
			float dome = smoothstep(0.0, 0.45, sqrt(d1));
			vec3 rpeBase = mix(vec3(0.032, 0.022, 0.017), vec3(0.062, 0.039, 0.028), cellRnd.x);
			vec3 rpeEdge = vec3(0.010, 0.007, 0.006);
			float granule = 0.90 + 0.16 * rpeHash2(floor(vRpePos * 14.0)).x;
			diffuseColor.rgb = mix(rpeEdge, rpeBase * (1.0 - 0.16 * dome) * granule, border);`,
		);
	};
	material.customProgramCacheKey = () => "rpe-cobblestone-v1";
	return material;
}

type ConePatchMesh = {
	mesh: THREE.InstancedMesh;
	points: { x: number; y: number }[];
	central: boolean;
};

function applyConeColors(patches: ConePatchMesh[], spectral: boolean) {
	for (const { mesh, points, central } of patches) {
		for (let i = 0; i < points.length; i++) {
			const p = points[i]!;
			mesh.setColorAt(
				i,
				spectral ? coneSpectralColor(p.x, p.y, central) : CONE_GOLD,
			);
		}
		if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
	}
}

export default function RetinaMosaic({ lang = "en" }: { lang?: "en" | "es" }) {
	const es = lang === "es",
		mount = useRef<HTMLDivElement>(null),
		labels = useRef<(HTMLSpanElement | null)[]>([]),
		viewRef = useRef<ReturnType<typeof createLensScene> | null>(null),
		coneMeshesRef = useRef<ConePatchMesh[]>([]);
	const transition = useRef<{
		from: THREE.Vector3;
		to: THREE.Vector3;
		elapsed: number;
	} | null>(null);
	const [shape, setShape] = useState(false),
		[spectral, setSpectral] = useState(false),
		[error, setError] = useState(false);
	const shapeRef = useRef(shape),
		spectralRef = useRef(spectral),
		skipTransition = useRef(false);
	useEffect(() => {
		shapeRef.current = shape;
		if (skipTransition.current) {
			skipTransition.current = false;
			return;
		}
		const view = viewRef.current;
		if (!view) return;
		const to = shape
			? new THREE.Vector3(21, 12, -35)
			: new THREE.Vector3(0, 0, -40);
		if (view.camera.position.distanceToSquared(to) < 1e-4) return;
		transition.current = {
			from: view.camera.position.clone(),
			to,
			elapsed: 0,
		};
		view.invalidate();
	}, [shape]);
	useEffect(() => {
		spectralRef.current = spectral;
		if (coneMeshesRef.current.length === 0) return;
		applyConeColors(coneMeshesRef.current, spectral);
		viewRef.current?.invalidate();
	}, [spectral]);
	useEffect(() => {
		if (!mount.current) return;
		let view: ReturnType<typeof createLensScene>;
		try {
			view = createLensScene(mount.current, 40, lang);
		} catch {
			setError(true);
			return;
		}
		viewRef.current = view;
		if (shapeRef.current) {
			view.camera.position.set(21, 12, -35);
		} else {
			view.camera.position.set(0, 0, -40);
		}
		view.controls.target.set(0, 0, 0.6);
		// Receptors face the -Z camera hemisphere, so add a front warm key and cool rim light.
		const keyLight = new THREE.DirectionalLight(0xfff4e2, 2.4);
		keyLight.position.set(-6, 8, -18);
		view.scene.add(keyLight);
		const rimLight = new THREE.DirectionalLight(0x9ed6cf, 0.8);
		rimLight.position.set(10, -6, 6);
		view.scene.add(rimLight);
		// Normalized along local Y in [-0.5, 0.5]; +Y sits against the RPE backing (+Z).
		const peripheralConeGeometry = createLatheProfile(
			[
				[0, -0.5],
				[0.11, -0.47],
				[0.175, -0.4],
				[0.205, -0.28],
				[0.155, -0.08],
				[0.13, 0.02],
				[0.118, 0.12],
				[0.095, 0.24],
				[0.072, 0.36],
				[0.05, 0.45],
				[0.026, 0.488],
				[0, 0.5],
			],
			18,
		);
		const centralConeGeometry = createLatheProfile(
			[
				[0, -0.5],
				[0.075, -0.48],
				[0.118, -0.43],
				[0.132, -0.25],
				[0.125, -0.05],
				[0.112, 0.14],
				[0.095, 0.31],
				[0.072, 0.44],
				[0.04, 0.486],
				[0, 0.5],
			],
			16,
		);
		const rodGeometry = createLatheProfile(
			[
				[0, -0.5],
				[0.055, -0.485],
				[0.082, -0.45],
				[0.085, -0.28],
				[0.085, 0.1],
				[0.084, 0.38],
				[0.078, 0.455],
				[0.05, 0.488],
				[0, 0.5],
			],
			14,
		);
		const coneMaterial = new THREE.MeshPhysicalMaterial({
				color: 0xffffff,
				roughness: 0.36,
				clearcoat: 0.38,
				clearcoatRoughness: 0.25,
			}),
			rodMaterial = new THREE.MeshPhysicalMaterial({
				color: 0x89b6ad,
				roughness: 0.36,
				clearcoat: 0.38,
				clearcoatRoughness: 0.25,
			});
		const backingGeometry = new THREE.CircleGeometry(4.95, 64),
			backingMaterial = createRpeBackingMaterial();
		const transform = new THREE.Object3D();
		const counts: { central: boolean; cones: number; rods: number }[] = [];
		const coneMeshes: ConePatchMesh[] = [];
		for (const central of [true, false]) {
			const group = new THREE.Group();
			group.position.x = central ? 5.2 : -5.2;
			view.scene.add(group);
			const mosaic = receptorMosaic(central);
			counts.push({
				central,
				cones: mosaic.cones.length,
				rods: mosaic.rods.length,
			});
			for (const [points, cone] of [
				[mosaic.cones, true],
				[mosaic.rods, false],
			] as const) {
				if (points.length === 0) continue;
				const mesh = new THREE.InstancedMesh(
					cone
						? central
							? centralConeGeometry
							: peripheralConeGeometry
						: rodGeometry,
					cone ? coneMaterial : rodMaterial,
					points.length,
				);
				mesh.count = points.length;
				points.forEach((p, i) => {
					const length = cone ? (central ? 1.65 : 1.05) : 1.75;
					transform.position.set(p.x, p.y, 1.6 - length / 2);
					transform.rotation.set(Math.PI / 2, 0, 0);
					transform.scale.set(1, length, 1);
					transform.updateMatrix();
					mesh.setMatrixAt(i, transform.matrix);
				});
				mesh.instanceMatrix.needsUpdate = true;
				if (cone) coneMeshes.push({ mesh, points, central });
				mesh.computeBoundingSphere();
				group.add(mesh);
			}
			const backing = new THREE.Mesh(backingGeometry, backingMaterial);
			backing.position.z = 1.605;
			group.add(backing);
		}
		applyConeColors(coneMeshes, spectralRef.current);
		coneMeshesRef.current = coneMeshes;
		view.onInteraction(() => {
			transition.current = null;
		});
		view.onReset(() => {
			transition.current = null;
			if (shapeRef.current) skipTransition.current = true;
			view.setPose([0, 0, -40], [0, 0, 0.6]);
			setShape(false);
			setSpectral(false);
		});
		const position = new THREE.Vector3(),
			labelPos = new THREE.Vector3();
		view.start((dt, reducedMotion) => {
			const motion = transition.current;
			if (motion) {
				motion.elapsed += dt;
				const t = reducedMotion ? 1 : Math.min(1, motion.elapsed / 0.7);
				position.lerpVectors(motion.from, motion.to, t * t * (3 - 2 * t));
				view.setPose(position.toArray(), [0, 0, 0.6]);
				if (t === 1) transition.current = null;
			}
			return {
				animating: transition.current !== null,
				afterRender() {
					[5.2, -5.2].forEach((x, i) => {
						const label = labels.current[i];
						if (!label) return;
						const p = labelPos.set(x, 6, 0).project(view.camera);
						label.hidden =
							Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || Math.abs(p.z) > 1;
						label.style.left = `${(p.x + 1) * 50}%`;
						label.style.top = `${(1 - p.y) * 50}%`;
					});
				},
				state: {
					model:
						"Paired equal-area schematic receptor patches; no measured density calibration",
					spectralClasses: spectralRef.current,
					patches: counts,
				},
			};
		});
		return () => {
			transition.current = null;
			coneMeshesRef.current = [];
			viewRef.current = null;
			view.dispose();
		};
	}, [lang]);
	return (
		<div className="lens-demo retina-demo">
			<div className="lens-heading">
				<strong>
					{es
						? "Dos regiones, distintas distribuciones"
						: "Two regions, different packing"}
				</strong>
				<span className="lens-muted">
					{es
						? "Parches ampliados · sin escala"
						: "Magnified patches · not to scale"}
				</span>
			</div>
			<div
				className="lens-scene"
				ref={mount}
				role="region"
				aria-label={
					es
						? "Comparación de mosaicos central y periférico"
						: "Central and peripheral receptor mosaics compared"
				}
			>
				{error && (
					<p role="status">
						{es ? "WebGL no está disponible." : "WebGL is unavailable."}
					</p>
				)}
				<div className="retina-patch-labels">
					{[
						es ? "Centro foveal" : "Foveal centre",
						es ? "Parche mixto ilustrativo" : "Illustrative mixed patch",
					].map((label, i) => (
						<span
							key={label}
							ref={(node) => {
								labels.current[i] = node;
							}}
						>
							{label}
						</span>
					))}
				</div>
				<p className="retina-camera">
					{es
						? "Misma área dibujada · distribuciones ilustrativas"
						: "Equal drawn areas · illustrative distributions"}
				</p>
			</div>
			<div className="lens-controls">
				<div className="lens-buttons">
					<button
						type="button"
						aria-pressed={shape}
						onClick={() => setShape((s) => !s)}
					>
						{es ? "Ver formas celulares" : "Show cell shapes"}
					</button>
					<button
						type="button"
						aria-pressed={spectral}
						onClick={() => setSpectral((s) => !s)}
					>
						{es ? "Clases espectrales (L/M/S)" : "Spectral classes (L/M/S)"}
					</button>
					{spectral ? (
						<>
							<span className="retina-key">
								<i
									className="retina-dot"
									style={{ background: "#d96b52" }}
									aria-hidden="true"
								/>
								L
							</span>
							<span className="retina-key">
								<i
									className="retina-dot"
									style={{ background: "#6aa877" }}
									aria-hidden="true"
								/>
								M
							</span>
							<span className="retina-key">
								<i
									className="retina-dot"
									style={{ background: "#4f82d8" }}
									aria-hidden="true"
								/>
								S
							</span>
						</>
					) : (
						<span className="retina-key">
							<i
								className="retina-dot"
								style={{ background: "#d5b77d" }}
								aria-hidden="true"
							/>
							{es ? "Conos" : "Cones"}
						</span>
					)}
					<span className="retina-key">
						<i
							className="retina-dot"
							style={{ background: "#89b6ad" }}
							aria-hidden="true"
						/>
						{es ? "Bastones" : "Rods"}
					</span>
				</div>
				<p className="lens-note">
					{es
						? "El centro reúne más conos, estrechos y largos. El otro parche mezcla conos con bastones. Las separaciones elegidas muestran la idea de muestreo; no son densidades medidas."
						: "The centre packs more, narrower, longer cones. The other patch mixes cones with rods. Chosen spacings illustrate sampling; they are not measured densities."}
				</p>
			</div>
		</div>
	);
}
